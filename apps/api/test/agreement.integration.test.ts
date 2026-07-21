import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AgreementState,
  CabinType,
  KycState,
  OperationalStatus,
  Permission,
  QuotationItemType,
  QuotationState,
  RentalType,
  TenantCompanyStatus,
  TenantCompanyType,
  UserRole,
  rolePermissionMatrix,
} from "@the-office-on-rent/shared";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/config/logger.js";
import { AgreementEventModel, AgreementModel } from "../src/modules/agreements/agreement.models.js";
import {
  AllocationModel,
  InventoryLockModel,
} from "../src/modules/commercial/commercial.models.js";
import {
  CabinModel,
  FloorModel,
  LocationModel,
  SeatModel,
} from "../src/modules/inventory/inventory.models.js";
import { KycSubmissionModel } from "../src/modules/kyc/kyc.models.js";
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
let operatorId: string;
let token: string;
let tenantId: string;
let cabinId: string;

const startDate = new Date("2026-09-01T00:00:00.000Z");
const endDate = new Date("2027-09-01T00:00:00.000Z");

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
    email: "admin@example.com",
    name: "Admin",
    status: "ACTIVE",
    passwordHash: await hashPassword("Correct123!"),
  });
  await OperatorMembershipModel.create({
    userId: user._id,
    operatorId: new Types.ObjectId(operatorId),
    roleNames: [UserRole.OperatorAdmin],
    locationIds: [],
    isDefault: true,
  });
  const response = await request(app)
    .post("/api/auth/login")
    .send({ email: "admin@example.com", password: "Correct123!" })
    .expect(200);
  token = response.body.data.accessToken as string;
}

function tenantPayload() {
  return {
    operatorId: new Types.ObjectId(operatorId),
    legalName: "Acme Private Limited",
    displayName: "Acme",
    companyType: TenantCompanyType.PrivateLimited,
    authorizedContact: { name: "Acme Admin", email: "admin@acme.test", phone: "+91-9000000000" },
    billingContact: { name: "Acme Billing", email: "billing@acme.test", phone: "+91-9000000001" },
    email: "hello@acme.test",
    phone: "+91-9000000002",
    normalizedEmail: "hello@acme.test",
    normalizedPhone: "919000000002",
    registeredAddress: {
      line1: "Line",
      city: "Jaipur",
      state: "Rajasthan",
      postalCode: "302001",
      country: "India",
    },
    billingAddress: {
      line1: "Line",
      city: "Jaipur",
      state: "Rajasthan",
      postalCode: "302001",
      country: "India",
    },
    status: TenantCompanyStatus.Onboarding,
    preferredCommunicationMethod: "EMAIL",
  };
}

async function createAcceptedQuotation() {
  const quotation = await request(app)
    .post("/api/commercial/quotations")
    .set("Authorization", `Bearer ${token}`)
    .send({
      tenantCompanyId: tenantId,
      rentalType: RentalType.FullCabin,
      cabinId,
      seatIds: [],
      activationDate: startDate.toISOString(),
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      items: [
        {
          type: QuotationItemType.CabinRent,
          description: "Full cabin rent",
          quantity: 1,
          unitAmountPaise: 6000000,
          taxable: true,
        },
        {
          type: QuotationItemType.SecurityDeposit,
          description: "Security deposit",
          quantity: 1,
          unitAmountPaise: 12000000,
          taxable: false,
        },
      ],
    })
    .expect(201);
  await request(app)
    .post(`/api/commercial/quotations/${quotation.body.data.id}/transition`)
    .set("Authorization", `Bearer ${token}`)
    .send({ state: QuotationState.Sent })
    .expect(200);
  await request(app)
    .post(`/api/commercial/quotations/${quotation.body.data.id}/transition`)
    .set("Authorization", `Bearer ${token}`)
    .send({ state: QuotationState.Accepted })
    .expect(200);
  return quotation.body.data.id as string;
}

async function createReservation(quotationId: string) {
  const reservation = await request(app)
    .post("/api/commercial/reservations")
    .set("Authorization", `Bearer ${token}`)
    .send({
      tenantCompanyId: tenantId,
      rentalType: RentalType.FullCabin,
      cabinId,
      seatIds: [],
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      expiresAt: "2026-08-25T00:00:00.000Z",
      quotationId,
    })
    .expect(201);
  return reservation.body.data.id as string;
}

async function createAgreement() {
  const quotationId = await createAcceptedQuotation();
  const reservationId = await createReservation(quotationId);
  const agreement = await request(app)
    .post("/api/agreements")
    .set("Authorization", `Bearer ${token}`)
    .send({
      quotationId,
      reservationId,
      lockInMonths: 6,
      noticePeriodDays: 30,
      billingFrequency: "MONTHLY",
      includedServices: ["Internet"],
      rentIncrementClause: "5% annual escalation",
    })
    .expect(201);
  return agreement.body.data.id as string;
}

async function approveKyc() {
  await KycSubmissionModel.create({
    operatorId: new Types.ObjectId(operatorId),
    tenantCompanyId: new Types.ObjectId(tenantId),
    state: KycState.Approved,
    progressPercent: 100,
    approvedAt: new Date(),
  });
}

