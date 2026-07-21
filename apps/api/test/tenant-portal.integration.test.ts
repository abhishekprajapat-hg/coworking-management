import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AgreementState,
  AllocationState,
  BillingFrequency,
  CabinType,
  CommunicationMethod,
  InvoiceState,
  KycState,
  OperationalStatus,
  PaymentMethod,
  PaymentStatus,
  Permission,
  RentalType,
  SecurityDepositTransactionType,
  SignatureStatus,
  TenantCompanyStatus,
  TenantCompanyType,
  TenantMemberAccessStatus,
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
  InvoiceModel,
  PaymentModel,
  SecurityDepositTransactionModel,
  TaxConfigurationModel,
} from "../src/modules/billing/billing.models.js";
import { AllocationModel } from "../src/modules/commercial/commercial.models.js";
import {
  CabinModel,
  FloorModel,
  LocationModel,
  SeatModel,
} from "../src/modules/inventory/inventory.models.js";
import { KycSubmissionModel } from "../src/modules/kyc/kyc.models.js";
import { TenantSeatAssignmentModel } from "../src/modules/portal/portal.models.js";
import { hashPassword } from "../src/modules/security/password.service.js";
import {
  AuditEventModel,
  OperatorMembershipModel,
  OperatorModel,
  PermissionModel,
  RoleModel,
  UserModel,
} from "../src/modules/security/security.models.js";
import { TenantCompanyModel, TenantMemberModel } from "../src/modules/tenants/tenant.models.js";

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
let operatorId: Types.ObjectId;
let tenantId: Types.ObjectId;
let otherTenantId: Types.ObjectId;
let tenantAdminToken: string;
let tenantMemberToken: string;
let memberId: string;
let seatId: string;
let outsideSeatId: string;
let invoiceId: string;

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

async function login(email: string, password = "Correct123!") {
  const response = await request(app).post("/api/auth/login").send({ email, password }).expect(200);
  return response.body.data.accessToken as string;
}

async function createTenantUser(email: string, role: UserRole) {
  const user = await UserModel.create({
    email,
    name: email.split("@")[0],
    status: "ACTIVE",
    passwordHash: await hashPassword("Correct123!"),
  });
  await OperatorMembershipModel.create({
    userId: user._id,
    operatorId,
    roleNames: [role],
    tenantId,
    locationIds: [],
  });
}

