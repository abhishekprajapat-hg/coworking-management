import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CommunicationMethod,
  Permission,
  TenantCompanyStatus,
  TenantCompanyType,
  UserRole,
  rolePermissionMatrix,
} from "@the-office-on-rent/shared";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/config/logger.js";
import { hashPassword } from "../src/modules/security/password.service.js";
import {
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
let operatorId: string;
let adminToken: string;
let tenantAId: string;
let tenantBId: string;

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

function tenantPayload(overrides: Record<string, unknown> = {}) {
  return {
    legalName: "Acme Private Limited",
    displayName: "Acme",
    companyType: TenantCompanyType.PrivateLimited,
    authorizedContact: { name: "Acme Admin", email: "admin@acme.test", phone: "+91-9000000001" },
    billingContact: { name: "Acme Billing", email: "billing@acme.test", phone: "+91-9000000002" },
    email: "hello@acme.test",
    phone: "+91-9000000003",
    pan: "ABCDE1234F",
    gstin: "08ABCDE1234F1Z5",
    cin: "U12345RJ2026PTC000001",
    registeredAddress: {
      line1: "Line 1",
      city: "Jaipur",
      state: "Rajasthan",
      postalCode: "302001",
      country: "India",
    },
    billingAddress: {
      line1: "Line 1",
      city: "Jaipur",
      state: "Rajasthan",
      postalCode: "302001",
      country: "India",
    },
    industry: "Technology",
    status: TenantCompanyStatus.Active,
    notes: "Important tenant",
    preferredCommunicationMethod: CommunicationMethod.Email,
    ...overrides,
  };
}

async function createUser(email: string, role: UserRole, tenantId?: string) {
  const user = await UserModel.create({
    email,
    name: email,
    status: "ACTIVE",
    passwordHash: await hashPassword("Correct123!"),
  });
  await OperatorMembershipModel.create({
    userId: user._id,
    operatorId: new Types.ObjectId(operatorId),
    roleNames: [role],
    locationIds: [],
    tenantId: tenantId ? new Types.ObjectId(tenantId) : undefined,
    isDefault: true,
  });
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
  await mongo?.stop();
});

beforeEach(async () => {
  await mongoose.connection.db?.dropDatabase();
  await seedRoles();
  const operator = await OperatorModel.create({ name: "Operator", slug: "operator" });
  operatorId = operator._id.toString();
  adminToken = await createUser("admin@example.com", UserRole.OperatorAdmin);
  const a = await TenantCompanyModel.create({
    ...tenantPayload(),
    operatorId: operator._id,
    normalizedEmail: "hello@acme.test",
    normalizedPhone: "919000000003",
    normalizedPan: "ABCDE1234F",
    normalizedGstin: "08ABCDE1234F1Z5",
    normalizedCin: "U12345RJ2026PTC000001",
  });
  const b = await TenantCompanyModel.create({
    ...tenantPayload({
      legalName: "Beta Private Limited",
      displayName: "Beta",
      email: "hello@beta.test",
      phone: "+91-9111111111",
      pan: "FGHIJ5678K",
      gstin: "08FGHIJ5678K1Z5",
    }),
    operatorId: operator._id,
    normalizedEmail: "hello@beta.test",
    normalizedPhone: "919111111111",
    normalizedPan: "FGHIJ5678K",
    normalizedGstin: "08FGHIJ5678K1Z5",
  });
  tenantAId = a._id.toString();
  tenantBId = b._id.toString();
});

describe("Phase 4 tenants", () => {
  it("lists tenants with masked sensitive identifiers", async () => {
    const response = await request(app)
      .get("/api/tenants")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(response.body.data.items[0].pan).toBeUndefined();
    expect(response.body.data.items[0].panMasked).toContain("*");
    expect(response.body.data.items[0].gstinMasked).toContain("*");
  });

  it("detects duplicate tenant companies", async () => {
    await request(app)
      .post("/api/tenants")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(tenantPayload())
      .expect(409);
  });

  it("creates, edits, deactivates and archives members", async () => {
    const created = await request(app)
      .post(`/api/tenants/${tenantAId}/members`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fullName: "A User",
        email: "a.user@acme.test",
        phone: "+91-9555555555",
        designation: "Engineer",
      })
      .expect(201);

    await request(app)
      .patch(`/api/tenants/${tenantAId}/members/${created.body.data.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ accessStatus: "DEACTIVATED" })
      .expect(200);
    await request(app)
      .post(`/api/tenants/${tenantAId}/members/${created.body.data.id}/archive`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);

    const member = await TenantMemberModel.findById(created.body.data.id);
    expect(member?.archivedAt).toBeInstanceOf(Date);
  });

  it("invites contacts and members with tenant roles", async () => {
    const member = await TenantMemberModel.create({
      operatorId: new Types.ObjectId(operatorId),
      tenantCompanyId: new Types.ObjectId(tenantAId),
      fullName: "Member",
      email: "member@acme.test",
      normalizedEmail: "member@acme.test",
      phone: "+91-9666666666",
      normalizedPhone: "919666666666",
      accessStatus: "ACTIVE",
    });

    await request(app)
      .post(`/api/tenants/${tenantAId}/invite-contact`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    await request(app)
      .post(`/api/tenants/${tenantAId}/members/${member._id.toString()}/invite`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
  });

  it("previews CSV imports and reports invalid rows without importing", async () => {
    const response = await request(app)
      .post("/api/tenants/csv-preview")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ csv: "legalName,displayName,email,phone\nBad Row,,bad@example.com," })
      .expect(200);
    expect(response.body.data.rows[0].valid).toBe(false);
    expect(await TenantCompanyModel.countDocuments()).toBe(2);
  });

  it("prevents tenant users from accessing another tenant company", async () => {
    const tenantToken = await createUser(
      "tenant-admin@example.com",
      UserRole.TenantAdmin,
      tenantAId,
    );
    await request(app)
      .get(`/api/tenants/${tenantAId}`)
      .set("Authorization", `Bearer ${tenantToken}`)
      .expect(200);
    await request(app)
      .get(`/api/tenants/${tenantBId}`)
      .set("Authorization", `Bearer ${tenantToken}`)
      .expect(403);
  });

  it("archives tenant companies with activity timeline entries", async () => {
    await request(app)
      .post(`/api/tenants/${tenantAId}/archive`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    const response = await request(app)
      .get(`/api/tenants/${tenantAId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(response.body.data.status).toBe("ARCHIVED");
    expect(response.body.data.activity.length).toBeGreaterThan(0);
  });
});
