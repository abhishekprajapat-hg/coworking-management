import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CabinType,
  CommunicationMethod,
  InvoiceState,
  OperationalStatus,
  Permission,
  TenantCompanyStatus,
  TenantCompanyType,
  UserRole,
  rolePermissionMatrix,
} from "@the-office-on-rent/shared";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/config/logger.js";
import { InvoiceModel } from "../src/modules/billing/billing.models.js";
import {
  CabinModel,
  FloorModel,
  LocationModel,
  SeatModel,
} from "../src/modules/inventory/inventory.models.js";
import { recordAuditEvent } from "../src/modules/security/audit.service.js";
import { hashPassword } from "../src/modules/security/password.service.js";
import {
  AuditEventModel,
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
  REDIS_URL: "redis://localhost:6379",
  NOTIFICATION_WORKER_CONCURRENCY: 5,
  NOTIFICATION_MAX_ATTEMPTS: 3,
  NOTIFICATION_RETRY_BACKOFF_MS: 30_000,
  JSON_BODY_LIMIT: "1mb",
  GRACEFUL_SHUTDOWN_TIMEOUT_MS: 10_000,
};

const app = createApp({ env, logger: createLogger(env) });
let mongo: MongoMemoryServer;
let operatorId: Types.ObjectId;
let locationA: Types.ObjectId;
let locationB: Types.ObjectId;
let tenantId: Types.ObjectId;
let adminToken: string;
let branchToken: string;
let tenantToken: string;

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

async function createUser(
  email: string,
  role: UserRole,
  options?: { tenantId?: Types.ObjectId; locations?: Types.ObjectId[] },
) {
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
    locationIds: options?.locations ?? [],
    tenantId: options?.tenantId,
    isDefault: true,
  });
}

async function login(email: string) {
  const response = await request(app)
    .post("/api/auth/login")
    .send({ email, password: "Correct123!" })
    .expect(200);
  return response.body.data.accessToken as string;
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
  const operator = await OperatorModel.create({ name: "The Office on Rent", slug: "governance" });
  operatorId = operator._id;
  const location = await LocationModel.create({
    operatorId,
    name: "Jaipur Central",
    code: "JAI",
    address: { line1: "MI Road", city: "Jaipur", state: "Rajasthan", postalCode: "302001" },
    contactDetails: {},
    businessHours: { timezone: "Asia/Kolkata", weekly: [] },
    gstConfiguration: { enabled: true },
    status: OperationalStatus.Active,
    amenityIds: [],
  });
  const otherLocation = await LocationModel.create({
    operatorId,
    name: "Delhi North",
    code: "DEL",
    address: { line1: "North Road", city: "Delhi", state: "Delhi", postalCode: "110001" },
    contactDetails: {},
    businessHours: { timezone: "Asia/Kolkata", weekly: [] },
    gstConfiguration: { enabled: true },
    status: OperationalStatus.Active,
    amenityIds: [],
  });
  locationA = location._id;
  locationB = otherLocation._id;
  const floor = await FloorModel.create({
    operatorId,
    locationId: locationA,
    name: "First",
    code: "F1",
    level: 1,
    status: OperationalStatus.Active,
  });
  const cabin = await CabinModel.create({
    operatorId,
    locationId: locationA,
    floorId: floor._id,
    cabinNumber: "C-1",
    name: "Cabin 1",
    capacity: 2,
    cabinType: CabinType.PrivateOffice,
    areaSqFt: 100,
    fullCabinMonthlyPricePaise: 200000,
    perSeatMonthlyPricePaise: 100000,
    amenityIds: [],
    images: [],
    status: OperationalStatus.Active,
  });
  await SeatModel.insertMany([
    {
      operatorId,
      locationId: locationA,
      floorId: floor._id,
      cabinId: cabin._id,
      label: "A",
      status: OperationalStatus.Active,
    },
    {
      operatorId,
      locationId: locationA,
      floorId: floor._id,
      cabinId: cabin._id,
      label: "B",
      status: OperationalStatus.Active,
    },
  ]);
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
    status: TenantCompanyStatus.Active,
    preferredCommunicationMethod: CommunicationMethod.Email,
  });
  tenantId = tenant._id;
  await InvoiceModel.create({
    operatorId,
    tenantCompanyId: tenantId,
    agreementId: new Types.ObjectId(),
    invoiceNumber: "INV-GOV",
    state: InvoiceState.Issued,
    currency: "INR",
    billingPeriodStart: new Date("2026-07-01T00:00:00.000Z"),
    billingPeriodEnd: new Date("2026-08-01T00:00:00.000Z"),
    issueDate: new Date("2026-07-01T00:00:00.000Z"),
    dueDate: new Date("2026-07-10T00:00:00.000Z"),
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
    paidPaise: 18000,
    creditAppliedPaise: 0,
    amountDuePaise: 100000,
  });
  await createUser("admin@example.com", UserRole.OperatorAdmin, {
    locations: [locationA, locationB],
  });
  await createUser("branch@example.com", UserRole.BranchManager, { locations: [locationA] });
  await createUser("tenant@example.com", UserRole.TenantAdmin, { tenantId });
  adminToken = await login("admin@example.com");
  branchToken = await login("branch@example.com");
  tenantToken = await login("tenant@example.com");
});

describe("Final phase reporting and auditing", () => {
  it("returns paginated backend reports and CSV exports", async () => {
    const report = await request(app)
      .get(`/api/reports?report=location-occupancy&limit=10&locationId=${locationA.toString()}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(report.body.data.rows[0].name).toBe("Jaipur Central");
    expect(report.body.data.rows[0].totalSeats).toBe(2);

    const csv = await request(app)
      .get("/api/reports.csv?report=invoice-collection")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(csv.text).toContain("invoiceNumber");
    expect(csv.text).toContain("INV-GOV");
  });

  it("enforces report location scope", async () => {
    await request(app)
      .get(`/api/reports?report=location-occupancy&locationId=${locationB.toString()}`)
      .set("Authorization", `Bearer ${branchToken}`)
      .expect(403);
  });

  it("denies tenant access to audit logs while allowing scoped reports", async () => {
    await request(app)
      .get("/api/audit-events")
      .set("Authorization", `Bearer ${tenantToken}`)
      .expect(403);

    await request(app)
      .get("/api/reports?report=outstanding-balances")
      .set("Authorization", `Bearer ${tenantToken}`)
      .expect(200);
  });

  it("stores sanitized append-only audit metadata with request filters", async () => {
    await recordAuditEvent({
      action: "security.test",
      actorUserId: new Types.ObjectId().toString(),
      operatorId: operatorId.toString(),
      locationId: locationA.toString(),
      resourceType: "TenantCompany",
      resourceId: tenantId.toString(),
      metadata: { password: "NeverStoreMe", pan: "ABCDE1234F", nested: { token: "abc" } },
    });

    const response = await request(app)
      .get("/api/audit-events?action=security.test")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(response.body.data.rows).toHaveLength(1);
    expect(response.body.data.rows[0].metadata.password).toBe("[redacted]");
    expect(response.body.data.rows[0].metadata.pan).toContain("******");
    expect(response.body.data.rows[0].metadata.nested.token).toBe("[redacted]");
    expect(await AuditEventModel.countDocuments()).toBeGreaterThan(0);
  });
});
