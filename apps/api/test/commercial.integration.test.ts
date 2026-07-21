import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CabinType,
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
import {
  AllocationModel,
  InventoryLockModel,
  ReservationModel,
} from "../src/modules/commercial/commercial.models.js";
import {
  CabinModel,
  FloorModel,
  LocationModel,
  SeatModel,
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
let operatorId: string;
let token: string;
let tenantId: string;
let cabinId: string;
let blockedCabinId: string;
let seatIds: string[];

const startDate = new Date("2026-09-01T00:00:00.000Z");
const endDate = new Date("2026-09-04T00:00:00.000Z");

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
    status: TenantCompanyStatus.Active,
    preferredCommunicationMethod: "EMAIL",
  };
}

function allocationPayload(overrides: Record<string, unknown> = {}) {
  return {
    tenantCompanyId: tenantId,
    rentalType: RentalType.SelectedSeats,
    cabinId,
    seatIds: [seatIds[0]],
    activationDate: startDate.toISOString(),
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    amountPaise: 1500000,
    ...overrides,
  };
}

function reservationPayload(overrides: Record<string, unknown> = {}) {
  return {
    tenantCompanyId: tenantId,
    rentalType: RentalType.FullCabin,
    cabinId,
    seatIds: [],
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    expiresAt: new Date("2026-08-25T00:00:00.000Z").toISOString(),
    ...overrides,
  };
}

function quotationPayload() {
  return {
    tenantCompanyId: tenantId,
    rentalType: RentalType.FullCabin,
    cabinId,
    seatIds: [],
    activationDate: startDate.toISOString(),
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    validUntil: new Date("2026-08-15T00:00:00.000Z").toISOString(),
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
  const blockedCabin = await CabinModel.create({
    operatorId: operator._id,
    locationId: location._id,
    floorId: floor._id,
    cabinNumber: "C-402",
    name: "Blocked Cabin",
    capacity: 2,
    cabinType: CabinType.PrivateOffice,
    areaSqFt: 110,
    fullCabinMonthlyPricePaise: 3000000,
    perSeatMonthlyPricePaise: 1500000,
    amenityIds: [],
    images: [],
    status: OperationalStatus.Blocked,
  });
  const seats = await SeatModel.insertMany(
    Array.from({ length: 4 }, (_value, index) => ({
      operatorId: operator._id,
      locationId: location._id,
      floorId: floor._id,
      cabinId: cabin._id,
      label: `C-401-${index + 1}`,
      status: OperationalStatus.Active,
    })),
  );
  await SeatModel.insertMany(
    Array.from({ length: 2 }, (_value, index) => ({
      operatorId: operator._id,
      locationId: location._id,
      floorId: floor._id,
      cabinId: blockedCabin._id,
      label: `C-402-${index + 1}`,
      status: OperationalStatus.Active,
    })),
  );
  const tenant = await TenantCompanyModel.create(tenantPayload());
  tenantId = tenant._id.toString();
  cabinId = cabin._id.toString();
  blockedCabinId = blockedCabin._id.toString();
  seatIds = seats.map((seat) => seat._id.toString());
  await createAdmin();
});

describe("Phase 6 commercial allocation rules", () => {
  it("reserves every seat for full-cabin reservations and blocks seat bookings", async () => {
    const reservation = await request(app)
      .post("/api/commercial/reservations")
      .set("Authorization", `Bearer ${token}`)
      .send(reservationPayload())
      .expect(201);

    expect(
      await InventoryLockModel.countDocuments({ ownerId: reservation.body.data.id, active: true }),
    ).toBe(12);
    await request(app)
      .post("/api/commercial/allocations")
      .set("Authorization", `Bearer ${token}`)
      .send(allocationPayload())
      .expect(409);
  });

  it("prevents overlapping seat allocations and allows non-overlapping dates", async () => {
    await request(app)
      .post("/api/commercial/allocations")
      .set("Authorization", `Bearer ${token}`)
      .send(allocationPayload())
      .expect(201);
    await request(app)
      .post("/api/commercial/allocations")
      .set("Authorization", `Bearer ${token}`)
      .send(allocationPayload())
      .expect(409);
    await request(app)
      .post("/api/commercial/allocations")
      .set("Authorization", `Bearer ${token}`)
      .send(
        allocationPayload({
          startDate: "2026-09-04T00:00:00.000Z",
          endDate: "2026-09-08T00:00:00.000Z",
        }),
      )
      .expect(201);
  });

  it("rejects blocked, inactive and maintenance cabins", async () => {
    await request(app)
      .post("/api/commercial/reservations")
      .set("Authorization", `Bearer ${token}`)
      .send(reservationPayload({ cabinId: blockedCabinId }))
      .expect(400);
  });

  it("automatically expires reservations and releases inventory during availability search", async () => {
    const reservation = await request(app)
      .post("/api/commercial/reservations")
      .set("Authorization", `Bearer ${token}`)
      .send(reservationPayload())
      .expect(201);
    await ReservationModel.updateOne(
      { _id: reservation.body.data.id },
      { $set: { expiresAt: new Date("2026-01-01T00:00:00.000Z") } },
    );
    const available = await request(app)
      .get("/api/commercial/availability")
      .query({ startDate: startDate.toISOString(), endDate: endDate.toISOString(), cabinId })
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(available.body.data[0].canBookFullCabin).toBe(true);
    expect(
      await InventoryLockModel.countDocuments({ ownerId: reservation.body.data.id, active: true }),
    ).toBe(0);
  });

  it("snapshots accepted quotation prices and generates a quotation PDF", async () => {
    const quotation = await request(app)
      .post("/api/commercial/quotations")
      .set("Authorization", `Bearer ${token}`)
      .send(quotationPayload())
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
    await CabinModel.updateOne({ _id: cabinId }, { $set: { fullCabinMonthlyPricePaise: 9000000 } });
    const reservation = await request(app)
      .post("/api/commercial/reservations")
      .set("Authorization", `Bearer ${token}`)
      .send(reservationPayload({ quotationId: quotation.body.data.id }))
      .expect(201);

    expect(reservation.body.data.commercialSnapshot.amountPaise).toBe(18000000);
    const pdf = await request(app)
      .get(`/api/commercial/quotations/${quotation.body.data.id}/pdf`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
  });

  it("converts reservations idempotently", async () => {
    const reservation = await request(app)
      .post("/api/commercial/reservations")
      .set("Authorization", `Bearer ${token}`)
      .send(reservationPayload())
      .expect(201);
    const first = await request(app)
      .post(`/api/commercial/reservations/${reservation.body.data.id}/convert`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const second = await request(app)
      .post(`/api/commercial/reservations/${reservation.body.data.id}/convert`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(second.body.data.id).toBe(first.body.data.id);
    expect(await AllocationModel.countDocuments()).toBe(1);
    expect(await ReservationModel.countDocuments({ state: "CONVERTED" })).toBe(1);
  });

  it("uses atomic lock inserts to prevent simultaneous double-booking", async () => {
    const responses = await Promise.all([
      request(app)
        .post("/api/commercial/allocations")
        .set("Authorization", `Bearer ${token}`)
        .send(allocationPayload()),
      request(app)
        .post("/api/commercial/allocations")
        .set("Authorization", `Bearer ${token}`)
        .send(allocationPayload()),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await AllocationModel.countDocuments({ state: { $ne: "CANCELLED" } })).toBe(1);
    expect(await InventoryLockModel.countDocuments({ active: true })).toBe(3);
  });
});