function tenantPayload(displayName: string, email: string) {
  return {
    operatorId,
    legalName: `${displayName} Private Limited`,
    displayName,
    companyType: TenantCompanyType.PrivateLimited,
    authorizedContact: { name: `${displayName} Admin`, email, phone: "+919999999901" },
    billingContact: { name: `${displayName} Billing`, email, phone: "+919999999902" },
    email,
    phone: "+919999999903",
    normalizedEmail: email,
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
  };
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
  const operator = await OperatorModel.create({
    name: "The Office on Rent",
    slug: "tenant-portal",
  });
  operatorId = operator._id;
  await TaxConfigurationModel.create({ operatorId, supplyStateCode: "RJ" });
  const location = await LocationModel.create({
    operatorId,
    name: "Jaipur Central",
    code: "JAI",
    address: { line1: "MI Road", city: "Jaipur", state: "Rajasthan", postalCode: "302001" },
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
    operatorId,
    locationId: location._id,
    name: "First Floor",
    code: "FF",
    level: 1,
    status: OperationalStatus.Active,
  });
  const cabin = await CabinModel.create({
    operatorId,
    locationId: location._id,
    floorId: floor._id,
    cabinNumber: "C-901",
    name: "Tenant Cabin",
    capacity: 2,
    cabinType: CabinType.PrivateOffice,
    areaSqFt: 120,
    fullCabinMonthlyPricePaise: 200000,
    perSeatMonthlyPricePaise: 100000,
    amenityIds: [],
    images: [],
    status: OperationalStatus.Active,
  });
  const seats = await SeatModel.insertMany(
    ["A", "B", "OUT"].map((label) => ({
      operatorId,
      locationId: location._id,
      floorId: floor._id,
      cabinId: cabin._id,
      label,
      status: OperationalStatus.Active,
    })),
  );
  seatId = seats[0]!._id.toString();
  outsideSeatId = seats[2]!._id.toString();
  const tenant = await TenantCompanyModel.create(tenantPayload("Acme", "tenant@acme.example"));
  const otherTenant = await TenantCompanyModel.create(
    tenantPayload("Other", "tenant@other.example"),
  );
  tenantId = tenant._id;
  otherTenantId = otherTenant._id;
  const member = await TenantMemberModel.create({
    operatorId,
    tenantCompanyId: tenant._id,
    fullName: "Tenant Member One",
    email: "member.one@acme.example",
    normalizedEmail: "member.one@acme.example",
    phone: "+919999999904",
    normalizedPhone: "919999999904",
    accessStatus: TenantMemberAccessStatus.Active,
  });
  memberId = member._id.toString();
  const allocation = await AllocationModel.create({
    operatorId,
    tenantCompanyId: tenant._id,
    state: AllocationState.Active,
    rentalType: RentalType.FullCabin,
    activationDate: new Date("2026-01-01T00:00:00.000Z"),
    startDate: new Date("2026-01-01T00:00:00.000Z"),
    endDate: new Date("2027-01-01T00:00:00.000Z"),
    resourceSnapshot: {
      rentalType: RentalType.FullCabin,
      locationId: location._id,
      floorId: floor._id,
      cabinId: cabin._id,
      seatIds: [seats[0]!._id, seats[1]!._id],
      cabinNumber: cabin.cabinNumber,
      cabinName: cabin.name,
      seatLabels: ["A", "B"],
      capacity: 2,
      fullCabinMonthlyPricePaise: 200000,
      perSeatMonthlyPricePaise: 100000,
    },
    commercialSnapshot: { currency: "INR", amountPaise: 200000 },
  });
  const agreement = await AgreementModel.create({
    operatorId,
    tenantCompanyId: tenant._id,
    locationId: location._id,
    cabinId: cabin._id,
    seatIds: [seats[0]!._id, seats[1]!._id],
    quotationId: new Types.ObjectId(),
    quotationVersionId: new Types.ObjectId(),
    allocationId: allocation._id,
    state: AgreementState.Active,
    signatureStatus: SignatureStatus.Signed,
    startDate: new Date("2026-01-01T00:00:00.000Z"),
    endDate: new Date("2027-01-01T00:00:00.000Z"),
  });
  const version = await AgreementVersionModel.create({
    operatorId,
    agreementId: agreement._id,
    versionNumber: 1,
    stateSnapshot: AgreementState.Active,
    resourceSnapshot: allocation.resourceSnapshot,
    commercialSnapshot: {
      currency: "INR",
      agreedRentPaise: 200000,
      securityDepositPaise: 400000,
      billingFrequency: BillingFrequency.Monthly,
      lockInMonths: 6,
      noticePeriodDays: 30,
      includedServices: ["Internet"],
    },
    quotationItems: [],
  });
  agreement.currentVersionId = version._id;
  await agreement.save();
  const invoice = await InvoiceModel.create({
    operatorId,
    tenantCompanyId: tenant._id,
    agreementId: agreement._id,
    invoiceNumber: "INV-00001",
    state: InvoiceState.Issued,
    currency: "INR",
    billingPeriodStart: new Date("2026-01-01T00:00:00.000Z"),
    billingPeriodEnd: new Date("2026-02-01T00:00:00.000Z"),
    issueDate: new Date("2026-01-01T00:00:00.000Z"),
    dueDate: new Date("2026-01-08T00:00:00.000Z"),
    supplyStateCode: "RJ",
    placeOfSupplyStateCode: "RJ",
    items: [],
    subtotalPaise: 200000,
    discountPaise: 0,
    taxableAmountPaise: 200000,
    cgstPaise: 18000,
    sgstPaise: 18000,
    igstPaise: 0,
    totalPaise: 236000,
    paidPaise: 50000,
    creditAppliedPaise: 0,
    amountDuePaise: 186000,
  });
  invoiceId = invoice._id.toString();
  await InvoiceModel.create({
    ...invoice.toObject(),
    _id: new Types.ObjectId(),
    tenantCompanyId: otherTenant._id,
    invoiceNumber: "INV-OTHER",
    billingPeriodStart: new Date("2026-02-01T00:00:00.000Z"),
    billingPeriodEnd: new Date("2026-03-01T00:00:00.000Z"),
  });
  await PaymentModel.create({
    operatorId,
    tenantCompanyId: tenant._id,
    paymentNumber: "PAY-00001",
    method: PaymentMethod.BankTransfer,
    status: PaymentStatus.PartiallyAllocated,
    amountPaise: 50000,
    allocatedPaise: 50000,
    refundedPaise: 0,
    receivedAt: new Date("2026-01-03T00:00:00.000Z"),
  });
  await SecurityDepositTransactionModel.create({
    operatorId,
    tenantCompanyId: tenant._id,
    agreementId: agreement._id,
    type: SecurityDepositTransactionType.Received,
    amountPaise: 400000,
  });
  await KycSubmissionModel.create({
    operatorId,
    tenantCompanyId: tenant._id,
    state: KycState.Approved,
    progressPercent: 100,
  });
  await createTenantUser("tenant.admin@example.com", UserRole.TenantAdmin);
  await createTenantUser("tenant.member@example.com", UserRole.TenantMember);
  tenantAdminToken = await login("tenant.admin@example.com");
  tenantMemberToken = await login("tenant.member@example.com");
});

