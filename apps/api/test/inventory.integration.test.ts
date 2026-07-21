import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CabinType,
  OperationalStatus,
  Permission,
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
import {
  CabinModel,
  FloorModel,
  LocationModel,
  SeatModel,
} from "../src/modules/inventory/inventory.models.js";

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
let allowedLocationId: string;
let otherLocationId: string;
let floorId: string;
let token: string;
let otherOperatorId: string;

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

async function createManager(locationIds: string[]) {
  token = await createUserToken("manager@example.com", UserRole.BranchManager, locationIds);
}

async function createUserToken(email: string, roleName: UserRole, locationIds: string[]) {
  const user = await UserModel.create({
    email,
    name: roleName,
    status: "ACTIVE",
    passwordHash: await hashPassword("Correct123!"),
  });
  await OperatorMembershipModel.create({
    userId: user._id,
    operatorId: new Types.ObjectId(operatorId),
    roleNames: [roleName],
    locationIds: locationIds.map((id) => new Types.ObjectId(id)),
    isDefault: true,
  });
  const response = await request(app)
    .post("/api/auth/login")
    .send({ email, password: "Correct123!" })
    .expect(200);

  return response.body.data.accessToken as string;
}

function locationPayload(code: string) {
  return {
    name: `Location ${code}`,
    code,
    address: { line1: "Street 1", city: "Jaipur", state: "Rajasthan", postalCode: "302001" },
    contactDetails: { phone: "+91-9000000000", email: `${code.toLowerCase()}@example.com` },
    businessHours: { timezone: "Asia/Kolkata", weekly: [] },
    gstConfiguration: { enabled: true, gstin: "08ABCDE1234F1Z5", legalName: `Location ${code}` },
    status: OperationalStatus.Active,
    amenityIds: [],
  };
}

function cabinPayload(overrides: Record<string, unknown> = {}) {
  return {
    cabinNumber: "A-101",
    name: "Cabin A-101",
    locationId: allowedLocationId,
    floorId,
    capacity: 4,
    cabinType: CabinType.PrivateOffice,
    areaSqFt: 220,
    fullCabinMonthlyPricePaise: 6000000,
    perSeatMonthlyPricePaise: 1500000,
    amenityIds: [],
    images: [],
    status: OperationalStatus.Active,
    ...overrides,
  };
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
  const otherOperator = await OperatorModel.create({ name: "Other Operator", slug: "other" });
  operatorId = operator._id.toString();
  otherOperatorId = otherOperator._id.toString();
  const allowed = await LocationModel.create({
    ...locationPayload("ALLOWED"),
    operatorId: operator._id,
  });
  const other = await LocationModel.create({
    ...locationPayload("OTHER"),
    operatorId: operator._id,
  });
  allowedLocationId = allowed._id.toString();
  otherLocationId = other._id.toString();
  const floor = await FloorModel.create({
    operatorId: operator._id,
    locationId: allowed._id,
    name: "First Floor",
    code: "FF",
    level: 1,
    status: OperationalStatus.Active,
  });
  floorId = floor._id.toString();
  await createManager([allowedLocationId]);
});

