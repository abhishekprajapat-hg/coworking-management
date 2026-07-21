import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { loadEnv } from "../config/env.js";
import { createLogger } from "../config/logger.js";
import { TaxConfigurationModel } from "../modules/billing/billing.models.js";
import { QuotationModel, QuotationVersionModel } from "../modules/commercial/commercial.models.js";
import {
  AmenityModel,
  CabinModel,
  FloorModel,
  LocationModel,
  SeatModel,
} from "../modules/inventory/inventory.models.js";
import { seedDefaultRequirements } from "../modules/kyc/kyc.service.js";
import {
  createReminderSchedule,
  seedDefaultNotificationTemplates,
} from "../modules/notifications/notification.service.js";
import {
  AnnouncementModel,
  MeetingRoomModel,
  SupportTicketModel,
} from "../modules/operations/operations.models.js";
import { hashPassword } from "../modules/security/password.service.js";
import { syncSystemRbac } from "../modules/security/rbac.service.js";
import {
  OperatorMembershipModel,
  OperatorModel,
  UserModel,
} from "../modules/security/security.models.js";
import { TenantCompanyModel, TenantMemberModel } from "../modules/tenants/tenant.models.js";
import {
  CabinType,
  CommunicationMethod,
  OperationalStatus,
  QuotationItemType,
  QuotationState,
  AnnouncementAudience,
  NotificationChannel,
  NotificationEventType,
  RentalType,
  TenantCompanyStatus,
  TenantCompanyType,
  TenantMemberAccessStatus,
  TicketPriority,
  TicketStatus,
  UserRole,
  type UserRole as UserRoleType,
} from "@the-office-on-rent/shared";
import { Types } from "mongoose";

const env = loadEnv();
const logger = createLogger(env);

