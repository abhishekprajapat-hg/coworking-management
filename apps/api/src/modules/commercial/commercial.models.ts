import { Schema, model, type Types } from "mongoose";
import {
  AllocationState,
  InventoryLockKind,
  QuotationItemType,
  QuotationState,
  RentalType,
  ReservationState,
} from "@the-office-on-rent/shared";

type MoneySnapshot = {
  currency: string;
  amountPaise: number;
};

export type QuotationItemDocument = {
  type: QuotationItemType;
  description: string;
  quantity: number;
  unitAmountPaise: number;
  totalAmountPaise: number;
  taxable: boolean;
};

export type CommercialResourceSnapshot = {
  rentalType: RentalType;
  locationId: Types.ObjectId;
  floorId: Types.ObjectId;
  cabinId: Types.ObjectId;
  seatIds: Types.ObjectId[];
  cabinNumber: string;
  cabinName: string;
  seatLabels: string[];
  capacity: number;
  fullCabinMonthlyPricePaise: number;
  perSeatMonthlyPricePaise: number;
};

export type QuotationDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  state: QuotationState;
  currentVersionId?: Types.ObjectId;
  validUntil?: Date;
  acceptedAt?: Date;
  rejectedAt?: Date;
  cancelledAt?: Date;
  createdByUserId?: Types.ObjectId;
  updatedByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type QuotationVersionDocument = {
  operatorId: Types.ObjectId;
  quotationId: Types.ObjectId;
  versionNumber: number;
  stateSnapshot: QuotationState;
  rentalType: RentalType;
  activationDate: Date;
  startDate: Date;
  endDate: Date;
  resourceSnapshot: CommercialResourceSnapshot;
  items: QuotationItemDocument[];
  subtotalPaise: number;
  taxPaise: number;
  discountPaise: number;
  securityDepositPaise: number;
  totalPaise: number;
  currency: string;
  notes?: string;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
};