describe("Phase 3 inventory rules", () => {
  it("allows operator admins to read inventory", async () => {
    const adminToken = await createUserToken("operator-admin@example.com", UserRole.OperatorAdmin, [
      allowedLocationId,
    ]);

    const response = await request(app)
      .get("/api/inventory/locations?q=")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.data.items).toHaveLength(2);
  });

  it("allows branch managers to read assigned-location inventory", async () => {
    const response = await request(app)
      .get(`/api/inventory/cabins?q=&locationId=${allowedLocationId}`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(response.body.data.items).toEqual([]);
  });

  it("returns 403 for authenticated users lacking inventory read permission", async () => {
    const tenantToken = await createUserToken("tenant-user@example.com", UserRole.TenantMember, [
      allowedLocationId,
    ]);

    const response = await request(app)
      .get("/api/inventory/locations?q=")
      .set("Authorization", `Bearer ${tenantToken}`)
      .expect(403);

    expect(response.body.error).toMatchObject({
      code: "FORBIDDEN",
      message: "Missing permission: inventory:read",
    });
  });

  it("returns 401 for unauthenticated inventory requests", async () => {
    const response = await request(app).get("/api/inventory/locations?q=").expect(401);

    expect(response.body.error).toMatchObject({
      code: "UNAUTHORIZED",
      message: "Authentication is required",
    });
  });

  it("denies cross-operator context selection for non-platform users", async () => {
    const adminToken = await createUserToken(
      "operator-admin-cross@example.com",
      UserRole.OperatorAdmin,
      [allowedLocationId],
    );

    const response = await request(app)
      .get("/api/inventory/locations?q=")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("x-admin-operator-id", otherOperatorId)
      .expect(403);

    expect(response.body.error).toMatchObject({
      code: "FORBIDDEN",
      message: "Only platform administrators may select an operator context",
    });
  });

  it("creates a cabin and generates individual seats", async () => {
    const response = await request(app)
      .post("/api/inventory/cabins")
      .set("Authorization", `Bearer ${token}`)
      .send(cabinPayload())
      .expect(201);

    expect(response.body.data.seats).toHaveLength(4);
    expect(await SeatModel.countDocuments({ cabinId: response.body.data.id })).toBe(4);
  });

  it("enforces cabin number uniqueness within location and floor", async () => {
    await request(app)
      .post("/api/inventory/cabins")
      .set("Authorization", `Bearer ${token}`)
      .send(cabinPayload())
      .expect(201);
    await request(app)
      .post("/api/inventory/cabins")
      .set("Authorization", `Bearer ${token}`)
      .send(cabinPayload())
      .expect(409);
  });

  it("enforces unique custom seat labels within a cabin", async () => {
    await request(app)
      .post("/api/inventory/cabins")
      .set("Authorization", `Bearer ${token}`)
      .send(cabinPayload({ seatLabels: ["A", "A", "B", "C"] }))
      .expect(400);
  });

  it("requires safe operation for capacity reduction below existing seat count", async () => {
    const response = await request(app)
      .post("/api/inventory/cabins")
      .set("Authorization", `Bearer ${token}`)
      .send(cabinPayload())
      .expect(201);

    await request(app)
      .patch(`/api/inventory/cabins/${response.body.data.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ capacity: 2 })
      .expect(400);
  });

  it("does not show archived or inactive parents as available", async () => {
    await request(app)
      .post("/api/inventory/cabins")
      .set("Authorization", `Bearer ${token}`)
      .send(cabinPayload())
      .expect(201);
    await LocationModel.updateOne(
      { _id: new Types.ObjectId(allowedLocationId) },
      { $set: { archivedAt: new Date(), status: OperationalStatus.Inactive } },
    );

    const response = await request(app)
      .get("/api/inventory/cabins/available")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(response.body.data).toHaveLength(0);
  });

  it("denies branch managers outside assigned locations", async () => {
    await request(app)
      .post("/api/inventory/cabins")
      .set("Authorization", `Bearer ${token}`)
      .send(cabinPayload({ locationId: otherLocationId }))
      .expect(403);
  });

  it("archives cabins and seats with soft delete", async () => {
    const response = await request(app)
      .post("/api/inventory/cabins")
      .set("Authorization", `Bearer ${token}`)
      .send(cabinPayload())
      .expect(201);

    await request(app)
      .post(`/api/inventory/cabins/${response.body.data.id}/archive`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    const cabin = await CabinModel.findById(response.body.data.id);
    expect(cabin?.archivedAt).toBeInstanceOf(Date);
    expect(
      await SeatModel.countDocuments({ cabinId: cabin?._id, archivedAt: { $exists: true } }),
    ).toBe(4);
  });
});