async function uploadSignedPdf(agreementId: string) {
  await request(app)
    .post(`/api/agreements/${agreementId}/signed-document`)
    .set("Authorization", `Bearer ${token}`)
    .send({
      fileName: "signed.pdf",
      contentBase64: Buffer.from("%PDF-1.4\nsigned").toString("base64"),
    })
    .expect(201);
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

beforeEach(async () => {
  await mongoose.connection.db?.dropDatabase();
  await seedRoles();
  await InventoryLockModel.syncIndexes();
  const operator = await OperatorModel.create({ name: "Operator", slug: "operator" });
  operatorId = operator._id.toString();
  const location = await LocationModel.create({
    operatorId: operator._id,
    name: "Central",
    code: "CENTRAL",
    address: { line1: "Line", city: "Jaipur", state: "Rajasthan", postalCode: "302001" },
    contactDetails: {},
    businessHours: { timezone: "Asia/Kolkata", weekly: [] },
    gstConfiguration: { enabled: true },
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
    cabinNumber: "C-401",
    name: "Cabin 401",
    capacity: 4,
    cabinType: CabinType.PrivateOffice,
    areaSqFt: 220,
    fullCabinMonthlyPricePaise: 6000000,
    perSeatMonthlyPricePaise: 1500000,
    amenityIds: [],
    images: [],
    status: OperationalStatus.Active,
  });
  await SeatModel.insertMany(
    Array.from({ length: 4 }, (_value, index) => ({
      operatorId: operator._id,
      locationId: location._id,
      floorId: floor._id,
      cabinId: cabin._id,
      label: `C-401-${index + 1}`,
      status: OperationalStatus.Active,
    })),
  );
  const tenant = await TenantCompanyModel.create(tenantPayload());
  tenantId = tenant._id.toString();
  cabinId = cabin._id.toString();
  await createAdmin();
});

describe("Phase 7 agreements", () => {
  it("blocks activation until KYC, signature and deposit prerequisites pass", async () => {
    const agreementId = await createAgreement();
    await request(app)
      .post(`/api/agreements/${agreementId}/activate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ depositPaidPaise: 12000000 })
      .expect(400);
    await uploadSignedPdf(agreementId);
    await request(app)
      .post(`/api/agreements/${agreementId}/activate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ depositPaidPaise: 12000000 })
      .expect(400);
    await approveKyc();
    await request(app)
      .post(`/api/agreements/${agreementId}/activate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ depositPaidPaise: 0 })
      .expect(400);
  });

  it("activates a signed agreement, converts reservation, activates tenant and schedules escalation", async () => {
    const agreementId = await createAgreement();
    await uploadSignedPdf(agreementId);
    await approveKyc();
    const activated = await request(app)
      .post(`/api/agreements/${agreementId}/activate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ depositPaidPaise: 12000000 })
      .expect(200);

    expect(activated.body.data.state).toBe(AgreementState.Active);
    expect(activated.body.data.allocationId).toEqual(expect.any(String));
    expect(await AllocationModel.countDocuments()).toBe(1);
    expect((await TenantCompanyModel.findById(tenantId).lean())?.status).toBe(
      TenantCompanyStatus.Active,
    );
    expect(activated.body.data.escalations).toHaveLength(1);
  });

  it("preserves history during renewal", async () => {
    const agreementId = await createAgreement();
    await uploadSignedPdf(agreementId);
    await approveKyc();
    await request(app)
      .post(`/api/agreements/${agreementId}/activate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ depositPaidPaise: 12000000 })
      .expect(200);
    const renewed = await request(app)
      .post(`/api/agreements/${agreementId}/renew`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        startDate: "2027-09-01T00:00:00.000Z",
        endDate: "2028-09-01T00:00:00.000Z",
        agreedRentPaise: 6500000,
      })
      .expect(200);

    expect(renewed.body.data.renewedFromAgreementId).toBe(agreementId);
    expect((await AgreementModel.findById(agreementId).lean())?.state).toBe(AgreementState.Renewed);
  });

  it("terminates with notice-period calculation and releases allocation locks", async () => {
    const agreementId = await createAgreement();
    await uploadSignedPdf(agreementId);
    await approveKyc();
    const activated = await request(app)
      .post(`/api/agreements/${agreementId}/activate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ depositPaidPaise: 12000000 })
      .expect(200);
    await request(app)
      .post(`/api/agreements/${agreementId}/terminate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ requestedMoveOutDate: new Date(Date.now() + 45 * 86_400_000), reason: "Move out" })
      .expect(200);

    expect(
      await InventoryLockModel.countDocuments({
        ownerId: activated.body.data.allocationId,
        active: true,
      }),
    ).toBe(0);
    expect((await AllocationModel.findById(activated.body.data.allocationId).lean())?.state).toBe(
      "ENDED",
    );
  });

  it("blocks activation when reservation inventory is no longer available", async () => {
    const agreementId = await createAgreement();
    await uploadSignedPdf(agreementId);
    await approveKyc();
    const agreement = await AgreementModel.findById(agreementId).lean();
    await InventoryLockModel.updateMany(
      { ownerKind: "RESERVATION", ownerId: agreement?.reservationId },
      { $set: { active: false, releasedAt: new Date() } },
    );
    await request(app)
      .post(`/api/agreements/${agreementId}/activate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ depositPaidPaise: 12000000 })
      .expect(409);
  });

  it("creates complete audit timeline events", async () => {
    const agreementId = await createAgreement();
    await uploadSignedPdf(agreementId);
    await approveKyc();
    await request(app)
      .post(`/api/agreements/${agreementId}/activate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ depositPaidPaise: 12000000 })
      .expect(200);

    expect(await AgreementEventModel.countDocuments({ agreementId })).toBeGreaterThanOrEqual(3);
  });
});
