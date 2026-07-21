import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  KycRequirementType,
  KycState,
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
import { TenantCompanyModel } from "../src/modules/tenants/tenant.models.js";
import { DocumentVersionModel, KycRequirementModel } from "../src/modules/kyc/kyc.models.js";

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
let tenantToken: string;
let tenantAId: string;
let tenantBId: string;
let requirementId: string;

const pdfBase64 = Buffer.from("%PDF-1.4\nphase-five-test").toString("base64");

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

function tenantPayload(name: string) {
  return {
    operatorId: new Types.ObjectId(operatorId),
    legalName: `${name} Private Limited`,
    displayName: name,
    companyType: TenantCompanyType.PrivateLimited,
    authorizedContact: {
      name: `${name} Admin`,
      email: `admin@${name}.test`,
      phone: "+91-9000000000",
    },
    billingContact: {
      name: `${name} Billing`,
      email: `billing@${name}.test`,
      phone: "+91-9000000001",
    },
    email: `hello@${name}.test`,
    phone: "+91-9000000002",
    normalizedEmail: `hello@${name}.test`,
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
    status: TenantCompanyStatus.Active,
    preferredCommunicationMethod: "EMAIL",
  };
}

function upload(
  token = adminToken,
  tenantId = tenantAId,
  fileName = "company-pan.pdf",
  contentBase64 = pdfBase64,
) {
  return request(app)
    .post(`/api/tenants/${tenantId}/kyc/upload`)
    .set("Authorization", `Bearer ${token}`)
    .send({ requirementId, fileName, contentBase64 });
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
  const requirement = await KycRequirementModel.create({
    operatorId: operator._id,
    code: KycRequirementType.CompanyPan,
    label: "Company PAN",
    required: true,
    appliesTo: "COMPANY",
    allowedExtensions: [".pdf"],
    allowedMimeTypes: ["application/pdf"],
    maxFileSizeBytes: 100_000,
    expiresAfterDays: 365,
    active: true,
  });
  requirementId = requirement._id.toString();
  const a = await TenantCompanyModel.create(tenantPayload("alpha"));
  const b = await TenantCompanyModel.create(tenantPayload("beta"));
  tenantAId = a._id.toString();
  tenantBId = b._id.toString();
  adminToken = await createUser("admin@example.com", UserRole.OperatorAdmin);
  tenantToken = await createUser("tenant@example.com", UserRole.TenantAdmin, tenantAId);
});

describe("Phase 5 KYC documents", () => {
  it("rejects unauthenticated access", async () => {
    await request(app).get(`/api/tenants/${tenantAId}/kyc`).expect(401);
  });

  it("rejects cross-tenant access", async () => {
    await request(app)
      .get(`/api/tenants/${tenantBId}/kyc`)
      .set("Authorization", `Bearer ${tenantToken}`)
      .expect(403);
  });

  it("rejects invalid and executable uploads", async () => {
    await upload(adminToken, tenantAId, "malware.exe", Buffer.from("MZ").toString("base64")).expect(
      400,
    );
    await upload(
      adminToken,
      tenantAId,
      "fake.pdf",
      Buffer.from("not-pdf").toString("base64"),
    ).expect(400);
  });

  it("creates document version history", async () => {
    await upload().expect(201);
    await upload(
      adminToken,
      tenantAId,
      "company-pan.pdf",
      Buffer.from("%PDF-1.4\nsecond").toString("base64"),
    ).expect(201);
    const versions = await DocumentVersionModel.find().sort({ versionNumber: 1 }).lean();
    expect(versions.map((version) => version.versionNumber)).toEqual([1, 2]);
    expect(versions[0]?.storageKey).not.toContain("company-pan.pdf");
  });

  it("supports every valid KYC state transition", async () => {
    await upload().expect(201);
    await request(app)
      .post(`/api/tenants/${tenantAId}/kyc/transition`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ state: KycState.UnderReview })
      .expect(200);
    await request(app)
      .post(`/api/tenants/${tenantAId}/kyc/transition`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ state: KycState.MoreInfoRequired, remarks: "Please upload clearer copy" })
      .expect(200);
    await request(app)
      .post(`/api/tenants/${tenantAId}/kyc/transition`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ state: KycState.Submitted })
      .expect(200);
    await request(app)
      .post(`/api/tenants/${tenantAId}/kyc/transition`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ state: KycState.UnderReview })
      .expect(200);
    await request(app)
      .post(`/api/tenants/${tenantAId}/kyc/transition`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ state: KycState.Approved })
      .expect(200);
    await request(app)
      .post(`/api/tenants/${tenantAId}/kyc/transition`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ state: KycState.Expired })
      .expect(200);
  });

  it("requires reviewer remarks for rejection and more information", async () => {
    await upload().expect(201);
    await request(app)
      .post(`/api/tenants/${tenantAId}/kyc/transition`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ state: KycState.MoreInfoRequired })
      .expect(400);
  });

  it("creates signed private download tokens without exposing storage paths", async () => {
    const uploaded = await upload().expect(201);
    const documentId = uploaded.body.data.documents[0].id as string;
    const tokenResponse = await request(app)
      .post(`/api/tenants/${tenantAId}/documents/${documentId}/download-token`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(tokenResponse.body.data.downloadToken).toEqual(expect.any(String));
    expect(JSON.stringify(tokenResponse.body)).not.toContain(".private-storage");
    await request(app)
      .get(`/api/documents/download/${tokenResponse.body.data.downloadToken}tampered`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(401);
    await request(app)
      .get(`/api/documents/download/${tokenResponse.body.data.downloadToken}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
  });
});
