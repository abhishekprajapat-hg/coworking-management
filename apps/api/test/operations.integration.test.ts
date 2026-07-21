import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { type Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CommunicationMethod,
  OperationalStatus,
  Permission,
  TenantCompanyStatus,
  TenantCompanyType,
  TicketPriority,
  TicketStatus,
  UserRole,
  rolePermissionMatrix,
} from "@the-office-on-rent/shared";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/config/logger.js";
import { LocationModel } from "../src/modules/inventory/inventory.models.js";
import { MeetingRoomModel } from "../src/modules/operations/operations.models.js";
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
  REDIS_URL: "redis://localhost:6379",
  NOTIFICATION_WORKER_CONCURRENCY: 5,
  NOTIFICATION_MAX_ATTEMPTS: 3,
  NOTIFICATION_RETRY_BACKOFF_MS: 30_000,
};

const app = createApp({ env, logger: createLogger(env) });
let mongo: MongoMemoryServer;
let operatorId: Types.ObjectId;
let locationA: Types.ObjectId;
let locationB: Types.ObjectId;
let tenantId: Types.ObjectId;
let otherTenantId: Types.ObjectId;
let adminToken: string;
let branchToken: string;
let tenantToken: string;
let receptionistToken: string;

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
  const operator = await OperatorModel.create({ name: "The Office on Rent", slug: "ops" });
  operatorId = operator._id;
  const firstLocation = await LocationModel.create({
    operatorId,
    name: "Jaipur Central",
    code: "JAI",
    address: { line1: "MI Road", city: "Jaipur", state: "Rajasthan", postalCode: "302001" },
    contactDetails: { email: "ops@example.com", phone: "+911414000000" },
    businessHours: { timezone: "Asia/Kolkata", weekly: [] },
    gstConfiguration: { enabled: true, gstin: "08ABCDE1234F1Z5", legalName: "Jaipur Central" },
    status: OperationalStatus.Active,
    amenityIds: [],
  });
  const secondLocation = await LocationModel.create({
    operatorId,
    name: "Delhi North",
    code: "DEL",
    address: { line1: "North Road", city: "Delhi", state: "Delhi", postalCode: "110001" },
    contactDetails: { email: "delhi@example.com", phone: "+911144000000" },
    businessHours: { timezone: "Asia/Kolkata", weekly: [] },
    gstConfiguration: { enabled: true, gstin: "07ABCDE1234F1Z5", legalName: "Delhi North" },
    status: OperationalStatus.Active,
    amenityIds: [],
  });
  locationA = firstLocation._id;
  locationB = secondLocation._id;
  const tenant = await TenantCompanyModel.create(tenantPayload("Acme", "admin@acme.example"));
  const otherTenant = await TenantCompanyModel.create(
    tenantPayload("Other", "admin@other.example"),
  );
  tenantId = tenant._id;
  otherTenantId = otherTenant._id;
  await createUser("admin@example.com", UserRole.OperatorAdmin, {
    locations: [locationA, locationB],
  });
  await createUser("branch@example.com", UserRole.BranchManager, { locations: [locationA] });
  await createUser("tenant@example.com", UserRole.TenantAdmin, { tenantId });
  await createUser("reception@example.com", UserRole.Receptionist, { locations: [locationA] });
  adminToken = await login("admin@example.com");
  branchToken = await login("branch@example.com");
  tenantToken = await login("tenant@example.com");
  receptionistToken = await login("reception@example.com");
});