try {
  await connectDatabase(env.MONGODB_URI, logger);
  await syncSystemRbac();
  const operator = await OperatorModel.findOneAndUpdate(
    { slug: "development-operator" },
    { $set: { name: "Development Operator", slug: "development-operator" } },
    { new: true, upsert: true },
  );
  await TaxConfigurationModel.findOneAndUpdate(
    { operatorId: operator._id },
    {
      $setOnInsert: {
        operatorId: operator._id,
        gstin: "08ABCDE1234F1Z5",
        supplyStateCode: "RJ",
        cgstRateBps: 900,
        sgstRateBps: 900,
        igstRateBps: 1800,
        invoicePrefix: "INV",
        creditNotePrefix: "CN",
        paymentPrefix: "PAY",
        nextInvoiceSequence: 1,
        nextCreditNoteSequence: 1,
        nextPaymentSequence: 1,
        dueDays: 7,
        lateFeePaise: 0,
      },
    },
    { upsert: true },
  );
  await seedDefaultRequirements(operator._id.toString());
  await seedDefaultNotificationTemplates({
    operatorId: operator._id.toString(),
    locationIds: [],
  });
  for (const schedule of [
    {
      eventType: NotificationEventType.RentDueSoon,
      channel: NotificationChannel.InApp,
      offsetMinutes: 24 * 60,
      timezone: "Asia/Kolkata",
      description: "One-day rent due reminder for tenant notification centers",
    },
    {
      eventType: NotificationEventType.AgreementExpiring,
      channel: NotificationChannel.InApp,
      offsetMinutes: 30 * 24 * 60,
      timezone: "Asia/Kolkata",
      description: "Thirty-day agreement expiry reminder",
    },
  ]) {
    await createReminderSchedule(
      { operatorId: operator._id.toString(), locationIds: [] },
      schedule,
    );
  }
  const locationId = new Types.ObjectId("64f000000000000000000001");
  const roleEntries: UserRoleType[] = Object.values(UserRole);

  for (const roleName of roleEntries) {
    const email = `${roleName.toLowerCase().replaceAll("_", ".")}@theofficeonrent.local`;
    const user = await UserModel.findOneAndUpdate(
      { email },
      {
        $set: {
          email,
          name: roleName
            .toLowerCase()
            .split("_")
            .map((part) => part[0]!.toUpperCase() + part.slice(1))
            .join(" "),
          status: "ACTIVE",
          passwordHash: await hashPassword("ChangeMe123!"),
        },
      },
      { new: true, upsert: true },
    );
    await OperatorMembershipModel.findOneAndUpdate(
      { userId: user._id, operatorId: operator._id },
      {
        $set: {
          roleNames: [roleName],
          locationIds: [locationId],
          isDefault: true,
        },
      },
      { upsert: true },
    );
  }

  const amenities = await Promise.all(
    [
      ["High-speed Wi-Fi", "WIFI"],
      ["Tea and coffee", "PANTRY"],
      ["Whiteboard", "WHITEBOARD"],
      ["Projector", "PROJECTOR"],
      ["Storage", "STORAGE"],
    ].map(([name, code]) =>
      AmenityModel.findOneAndUpdate(
        { operatorId: operator._id, code },
        { $set: { name, code, operatorId: operator._id } },
        { new: true, upsert: true },
      ),
    ),
  );

  const weekly = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((day) => ({
    day,
    open: "09:00",
    close: "19:00",
    closed: day === "SUN",
  }));
  const locations = await Promise.all(
    [
      {
        name: "The Office on Rent - Central",
        code: "CENTRAL",
        city: "Jaipur",
      },
      {
        name: "The Office on Rent - North",
        code: "NORTH",
        city: "Delhi",
      },
    ].map((location) =>
      LocationModel.findOneAndUpdate(
        { operatorId: operator._id, code: location.code },
        {
          $set: {
            operatorId: operator._id,
            name: location.name,
            code: location.code,
            address: {
              line1: "Business Park Road",
              city: location.city,
              state: location.city === "Jaipur" ? "Rajasthan" : "Delhi",
              postalCode: location.city === "Jaipur" ? "302001" : "110001",
            },
            contactDetails: { phone: "+91-9000000000", email: "hello@theofficeonrent.local" },
            businessHours: { timezone: "Asia/Kolkata", weekly },
            gstConfiguration: { enabled: true, gstin: "08ABCDE1234F1Z5", legalName: location.name },
            status: OperationalStatus.Active,
            amenityIds: amenities.map((amenity) => amenity._id),
          },
        },
        { new: true, upsert: true },
      ),
    ),
  );

  const floors = [];

  for (const location of locations) {
    for (const floor of [
      { name: "Ground Floor", code: "GF", level: 0 },
      { name: "First Floor", code: "FF", level: 1 },
    ]) {
      floors.push(
        await FloorModel.findOneAndUpdate(
          { operatorId: operator._id, locationId: location._id, code: floor.code },
          {
            $set: {
              ...floor,
              operatorId: operator._id,
              locationId: location._id,
              status: OperationalStatus.Active,
            },
          },
          { new: true, upsert: true },
        ),
      );
    }
  }

  const cabinSeeds = [
    {
      cabinNumber: "C-401",
      name: "Four Seat Active Cabin",
      capacity: 4,
      status: OperationalStatus.Active,
    },
    {
      cabinNumber: "C-602",
      name: "Six Seat Blocked Cabin",
      capacity: 6,
      status: OperationalStatus.Blocked,
    },
    {
      cabinNumber: "C-803",
      name: "Eight Seat Maintenance Cabin",
      capacity: 8,
      status: OperationalStatus.UnderMaintenance,
    },
  ];

  for (const [index, cabinSeed] of cabinSeeds.entries()) {
    const floor = floors[index % floors.length]!;
    const cabin = await CabinModel.findOneAndUpdate(
      {
        operatorId: operator._id,
        locationId: floor.locationId,
        floorId: floor._id,
        cabinNumber: cabinSeed.cabinNumber,
      },
      {
        $set: {
          ...cabinSeed,
          operatorId: operator._id,
          locationId: floor.locationId,
          floorId: floor._id,
          cabinType: CabinType.PrivateOffice,
          areaSqFt: cabinSeed.capacity * 55,
          fullCabinMonthlyPricePaise: cabinSeed.capacity * 12_000_00,
          perSeatMonthlyPricePaise: 15_000_00,
          amenityIds: amenities.slice(0, 3).map((amenity) => amenity._id),
          images: [],
          availableFrom: new Date(),
          internalNotes: "Seeded Phase 3 inventory example",
        },
      },
      { new: true, upsert: true },
    );

    await SeatModel.deleteMany({ cabinId: cabin._id });
    await SeatModel.insertMany(
      Array.from({ length: cabin.capacity }, (_value, seatIndex) => ({
        operatorId: operator._id,
        locationId: cabin.locationId,
        floorId: cabin.floorId,
        cabinId: cabin._id,
        label: `${cabin.cabinNumber}-${seatIndex + 1}`,
        status: cabin.status,
      })),
    );
  }

  const tenantSeeds = [
    {
      legalName: "Acme Innovations Private Limited",
      displayName: "Acme Innovations",
      email: "admin@acme.local",
      phone: "+91-9111111111",
      pan: "ABCDE1234F",
      gstin: "08ABCDE1234F1Z5",
      status: TenantCompanyStatus.Active,
    },
    {
      legalName: "Bright Labs LLP",
      displayName: "Bright Labs",
      email: "hello@brightlabs.local",
      phone: "+91-9222222222",
      pan: "FGHIJ5678K",
      gstin: "07FGHIJ5678K1Z2",
      status: TenantCompanyStatus.Onboarding,
    },
  ];

  for (const tenantSeed of tenantSeeds) {
    const tenant = await TenantCompanyModel.findOneAndUpdate(
      { operatorId: operator._id, normalizedEmail: tenantSeed.email },
      {
        $set: {
          ...tenantSeed,
          operatorId: operator._id,
          companyType: TenantCompanyType.PrivateLimited,
          authorizedContact: {
            name: `${tenantSeed.displayName} Admin`,
            email: tenantSeed.email,
            phone: tenantSeed.phone,
          },
          billingContact: {
            name: `${tenantSeed.displayName} Billing`,
            email: tenantSeed.email,
            phone: tenantSeed.phone,
          },
          normalizedEmail: tenantSeed.email,
          normalizedPhone: tenantSeed.phone.replace(/\D/g, ""),
          normalizedPan: tenantSeed.pan,
          normalizedGstin: tenantSeed.gstin,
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
          preferredCommunicationMethod: CommunicationMethod.Email,
          notes: "Seeded Phase 4 tenant company",
        },
      },
      { new: true, upsert: true },
    );

    for (const member of [
      {
        fullName: `${tenant.displayName} Member One`,
        email: `one.${tenant.email}`,
        phone: "+91-9333333333",
      },
      {
        fullName: `${tenant.displayName} Member Two`,
        email: `two.${tenant.email}`,
        phone: "+91-9444444444",
      },
    ]) {
      await TenantMemberModel.findOneAndUpdate(
        { operatorId: operator._id, tenantCompanyId: tenant._id, normalizedEmail: member.email },
        {
          $set: {
            ...member,
            operatorId: operator._id,
            tenantCompanyId: tenant._id,
            normalizedEmail: member.email,
            normalizedPhone: member.phone.replace(/\D/g, ""),
            employeeIdentifier: member.email.split("@")[0],
            designation: "Team Member",
            accessStatus: TenantMemberAccessStatus.Active,
            joinDate: new Date(),
          },
        },
        { upsert: true },
      );
    }
  }

  const seededTenant = await TenantCompanyModel.findOne({
    operatorId: operator._id,
    normalizedEmail: tenantSeeds[0]!.email,
  }).lean();
  if (seededTenant) {
    for (const roleName of [UserRole.TenantAdmin, UserRole.TenantMember]) {
      const email = `${roleName.toLowerCase().replaceAll("_", ".")}@theofficeonrent.local`;
      const user = await UserModel.findOne({ email }).lean();
      if (user) {
        await OperatorMembershipModel.updateOne(
          { userId: user._id, operatorId: operator._id },
          { $set: { tenantId: seededTenant._id, roleNames: [roleName], isDefault: true } },
        );
      }
    }
  }
  const seededCabin = await CabinModel.findOne({
    operatorId: operator._id,
    cabinNumber: "C-401",
  }).lean();
  const seededSeats = seededCabin
    ? await SeatModel.find({ operatorId: operator._id, cabinId: seededCabin._id })
        .sort({ label: 1 })
        .lean()
    : [];

  if (seededTenant && seededCabin && seededSeats.length) {
    const quotation = await QuotationModel.findOneAndUpdate(
      { operatorId: operator._id, tenantCompanyId: seededTenant._id, state: QuotationState.Draft },
      {
        $set: {
          operatorId: operator._id,
          tenantCompanyId: seededTenant._id,
          state: QuotationState.Draft,
          validUntil: new Date(Date.now() + 14 * 86_400_000),
        },
      },
      { new: true, upsert: true },
    );
    const version = await QuotationVersionModel.findOneAndUpdate(
      { operatorId: operator._id, quotationId: quotation._id, versionNumber: 1 },
      {
        $set: {
          operatorId: operator._id,
          quotationId: quotation._id,
          versionNumber: 1,
          stateSnapshot: QuotationState.Draft,
          rentalType: RentalType.FullCabin,
          activationDate: new Date(Date.now() + 30 * 86_400_000),
          startDate: new Date(Date.now() + 30 * 86_400_000),
          endDate: new Date(Date.now() + 395 * 86_400_000),
          resourceSnapshot: {
            rentalType: RentalType.FullCabin,
            locationId: seededCabin.locationId,
            floorId: seededCabin.floorId,
            cabinId: seededCabin._id,
            seatIds: seededSeats.map((seat) => seat._id),
            cabinNumber: seededCabin.cabinNumber,
            cabinName: seededCabin.name,
            seatLabels: seededSeats.map((seat) => seat.label),
            capacity: seededCabin.capacity,
            fullCabinMonthlyPricePaise: seededCabin.fullCabinMonthlyPricePaise,
            perSeatMonthlyPricePaise: seededCabin.perSeatMonthlyPricePaise,
          },
          items: [
            {
              type: QuotationItemType.CabinRent,
              description: "Full cabin monthly rent",
              quantity: 1,
              unitAmountPaise: seededCabin.fullCabinMonthlyPricePaise,
              totalAmountPaise: seededCabin.fullCabinMonthlyPricePaise,
              taxable: true,
            },
            {
              type: QuotationItemType.SecurityDeposit,
              description: "Security deposit",
              quantity: 1,
              unitAmountPaise: seededCabin.fullCabinMonthlyPricePaise * 2,
              totalAmountPaise: seededCabin.fullCabinMonthlyPricePaise * 2,
              taxable: false,
            },
          ],
          subtotalPaise: seededCabin.fullCabinMonthlyPricePaise,
          taxPaise: 0,
          discountPaise: 0,
          securityDepositPaise: seededCabin.fullCabinMonthlyPricePaise * 2,
          totalPaise: seededCabin.fullCabinMonthlyPricePaise * 3,
          currency: "INR",
          notes: "Seeded Phase 6 quotation example",
        },
      },
      { new: true, upsert: true },
    );
    quotation.currentVersionId = version._id;
    await quotation.save();
  }

  const primaryLocation = locations[0]!;
  await MeetingRoomModel.findOneAndUpdate(
    { operatorId: operator._id, locationId: primaryLocation._id, code: "MR-BOARD" },
    {
      $set: {
        operatorId: operator._id,
        locationId: primaryLocation._id,
        name: "Board Room",
        code: "MR-BOARD",
        capacity: 10,
        amenityIds: amenities.slice(0, 2).map((amenity) => amenity._id),
        hourlyPricePaise: 150000,
        approvalRequired: true,
        active: true,
      },
    },
    { upsert: true },
  );
  if (seededTenant) {
    await SupportTicketModel.findOneAndUpdate(
      {
        operatorId: operator._id,
        tenantCompanyId: seededTenant._id,
        title: "Welcome support ticket",
      },
      {
        $setOnInsert: {
          operatorId: operator._id,
          tenantCompanyId: seededTenant._id,
          locationId: primaryLocation._id,
          category: "Welcome",
          priority: TicketPriority.Low,
          status: TicketStatus.Open,
          title: "Welcome support ticket",
          description: "Seeded ticket showing the Phase 11 support workflow.",
          slaDueAt: new Date(Date.now() + 24 * 60 * 60_000),
          comments: [],
          internalNotes: [],
          attachments: [],
        },
      },
      { upsert: true },
    );
  }
  await AnnouncementModel.findOneAndUpdate(
    { operatorId: operator._id, title: "Welcome to operations" },
    {
      $setOnInsert: {
        operatorId: operator._id,
        audience: AnnouncementAudience.OperatorWide,
        title: "Welcome to operations",
        body: "Phase 11 operational tools are available for support, visitors and meeting rooms.",
        visibleFrom: new Date(),
        published: true,
      },
    },
    { upsert: true },
  );

  logger.info({ operatorId: operator._id.toString() }, "Development seed completed idempotently");
} catch (error) {
  logger.error({ error }, "Development seed failed");
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