export type ReservationDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  quotationId?: Types.ObjectId;
  quotationVersionId?: Types.ObjectId;
  state: ReservationState;
  rentalType: RentalType;
  startDate: Date;
  endDate: Date;
  expiresAt: Date;
  convertedAt?: Date;
  cancelledAt?: Date;
  allocationId?: Types.ObjectId;
  resourceSnapshot: CommercialResourceSnapshot;
  commercialSnapshot: MoneySnapshot;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type AllocationDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  reservationId?: Types.ObjectId;
  quotationId?: Types.ObjectId;
  quotationVersionId?: Types.ObjectId;
  state: AllocationState;
  rentalType: RentalType;
  activationDate: Date;
  startDate: Date;
  endDate: Date;
  endedAt?: Date;
  cancelledAt?: Date;
  resourceSnapshot: CommercialResourceSnapshot;
  commercialSnapshot: MoneySnapshot;
  createdByUserId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export type InventoryLockDocument = {
  operatorId: Types.ObjectId;
  tenantCompanyId: Types.ObjectId;
  locationId: Types.ObjectId;
  floorId: Types.ObjectId;
  cabinId: Types.ObjectId;
  seatId: Types.ObjectId;
  ownerKind: InventoryLockKind;
  ownerId: Types.ObjectId;
  lockDate: Date;
  startDate: Date;
  endDate: Date;
  active: boolean;
  releasedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const objectId = { type: Schema.Types.ObjectId, required: true, index: true };

const itemSchema = new Schema<QuotationItemDocument>(
  {
    type: { type: String, enum: Object.values(QuotationItemType), required: true },
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitAmountPaise: { type: Number, required: true },
    totalAmountPaise: { type: Number, required: true },
    taxable: { type: Boolean, required: true, default: true },
  },
  { _id: false },
);

const resourceSnapshotSchema = new Schema<CommercialResourceSnapshot>(
  {
    rentalType: { type: String, enum: Object.values(RentalType), required: true },
    locationId: objectId,
    floorId: objectId,
    cabinId: objectId,
    seatIds: [{ type: Schema.Types.ObjectId, required: true }],
    cabinNumber: { type: String, required: true },
    cabinName: { type: String, required: true },
    seatLabels: [{ type: String, required: true }],
    capacity: { type: Number, required: true },
    fullCabinMonthlyPricePaise: { type: Number, required: true },
    perSeatMonthlyPricePaise: { type: Number, required: true },
  },
  { _id: false },
);

const quotationSchema = new Schema<QuotationDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    state: { type: String, enum: Object.values(QuotationState), required: true },
    currentVersionId: { type: Schema.Types.ObjectId, ref: "QuotationVersion" },
    validUntil: { type: Date },
    acceptedAt: { type: Date },
    rejectedAt: { type: Date },
    cancelledAt: { type: Date },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    updatedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
quotationSchema.index({ operatorId: 1, tenantCompanyId: 1, state: 1 });

const quotationVersionSchema = new Schema<QuotationVersionDocument>({
  operatorId: objectId,
  quotationId: objectId,
  versionNumber: { type: Number, required: true, min: 1 },
  stateSnapshot: { type: String, enum: Object.values(QuotationState), required: true },
  rentalType: { type: String, enum: Object.values(RentalType), required: true },
  activationDate: { type: Date, required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  resourceSnapshot: { type: resourceSnapshotSchema, required: true },
  items: [itemSchema],
  subtotalPaise: { type: Number, required: true },
  taxPaise: { type: Number, required: true },
  discountPaise: { type: Number, required: true },
  securityDepositPaise: { type: Number, required: true },
  totalPaise: { type: Number, required: true },
  currency: { type: String, required: true, default: "INR" },
  notes: { type: String },
  createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  createdAt: { type: Date, required: true, default: Date.now },
});
quotationVersionSchema.index({ operatorId: 1, quotationId: 1, versionNumber: 1 }, { unique: true });

const reservationSchema = new Schema<ReservationDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    quotationId: { type: Schema.Types.ObjectId, ref: "Quotation" },
    quotationVersionId: { type: Schema.Types.ObjectId, ref: "QuotationVersion" },
    state: { type: String, enum: Object.values(ReservationState), required: true },
    rentalType: { type: String, enum: Object.values(RentalType), required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    convertedAt: { type: Date },
    cancelledAt: { type: Date },
    allocationId: { type: Schema.Types.ObjectId, ref: "Allocation" },
    resourceSnapshot: { type: resourceSnapshotSchema, required: true },
    commercialSnapshot: {
      currency: { type: String, required: true, default: "INR" },
      amountPaise: { type: Number, required: true },
    },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
reservationSchema.index({ operatorId: 1, tenantCompanyId: 1, state: 1 });
reservationSchema.index({ operatorId: 1, expiresAt: 1, state: 1 });

const allocationSchema = new Schema<AllocationDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    reservationId: { type: Schema.Types.ObjectId, ref: "Reservation" },
    quotationId: { type: Schema.Types.ObjectId, ref: "Quotation" },
    quotationVersionId: { type: Schema.Types.ObjectId, ref: "QuotationVersion" },
    state: { type: String, enum: Object.values(AllocationState), required: true },
    rentalType: { type: String, enum: Object.values(RentalType), required: true },
    activationDate: { type: Date, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    endedAt: { type: Date },
    cancelledAt: { type: Date },
    resourceSnapshot: { type: resourceSnapshotSchema, required: true },
    commercialSnapshot: {
      currency: { type: String, required: true, default: "INR" },
      amountPaise: { type: Number, required: true },
    },
    createdByUserId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
allocationSchema.index({ operatorId: 1, tenantCompanyId: 1, state: 1 });
allocationSchema.index({ operatorId: 1, startDate: 1, endDate: 1 });

const inventoryLockSchema = new Schema<InventoryLockDocument>(
  {
    operatorId: objectId,
    tenantCompanyId: objectId,
    locationId: objectId,
    floorId: objectId,
    cabinId: objectId,
    seatId: objectId,
    ownerKind: { type: String, enum: Object.values(InventoryLockKind), required: true },
    ownerId: objectId,
    lockDate: { type: Date, required: true, index: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    active: { type: Boolean, required: true, default: true },
    releasedAt: { type: Date },
  },
  { timestamps: true },
);
inventoryLockSchema.index(
  { operatorId: 1, seatId: 1, lockDate: 1, active: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);
inventoryLockSchema.index({ operatorId: 1, cabinId: 1, startDate: 1, endDate: 1, active: 1 });
inventoryLockSchema.index({ ownerKind: 1, ownerId: 1, active: 1 });

export const QuotationModel = model<QuotationDocument>("Quotation", quotationSchema);
export const QuotationVersionModel = model<QuotationVersionDocument>(
  "QuotationVersion",
  quotationVersionSchema,
);
export const ReservationModel = model<ReservationDocument>("Reservation", reservationSchema);
export const AllocationModel = model<AllocationDocument>("Allocation", allocationSchema);
export const InventoryLockModel = model<InventoryLockDocument>(
  "InventoryLock",
  inventoryLockSchema,
);
