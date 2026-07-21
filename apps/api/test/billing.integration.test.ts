import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AgreementState,
  BillingFrequency,
  BillingMode,
  BillingScheduleFrequency,
  CabinType,
  CommunicationMethod,
  InvoiceState,
  OperationalStatus,
  PaymentMethod,
  Permission,
  RentalType,
  SecurityDepositTransactionType,
  SignatureStatus,
  TenantCompanyStatus,
  TenantCompanyType,
  UserRole,
  rolePermissionMatrix,
} from "@the-office-on-rent/shared";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/config/logger.js";
import {
  AgreementModel,
  AgreementVersionModel,
} from "../src/modules/agreements/agreement.models.js";
import {
  CabinModel,
  FloorModel,
  LocationModel,
} from "../src/modules/inventory/inventory.models.js";
import { hashPassword } from "../src/modules/security/password.service.js";
import {
  OperatorMembershipModel,
  OperatorModel,
  PermissionModel,
  RoleModel,
  UserModel,
} from "../src/modules/security/security.models.js";
import { TenantCompanyModel } from "../src/modules/tenants/tenant.models.js";

const env = {
  NODE_ENV: "test" as const,
  API_HOST: "127.0.0.1",
  API_PORT: 4000,
  MONGODB_URI: "mongodb://127.0.0.1:27017/test",
  CORS_ORIGIN: "http://localhost:5173",
  LOG_LEVEL: "silent" as const,
  ACCESS_TOKEN_SECRET: "test-access-token-secret-with-32-characters",
  ACCESS_TOKEN_TTL_SECONDS: 900,
  REFRESH_TOKEN_TTL_DAYS: 30,
  REFRESH_COOKIE_NAME: "tor_refresh",
  CSRF_COOKIE_NAME: "tor_csrf",
  PASSWORD_RESET_TTL_MINUTES: 30,
  INVITATION_TTL_DAYS: 7,
  LOGIN_MAX_ATTEMPTS: 3,
  LOGIN_LOCKOUT_MINUTES: 15,
};

const app = createApp({ env, logger: createLogger(env) });
let mongo: MongoMemoryServer;
let token: string;
let operatorId: string;
let tenantId: string;
let agreementId: string;

async function seedRoles() {
  await PermissionModel.insertMany(
    Object.values(Permission).map((permission) => ({
      key: permission,
      description: permission,
      system: true,
    })),
  );
  await RoleModel.insertMany(
    Object.values(UserRole).map((role) => ({
      name: role,
      permissions: rolePermissionMatrix[role],
      system: true,
    })),
  );
}

async function createAdmin() {
  const user = await UserModel.create({
    email: "billing.admin@example.com",
    name: "Billing Admin",
    status: "ACTIVE",
    passwordHash: await hashPassword("Correct123!"),
  });
  await OperatorMembershipModel.create({
    userId: user._id,
    operatorId: new Types.ObjectId(operatorId),
    roleNames: [UserRole.OperatorAdmin],
    locationIds: [],
  });
  const response = await request(app)
    .post("/api/auth/login")
    .send({ email: "billing.admin@example.com", password: "Correct123!" })
    .expect(200);
  token = response.body.data.accessToken;
}