describe("Phase 9 tenant portal", () => {
  it("shows real tenant dashboard data and only own invoices", async () => {
    const response = await request(app)
      .get("/api/tenant-portal/dashboard")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .expect(200);
    expect(response.body.data.company.displayName).toBe("Acme");
    expect(response.body.data.location.name).toBe("Jaipur Central");
    expect(response.body.data.space.resourceSnapshot.cabinNumber).toBe("C-901");
    expect(response.body.data.members).toHaveLength(1);
    expect(response.body.data.billing.outstandingBalancePaise).toBe(186000);
    expect(response.body.data.securityDeposit.balancePaise).toBe(400000);
    expect(response.body.data.kyc.progressPercent).toBe(100);

    const invoices = await request(app)
      .get("/api/billing/invoices")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .expect(200);
    expect(invoices.body.data).toHaveLength(1);
    expect(invoices.body.data[0].invoiceNumber).toBe("INV-00001");
  });

  it("denies cross-tenant account statement access", async () => {
    await request(app)
      .get(`/api/billing/statements?tenantCompanyId=${otherTenantId.toString()}`)
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .expect(403);
  });

  it("allows tenant admin but not tenant member to manage members", async () => {
    await request(app)
      .post("/api/tenant-portal/members")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .send({
        fullName: "New Tenant User",
        email: "new.user@acme.example",
        phone: "+919999999905",
      })
      .expect(201);

    await request(app)
      .post("/api/tenant-portal/members")
      .set("Authorization", `Bearer ${tenantMemberToken}`)
      .send({
        fullName: "Blocked User",
        email: "blocked.user@acme.example",
        phone: "+919999999906",
      })
      .expect(403);
  });

  it("keeps seat assignment inside active allocation and audits the change", async () => {
    await request(app)
      .post("/api/tenant-portal/seat-assignments")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .send({ tenantMemberId: memberId, seatId })
      .expect(201);
    expect(await TenantSeatAssignmentModel.countDocuments()).toBe(1);
    expect(await AuditEventModel.exists({ action: "tenant_portal.seat_assigned" })).toBeTruthy();

    await request(app)
      .post("/api/tenant-portal/seat-assignments")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .send({ tenantMemberId: memberId, seatId: outsideSeatId })
      .expect(403);
  });

  it("lets tenant admin submit references and requests without changing financial authority", async () => {
    await request(app)
      .post("/api/tenant-portal/payment-references")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .send({ invoiceId, amountPaise: 186000, reference: "UTR12345" })
      .expect(201);
    const invoice = await InvoiceModel.findById(invoiceId).lean();
    expect(invoice?.amountDuePaise).toBe(186000);

    await request(app)
      .post("/api/billing/invoices/" + invoiceId + "/issue")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .send({})
      .expect(403);

    await request(app)
      .post("/api/tenant-portal/requests/move-out")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .send({ requestedMoveOutDate: "2026-05-01T00:00:00.000Z", reason: "Relocation" })
      .expect(201);
    const tenant = await TenantCompanyModel.findById(tenantId).lean();
    expect(tenant?.status).toBe(TenantCompanyStatus.MoveOutRequested);
  });
});