describe("Phase 11 operational tools", () => {
  it("keeps internal support notes hidden from tenant users", async () => {
    const created = await request(app)
      .post("/api/operations/tickets")
      .set("Authorization", `Bearer ${tenantToken}`)
      .send({
        category: "Maintenance",
        priority: TicketPriority.High,
        title: "AC issue",
        description: "Cabin AC is not cooling.",
      })
      .expect(201);

    await request(app)
      .post(`/api/operations/tickets/${created.body.data.id}/internal-notes`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ body: "Technician suspects compressor failure." })
      .expect(200);

    const tenantView = await request(app)
      .get("/api/operations/tickets")
      .set("Authorization", `Bearer ${tenantToken}`)
      .expect(200);
    expect(tenantView.body.data[0].internalNotes).toBeUndefined();

    const adminView = await request(app)
      .get("/api/operations/tickets")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(adminView.body.data[0].internalNotes).toHaveLength(1);
  });

  it("scopes visitor requests to the tenant and minimizes reception data", async () => {
    await request(app)
      .post("/api/operations/visitors")
      .set("Authorization", `Bearer ${tenantToken}`)
      .send({
        locationId: locationA.toString(),
        hostEmployeeName: "Tenant Host",
        visitStartAt: "2026-08-01T10:00:00.000Z",
        visitorName: "Acme Guest",
        visitorEmail: "guest@acme.example",
        visitorPhone: "+919888888888",
        purpose: "Interview",
      })
      .expect(201);

    await request(app)
      .post("/api/operations/visitors")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        tenantCompanyId: otherTenantId.toString(),
        locationId: locationA.toString(),
        hostEmployeeName: "Other Host",
        visitStartAt: "2026-08-01T11:00:00.000Z",
        visitorName: "Other Guest",
        visitorEmail: "guest@other.example",
        visitorPhone: "+919877777777",
        purpose: "Demo",
      })
      .expect(201);

    const tenantVisitors = await request(app)
      .get("/api/operations/visitors")
      .set("Authorization", `Bearer ${tenantToken}`)
      .expect(200);
    expect(tenantVisitors.body.data).toHaveLength(1);
    expect(tenantVisitors.body.data[0].visitorName).toBe("Acme Guest");
    expect(tenantVisitors.body.data[0].passCode).toBeUndefined();
    expect(tenantVisitors.body.data[0].receptionNotes).toBeUndefined();

    const receptionVisitors = await request(app)
      .get("/api/operations/visitors")
      .set("Authorization", `Bearer ${receptionistToken}`)
      .expect(200);
    expect(receptionVisitors.body.data[0].visitorEmail).toContain("***@");
    expect(receptionVisitors.body.data[0].visitorPhone).toContain("***");
  });

  it("prevents overlapping meeting-room bookings", async () => {
    const room = await request(app)
      .post("/api/operations/meeting-rooms")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        locationId: locationA.toString(),
        name: "Conference A",
        code: "CONF-A",
        capacity: 8,
        hourlyPricePaise: 150000,
        approvalRequired: false,
      })
      .expect(201);

    await request(app)
      .post("/api/operations/meeting-bookings")
      .set("Authorization", `Bearer ${tenantToken}`)
      .send({
        meetingRoomId: room.body.data.id,
        title: "Planning",
        startAt: "2026-08-02T10:00:00.000Z",
        endAt: "2026-08-02T11:00:00.000Z",
        attendeeCount: 4,
        billable: true,
      })
      .expect(201);

    await request(app)
      .post("/api/operations/meeting-bookings")
      .set("Authorization", `Bearer ${tenantToken}`)
      .send({
        meetingRoomId: room.body.data.id,
        title: "Overlap",
        startAt: "2026-08-02T10:30:00.000Z",
        endAt: "2026-08-02T11:30:00.000Z",
        attendeeCount: 4,
      })
      .expect(409);
  });

  it("enforces branch manager location restrictions", async () => {
    await request(app)
      .post("/api/operations/meeting-rooms")
      .set("Authorization", `Bearer ${branchToken}`)
      .send({
        locationId: locationB.toString(),
        name: "Delhi Room",
        code: "DEL-R",
        capacity: 6,
        hourlyPricePaise: 100000,
      })
      .expect(403);

    await MeetingRoomModel.create({
      operatorId,
      locationId: locationB,
      name: "Hidden Delhi Room",
      code: "HID-DEL",
      capacity: 6,
      hourlyPricePaise: 100000,
      approvalRequired: true,
      active: true,
      amenityIds: [],
    });

    const rooms = await request(app)
      .get("/api/operations/meeting-rooms")
      .set("Authorization", `Bearer ${branchToken}`)
      .expect(200);
    expect(rooms.body.data).toHaveLength(0);
  });

  it("supports ticket reopen workflow", async () => {
    const created = await request(app)
      .post("/api/operations/tickets")
      .set("Authorization", `Bearer ${tenantToken}`)
      .send({
        category: "Internet",
        priority: TicketPriority.Medium,
        title: "Network issue",
        description: "Wi-Fi keeps dropping.",
      })
      .expect(201);

    await request(app)
      .post(`/api/operations/tickets/${created.body.data.id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: TicketStatus.Resolved, resolutionSummary: "Router reset completed." })
      .expect(200);

    const reopened = await request(app)
      .post(`/api/operations/tickets/${created.body.data.id}/status`)
      .set("Authorization", `Bearer ${tenantToken}`)
      .send({ status: TicketStatus.Reopened })
      .expect(200);

    expect(reopened.body.data.status).toBe(TicketStatus.Reopened);
    expect(reopened.body.data.reopenedAt).toEqual(expect.any(String));
  });
});