async function createActiveAgreement(
  start = "2026-01-01T00:00:00.000Z",
  end = "2027-01-01T00:00:00.000Z",
) {
  const operator = await OperatorModel.create({ name: "The Office on Rent", slug: "office-rent" });
  operatorId = operator._id.toString();
  const location = await LocationModel.create({
    operatorId: operator._id,
    name: "Jaipur Central",
    code: "JAI",
    address: {
      line1: "MI Road",
      city: "Jaipur",
      state: "Rajasthan",
      postalCode: "302001",
    },
    contactDetails: { email: "ops@example.com", phone: "+911414000000" },
    businessHours: {
      timezone: "Asia/Kolkata",
      weekly: [{ day: "MON", open: "09:00", close: "18:00", closed: false }],
    },
    gstConfiguration: { enabled: true, gstin: "08ABCDE1234F1Z5", legalName: "Jaipur Central" },
    status: OperationalStatus.Active,
    amenityIds: [],
  });
  const floor = await FloorModel.create({
    operatorId: operator._id,
    locationId: location._id,
    name: "First Floor",
    code: "FF",
    level: 1,
    status: OperationalStatus.Active,
  });
  const cabin = await CabinModel.create({
    operatorId: operator._id,
    locationId: location._id,
    floorId: floor._id,
    cabinNumber: "C-801",
    name: "Cabin 801",
    capacity: 4,
    cabinType: CabinType.PrivateOffice,
    areaSqFt: 220,
    fullCabinMonthlyPricePaise: 310000,
    perSeatMonthlyPricePaise: 77500,
    amenityIds: [],
    images: [],
    status: OperationalStatus.Active,
  });
  const tenant = await TenantCompanyModel.create({
    operatorId: operator._id,
    legalName: "Acme India Private Limited",
    displayName: "Acme India",
    companyType: TenantCompanyType.PrivateLimited,
    authorizedContact: { name: "Asha", email: "asha@example.com", phone: "+919999999991" },
    billingContact: { name: "Asha", email: "billing@example.com", phone: "+919999999992" },
    email: "hello@acme.example",
    phone: "+919999999993",
    normalizedEmail: "hello@acme.example",
    normalizedPhone: "919999999993",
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
    notes: "",
  });
  tenantId = tenant._id.toString();
  const agreement = await AgreementModel.create({
    operatorId: operator._id,
    tenantCompanyId: tenant._id,
    locationId: location._id,
    cabinId: cabin._id,
    seatIds: [
      new Types.ObjectId(),
      new Types.ObjectId(),
      new Types.ObjectId(),
      new Types.ObjectId(),
    ],
    quotationId: new Types.ObjectId(),
    quotationVersionId: new Types.ObjectId(),
    state: AgreementState.Active,
    signatureStatus: SignatureStatus.Signed,
    startDate: new Date(start),
    endDate: new Date(end),
  });
  const version = await AgreementVersionModel.create({
    operatorId: operator._id,
    agreementId: agreement._id,
    versionNumber: 1,
    stateSnapshot: AgreementState.Active,
    resourceSnapshot: {
      rentalType: RentalType.FullCabin,
      locationId: location._id,
      floorId: floor._id,
      cabinId: cabin._id,
      seatIds: agreement.seatIds,
      cabinNumber: cabin.cabinNumber,
      cabinName: cabin.name,
      seatLabels: ["A", "B", "C", "D"],
      capacity: 4,
      fullCabinMonthlyPricePaise: 310000,
      perSeatMonthlyPricePaise: 77500,
    },
    commercialSnapshot: {
      currency: "INR",
      agreedRentPaise: 310000,
      securityDepositPaise: 620000,
      billingFrequency: BillingFrequency.Monthly,
      lockInMonths: 6,
      noticePeriodDays: 30,
      includedServices: ["Internet"],
    },
    quotationItems: [],
  });
  agreement.currentVersionId = version._id;
  await agreement.save();
  agreementId = agreement._id.toString();
}

async function configureTax(supplyStateCode = "RJ") {
  await request(app)
    .post("/api/billing/tax-configuration")
    .set("Authorization", `Bearer ${token}`)
    .send({
      supplyStateCode,
      cgstRateBps: 900,
      sgstRateBps: 900,
      igstRateBps: 1800,
      invoicePrefix: "INV",
      creditNotePrefix: "CN",
      paymentPrefix: "PAY",
      dueDays: 7,
      lateFeePaise: 10000,
    })
    .expect(200);
}

async function createInvoice(
  placeOfSupplyStateCode = "RJ",
  start = "2026-01-01",
  end = "2026-02-01",
) {
  const response = await request(app)
    .post("/api/billing/invoices")
    .set("Authorization", `Bearer ${token}`)
    .send({
      agreementId,
      billingPeriodStart: `${start}T00:00:00.000Z`,
      billingPeriodEnd: `${end}T00:00:00.000Z`,
      placeOfSupplyStateCode,
      discountPaise: 0,
      charges: [],
    })
    .expect(201);
  return response.body.data;
}

async function issueInvoice(invoiceId: string) {
  const response = await request(app)
    .post(`/api/billing/invoices/${invoiceId}/issue`)
    .set("Authorization", `Bearer ${token}`)
    .send({})
    .expect(200);
  return response.body.data;
}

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
  await seedRoles();
  await createActiveAgreement();
  await createAdmin();
  await configureTax();
});

