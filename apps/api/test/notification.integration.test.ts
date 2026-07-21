import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CommunicationMethod,
  InvoiceState,
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationEventType,
  TenantCompanyStatus,
  TenantCompanyType,
} from "@the-office-on-rent/shared";
import { InvoiceModel } from "../src/modules/billing/billing.models.js";
import {
  NotificationAttemptModel,
  NotificationDeliveryModel,
  NotificationPreferenceModel,
} from "../src/modules/notifications/notification.models.js";
import type { NotificationProvider } from "../src/modules/notifications/notification.providers.js";
import {
  createNotification,
  localDateKey,
  processNotificationDelivery,
  reminderPreview,
  runDueReminderScan,
  seedDefaultNotificationTemplates,
} from "../src/modules/notifications/notification.service.js";
import { OperatorModel } from "../src/modules/security/security.models.js";
import { TenantCompanyModel } from "../src/modules/tenants/tenant.models.js";
import { renderTemplate } from "../src/modules/notifications/template-renderer.js";

let mongo: MongoMemoryServer;
let operatorId: Types.ObjectId;
let tenantCompanyId: Types.ObjectId;

const scope = () => ({
  operatorId: operatorId.toString(),
  tenantId: tenantCompanyId.toString(),
  locationIds: [],
});

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await mongoose.connection.db?.dropDatabase();
  const operator = await OperatorModel.create({ name: "The Office on Rent", slug: "phase-10" });
  operatorId = operator._id;
  const tenant = await TenantCompanyModel.create({
    operatorId,
    legalName: "Acme Private Limited",
    displayName: "Acme",
    companyType: TenantCompanyType.PrivateLimited,
    authorizedContact: { name: "Acme Admin", email: "admin@acme.example", phone: "+919999999901" },
    billingContact: { name: "Acme Billing", email: "billing@acme.example", phone: "+919999999902" },
    email: "admin@acme.example",
    phone: "+919999999903",
    normalizedEmail: "admin@acme.example",
    normalizedPhone: "919999999903",
    pan: "ABCDE1234F",
    normalizedPan: "ABCDE1234F",
    gstin: "08ABCDE1234F1Z5",
    normalizedGstin: "08ABCDE1234F1Z5",
    registeredAddress: {
      line1: "Registered Office",
      city: "Jaipur",
      state: "Rajasthan",
      postalCode: "302001",
      country: "India",
    },
    billingAddress: {
      line1: "Billing Office",
      city: "Jaipur",
      state: "Rajasthan",
      postalCode: "302001",
      country: "India",
    },
    industry: "Technology",
    status: TenantCompanyStatus.Active,
    preferredCommunicationMethod: CommunicationMethod.Email,
  });
  tenantCompanyId = tenant._id;
  await seedDefaultNotificationTemplates(scope());
});

describe("Phase 10 notifications", () => {
  it("renders template variables safely", () => {
    const rendered = renderTemplate("Hello {{name}} {{missing}}", {
      name: "<script>alert(1)</script>",
    });
    expect(rendered).toBe("Hello &lt;script&gt;alert(1)&lt;/script&gt; ");
  });

  it("calculates timezone-aware reminder previews", () => {
    const preview = reminderPreview({
      targetAt: new Date("2026-07-20T18:30:00.000Z"),
      offsetMinutes: 60,
      timezone: "Asia/Kolkata",
    });
    expect(localDateKey(preview.scheduledFor, "Asia/Kolkata")).toBe("2026-07-20");
    expect(preview.targetLocalDate).toBe("2026-07-21");
  });

  it("prevents duplicate deliveries with idempotency keys", async () => {
    const input = {
      eventType: NotificationEventType.RentDueToday,
      channel: NotificationChannel.InApp,
      tenantCompanyId: tenantCompanyId.toString(),
      variables: { companyName: "Acme" },
      idempotencyKey: "rent-due-today:acme:2026-07-20",
    };
    const first = await createNotification(scope(), input);
    const second = await createNotification(scope(), input);

    expect(first.id).toBe(second.id);
    expect(await NotificationDeliveryModel.countDocuments()).toBe(1);
  });

  it("enforces tenant notification preferences", async () => {
    await NotificationPreferenceModel.create({
      operatorId,
      tenantCompanyId,
      eventType: NotificationEventType.RentDueToday,
      channel: NotificationChannel.InApp,
      enabled: false,
    });

    const delivery = await createNotification(scope(), {
      eventType: NotificationEventType.RentDueToday,
      channel: NotificationChannel.InApp,
      tenantCompanyId: tenantCompanyId.toString(),
      variables: { companyName: "Acme" },
      idempotencyKey: "preference-skip",
    });

    expect(delivery.status).toBe(NotificationDeliveryStatus.Skipped);
    expect(await NotificationAttemptModel.countDocuments()).toBe(0);
  });

  it("records retries and moves failed deliveries to dead-letter without duplicating", async () => {
    const delivery = await createNotification(scope(), {
      eventType: NotificationEventType.RentDueToday,
      channel: NotificationChannel.InApp,
      tenantCompanyId: tenantCompanyId.toString(),
      variables: { companyName: "Acme" },
      idempotencyKey: "provider-failure",
    });
    await NotificationDeliveryModel.findByIdAndUpdate(delivery.id, { maxAttempts: 2 });

    const failingProvider: NotificationProvider = {
      channel: NotificationChannel.InApp,
      async send() {
        throw new Error("Provider failed for admin@acme.example +919999999999");
      },
    };

    const first = await processNotificationDelivery(delivery.id, [failingProvider]);
    const second = await processNotificationDelivery(delivery.id, [failingProvider]);

    expect(first.status).toBe(NotificationDeliveryStatus.Failed);
    expect(second.status).toBe(NotificationDeliveryStatus.DeadLetter);
    expect(second.sanitizedFailureReason).toContain("[email]");
    expect(second.sanitizedFailureReason).toContain("[phone]");
    expect(await NotificationDeliveryModel.countDocuments()).toBe(1);
    expect(await NotificationAttemptModel.countDocuments()).toBe(2);
  });

  it("creates rent reminders once per invoice and local day", async () => {
    await InvoiceModel.create({
      operatorId,
      tenantCompanyId,
      agreementId: new Types.ObjectId(),
      invoiceNumber: "INV-10",
      state: InvoiceState.Issued,
      currency: "INR",
      billingPeriodStart: new Date("2026-07-01T00:00:00.000Z"),
      billingPeriodEnd: new Date("2026-08-01T00:00:00.000Z"),
      issueDate: new Date("2026-07-01T00:00:00.000Z"),
      dueDate: new Date("2026-07-20T00:00:00.000Z"),
      supplyStateCode: "RJ",
      placeOfSupplyStateCode: "RJ",
      items: [],
      subtotalPaise: 100000,
      discountPaise: 0,
      taxableAmountPaise: 100000,
      cgstPaise: 9000,
      sgstPaise: 9000,
      igstPaise: 0,
      totalPaise: 118000,
      paidPaise: 0,
      creditAppliedPaise: 0,
      amountDuePaise: 118000,
    });

    const now = new Date("2026-07-20T05:00:00.000Z");
    await runDueReminderScan(scope(), now);
    await runDueReminderScan(scope(), now);

    expect(await NotificationDeliveryModel.countDocuments()).toBe(1);
    const delivery = await NotificationDeliveryModel.findOne().lean();
    expect(delivery?.eventType).toBe(NotificationEventType.RentDueToday);
  });
});
