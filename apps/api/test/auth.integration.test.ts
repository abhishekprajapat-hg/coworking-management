import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  Permission,
  UserRole,
  rolePermissionMatrix,
  type UserRole as UserRoleType,
} from "@the-office-on-rent/shared";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/config/logger.js";
import { hashPassword } from "../src/modules/security/password.service.js";
import {
  OperatorMembershipModel,
  OperatorModel,
  PermissionModel,
  RoleModel,
  SessionModel,
  UserModel,
} from "../src/modules/security/security.models.js";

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

const logger = createLogger(env);
const app = createApp({ env, logger });
let mongo: MongoMemoryServer;
let operatorA: { id: string; locationA: string; locationB: string };
let operatorB: { id: string; locationA: string };

function cookieFrom(response: request.Response): string {
  const cookie = response.headers["set-cookie"];
  return Array.isArray(cookie) ? cookie[0]! : cookie;
}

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
  role: UserRoleType,
  suffix: string,
  options?: { operatorId?: string; locations?: string[] },
) {
  const user = await UserModel.create({
    email: `${suffix}@example.com`,
    name: suffix,
    status: "ACTIVE",
    passwordHash: await hashPassword("Correct123!"),
  });

  await OperatorMembershipModel.create({
    userId: user._id,
    operatorId: new Types.ObjectId(options?.operatorId ?? operatorA.id),
    roleNames: [role],
    locationIds: (options?.locations ?? [operatorA.locationA]).map((id) => new Types.ObjectId(id)),
    isDefault: true,
  });

  return user;
}

async function loginAs(email: string, password = "Correct123!") {
  return request(app).post("/api/auth/login").send({ email, password }).expect(200);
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
  const first = await OperatorModel.create({ name: "Operator A", slug: "operator-a" });
  const second = await OperatorModel.create({ name: "Operator B", slug: "operator-b" });
  operatorA = {
    id: first._id.toString(),
    locationA: new Types.ObjectId().toString(),
    locationB: new Types.ObjectId().toString(),
  };
  operatorB = {
    id: second._id.toString(),
    locationA: new Types.ObjectId().toString(),
  };
});

describe("Phase 2 authentication and isolation", () => {
  it("logs in successfully and rejects invalid credentials", async () => {
    await createUser(UserRole.OperatorAdmin, "operator-admin");

    const success = await loginAs("operator-admin@example.com");
    expect(success.body.data.accessToken).toEqual(expect.any(String));

    await request(app)
      .post("/api/auth/login")
      .send({ email: "operator-admin@example.com", password: "Wrong123!" })
      .expect(401);
  });

  it("rotates refresh tokens and rejects reuse of a revoked token", async () => {
    await createUser(UserRole.OperatorAdmin, "refresh-user");
    const loginResponse = await loginAs("refresh-user@example.com");
    const oldCookie = cookieFrom(loginResponse);

    const refreshed = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", oldCookie)
      .expect(200);
    expect(refreshed.body.data.accessToken).toEqual(expect.any(String));

    await request(app).post("/api/auth/refresh").set("Cookie", oldCookie).expect(401);
    const session = await SessionModel.findOne();
    expect(session?.status).toBe("REVOKED");
  });

  it("logs out by revoking the active session", async () => {
    await createUser(UserRole.OperatorAdmin, "logout-user");
    const loginResponse = await loginAs("logout-user@example.com");

    await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${loginResponse.body.data.accessToken}`)
      .set("Cookie", cookieFrom(loginResponse))
      .expect(200);

    const session = await SessionModel.findOne();
    expect(session?.status).toBe("REVOKED");
  });

  it("resets a password and revokes active sessions", async () => {
    await createUser(UserRole.OperatorAdmin, "reset-user");
    await loginAs("reset-user@example.com");

    const resetRequest = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "reset-user@example.com" })
      .expect(200);

    await request(app)
      .post("/api/auth/reset-password")
      .send({ token: resetRequest.body.data.resetToken, password: "NewCorrect123!" })
      .expect(200);

    await request(app)
      .post("/api/auth/login")
      .send({ email: "reset-user@example.com", password: "Correct123!" })
      .expect(401);
    await request(app)
      .post("/api/auth/login")
      .send({ email: "reset-user@example.com", password: "NewCorrect123!" })
      .expect(200);
    expect(await SessionModel.countDocuments({ status: "REVOKED" })).toBeGreaterThan(0);
  });

  it("locks an account after repeated failed login attempts", async () => {
    await createUser(UserRole.OperatorAdmin, "lockout-user");

    for (let attempt = 0; attempt < env.LOGIN_MAX_ATTEMPTS; attempt += 1) {
      await request(app)
        .post("/api/auth/login")
        .send({ email: "lockout-user@example.com", password: "Wrong123!" })
        .expect(attempt === env.LOGIN_MAX_ATTEMPTS - 1 ? 429 : 401);
    }

    await request(app)
      .post("/api/auth/login")
      .send({ email: "lockout-user@example.com", password: "Correct123!" })
      .expect(429);
  });

  it("denies missing permissions", async () => {
    await createUser(UserRole.SupportStaff, "support-user");
    const loginResponse = await loginAs("support-user@example.com");

    await request(app)
      .get("/api/admin/security")
      .set("Authorization", `Bearer ${loginResponse.body.data.accessToken}`)
      .expect(403);
  });

  it("denies cross-operator access", async () => {
    await createUser(UserRole.OperatorAdmin, "scoped-admin");
    const loginResponse = await loginAs("scoped-admin@example.com");

    await request(app)
      .get(`/api/operators/${operatorB.id}/locations/${operatorB.locationA}/probe`)
      .set("Authorization", `Bearer ${loginResponse.body.data.accessToken}`)
      .expect(403);
  });

  it("enforces branch manager location restrictions", async () => {
    await createUser(UserRole.BranchManager, "branch-manager", {
      locations: [operatorA.locationA],
    });
    const loginResponse = await loginAs("branch-manager@example.com");

    await request(app)
      .get(`/api/operators/${operatorA.id}/locations/${operatorA.locationA}/probe`)
      .set("Authorization", `Bearer ${loginResponse.body.data.accessToken}`)
      .expect(200);

    await request(app)
      .get(`/api/operators/${operatorA.id}/locations/${operatorA.locationB}/probe`)
      .set("Authorization", `Bearer ${loginResponse.body.data.accessToken}`)
      .expect(403);
  });

  it("denies tenant users from operator administration", async () => {
    await createUser(UserRole.TenantMember, "tenant-member");
    const loginResponse = await loginAs("tenant-member@example.com");

    await request(app)
      .get("/api/admin/security")
      .set("Authorization", `Bearer ${loginResponse.body.data.accessToken}`)
      .expect(403);
  });

  it("revokes sessions through the session revocation endpoint", async () => {
    await createUser(UserRole.OperatorAdmin, "session-admin");
    const loginResponse = await loginAs("session-admin@example.com");
    const session = await SessionModel.findOne();

    await request(app)
      .post(`/api/auth/sessions/${session?._id.toString()}/revoke`)
      .set("Authorization", `Bearer ${loginResponse.body.data.accessToken}`)
      .expect(200);

    const revoked = await SessionModel.findById(session?._id);
    expect(revoked?.status).toBe("REVOKED");
  });
});