describe("Phase 8 production billing", () => {
  it("calculates intra-state CGST and SGST in integer paise", async () => {
    const invoice = await createInvoice("RJ");
    expect(invoice.subtotalPaise).toBe(310000);
    expect(invoice.cgstPaise).toBe(27900);
    expect(invoice.sgstPaise).toBe(27900);
    expect(invoice.igstPaise).toBe(0);
    expect(invoice.totalPaise).toBe(365800);
  });

  it("calculates inter-state IGST without CGST or SGST", async () => {
    const invoice = await createInvoice("MH");
    expect(invoice.cgstPaise).toBe(0);
    expect(invoice.sgstPaise).toBe(0);
    expect(invoice.igstPaise).toBe(55800);
    expect(invoice.totalPaise).toBe(365800);
  });

  it("prorates first billing periods using backend date math", async () => {
    await mongoose.connection.db?.dropDatabase();
    await seedRoles();
    await createActiveAgreement("2026-01-15T00:00:00.000Z", "2027-01-01T00:00:00.000Z");
    await createAdmin();
    await configureTax();
    const invoice = await createInvoice("RJ", "2026-01-01", "2026-02-01");
    expect(invoice.subtotalPaise).toBe(170000);
    expect(invoice.cgstPaise).toBe(15300);
    expect(invoice.sgstPaise).toBe(15300);
    expect(invoice.totalPaise).toBe(200600);
  });

  it("prevents duplicate invoices for the same agreement and billing period", async () => {
    await createInvoice("RJ");
    await request(app)
      .post("/api/billing/invoices")
      .set("Authorization", `Bearer ${token}`)
      .send({
        agreementId,
        billingPeriodStart: "2026-01-01T00:00:00.000Z",
        billingPeriodEnd: "2026-02-01T00:00:00.000Z",
        placeOfSupplyStateCode: "RJ",
        discountPaise: 0,
        charges: [],
      })
      .expect(409);
  });

  it("supports partial and multiple payments while rejecting over-allocation", async () => {
    const invoice = await issueInvoice((await createInvoice("RJ")).id);
    const firstPayment = await request(app)
      .post("/api/billing/payments")
      .set("Authorization", `Bearer ${token}`)
      .send({
        tenantCompanyId: tenantId,
        method: PaymentMethod.BankTransfer,
        amountPaise: 100000,
        reference: "NEFT-1",
      })
      .expect(201);
    const partial = await request(app)
      .post("/api/billing/payment-allocations")
      .set("Authorization", `Bearer ${token}`)
      .send({ paymentId: firstPayment.body.data.id, invoiceId: invoice.id, amountPaise: 100000 })
      .expect(200);
    expect(partial.body.data.state).toBe(InvoiceState.PartiallyPaid);
    expect(partial.body.data.amountDuePaise).toBe(265800);

    const secondPayment = await request(app)
      .post("/api/billing/payments")
      .set("Authorization", `Bearer ${token}`)
      .send({
        tenantCompanyId: tenantId,
        method: PaymentMethod.Upi,
        amountPaise: 265800,
        reference: "UPI-1",
      })
      .expect(201);
    const paid = await request(app)
      .post("/api/billing/payment-allocations")
      .set("Authorization", `Bearer ${token}`)
      .send({ paymentId: secondPayment.body.data.id, invoiceId: invoice.id, amountPaise: 265800 })
      .expect(200);
    expect(paid.body.data.state).toBe(InvoiceState.Paid);
    expect(paid.body.data.amountDuePaise).toBe(0);

    await request(app)
      .post("/api/billing/payment-allocations")
      .set("Authorization", `Bearer ${token}`)
      .send({ paymentId: secondPayment.body.data.id, invoiceId: invoice.id, amountPaise: 1 })
      .expect(400);
  });

  it("uses credit notes instead of mutating issued invoices", async () => {
    const invoice = await issueInvoice((await createInvoice("RJ")).id);
    const credit = await request(app)
      .post("/api/billing/credit-notes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        invoiceId: invoice.id,
        amountPaise: 50000,
        reason: "Service credit",
        applyImmediately: true,
      })
      .expect(201);
    expect(credit.body.data.amountPaise).toBe(50000);
    const invoices = await request(app)
      .get("/api/billing/invoices")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(invoices.body.data[0].amountDuePaise).toBe(315800);
    expect(invoices.body.data[0].totalPaise).toBe(365800);
  });

  it("derives security deposit balance from append-only ledger transactions", async () => {
    const entries = [
      [SecurityDepositTransactionType.Requested, 620000],
      [SecurityDepositTransactionType.Received, 620000],
      [SecurityDepositTransactionType.Deducted, 20000],
      [SecurityDepositTransactionType.RefundInitiated, 100000],
      [SecurityDepositTransactionType.Refunded, 100000],
    ] as const;
    for (const [type, amountPaise] of entries) {
      await request(app)
        .post("/api/billing/security-deposits")
        .set("Authorization", `Bearer ${token}`)
        .send({ agreementId, type, amountPaise })
        .expect(201);
    }
    const balance = await request(app)
      .get(`/api/billing/security-deposits/${agreementId}/balance`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(balance.body.data.balancePaise).toBe(500000);
  });

  it("runs recurring invoice generation idempotently", async () => {
    await request(app)
      .post("/api/billing/schedules")
      .set("Authorization", `Bearer ${token}`)
      .send({
        agreementId,
        frequency: BillingScheduleFrequency.Monthly,
        mode: BillingMode.Advance,
        nextRunAt: "2026-01-01T00:00:00.000Z",
      })
      .expect(201);
    const firstRun = await request(app)
      .post("/api/billing/recurring/run")
      .set("Authorization", `Bearer ${token}`)
      .send({ runAt: "2026-01-01T00:00:00.000Z" })
      .expect(200);
    const secondRun = await request(app)
      .post("/api/billing/recurring/run")
      .set("Authorization", `Bearer ${token}`)
      .send({ runAt: "2026-01-01T00:00:00.000Z" })
      .expect(200);
    expect(firstRun.body.data.generated).toHaveLength(1);
    expect(secondRun.body.data.generated).toHaveLength(0);
  });
});
