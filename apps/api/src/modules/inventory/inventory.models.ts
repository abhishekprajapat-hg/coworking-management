import { Schema, model, type Types } from "mongoose";
import { CabinType, OperationalStatus } from "@the-office-on-rent/shared";

export type Address = {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
};

export type ContactDetails = {
  phone?: string;
  email?: string;
};

export type BusinessHours = {
  timezone: string;
  weekly: Array<{ day: string; open: string; close: string; closed: boolean }>;
};

export type GstConfiguration = {
  gstin?: string;
  legalName?: string;
  enabled: boolean;
};

export type AmenityDocument = {
  operatorId: Types.ObjectId;
  name: string;
  code: string;
  description?: string;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type LocationDocument = {
  operatorId: Types.ObjectId;
  name: string;
  code: string;
  address: Address;
  contactDetails: ContactDetails;
  businessHours: BusinessHours;
  gstConfiguration: GstConfiguration;
  status: OperationalStatus;
  amenityIds: Types.ObjectId[];
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type BuildingDocument = {
  operatorId: Types.ObjectId;
  locationId: Types.ObjectId;
  name: string;
  code: string;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type FloorDocument = {
  operatorId: Types.ObjectId;
  locationId: Types.ObjectId;
  buildingId?: Types.ObjectId;
  name: string;
  code: string;
  level: number;
  status: OperationalStatus;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type CabinDocument = {
  operatorId: Types.ObjectId;
  locationId: Types.ObjectId;
  buildingId?: Types.ObjectId;
  floorId: Types.ObjectId;
  cabinNumber: string;
  name: string;
  capacity: number;
  cabinType: CabinType;
  areaSqFt: number;
  fullCabinMonthlyPricePaise: number;
  perSeatMonthlyPricePaise: number;
  amenityIds: Types.ObjectId[];
  images: string[];
  availableFrom?: Date;
  status: OperationalStatus;
  internalNotes?: string;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type SeatDocument = {
  operatorId: Types.ObjectId;
  locationId: Types.ObjectId;
  floorId: Types.ObjectId;
  cabinId: Types.ObjectId;
  label: string;
  status: OperationalStatus;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const objectId = { type: Schema.Types.ObjectId, required: true, index: true };

const amenitySchema = new Schema<AmenityDocument>(
  {
    operatorId: objectId,
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    description: { type: String },
    archivedAt: { type: Date },
  },
  { timestamps: true },
);
amenitySchema.index({ operatorId: 1, code: 1 }, { unique: true });

const locationSchema = new Schema<LocationDocument>(
  {
    operatorId: objectId,
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    address: {
      line1: { type: String, required: true },
      line2: { type: String },
      city: { type: String, required: true, index: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: true },
    },
    contactDetails: {
      phone: { type: String },
      email: { type: String },
    },
    businessHours: {
      timezone: { type: String, required: true },
      weekly: [
        {
          day: { type: String, required: true },
          open: { type: String, required: true },
          close: { type: String, required: true },
          closed: { type: Boolean, required: true },
        },
      ],
    },
    gstConfiguration: {
      gstin: { type: String },
      legalName: { type: String },
      enabled: { type: Boolean, required: true, default: false },
    },
    status: { type: String, enum: Object.values(OperationalStatus), required: true },
    amenityIds: [{ type: Schema.Types.ObjectId, ref: "Amenity" }],
    archivedAt: { type: Date },
  },
  { timestamps: true },
);
locationSchema.index({ operatorId: 1, code: 1 }, { unique: true });
locationSchema.index({ operatorId: 1, status: 1, archivedAt: 1 });

const buildingSchema = new Schema<BuildingDocument>(
  {
    operatorId: objectId,
    locationId: objectId,
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    archivedAt: { type: Date },
  },
  { timestamps: true },
);
buildingSchema.index({ operatorId: 1, locationId: 1, code: 1 }, { unique: true });

const floorSchema = new Schema<FloorDocument>(
  {
    operatorId: objectId,
    locationId: objectId,
    buildingId: { type: Schema.Types.ObjectId, ref: "Building" },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    level: { type: Number, required: true },
    status: { type: String, enum: Object.values(OperationalStatus), required: true },
    archivedAt: { type: Date },
  },
  { timestamps: true },
);
floorSchema.index({ operatorId: 1, locationId: 1, code: 1 }, { unique: true });
floorSchema.index({ operatorId: 1, locationId: 1, status: 1, archivedAt: 1 });

const cabinSchema = new Schema<CabinDocument>(
  {
    operatorId: objectId,
    locationId: objectId,
    buildingId: { type: Schema.Types.ObjectId, ref: "Building" },
    floorId: objectId,
    cabinNumber: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    capacity: { type: Number, required: true, min: 1 },
    cabinType: { type: String, enum: Object.values(CabinType), required: true },
    areaSqFt: { type: Number, required: true, min: 1 },
    fullCabinMonthlyPricePaise: { type: Number, required: true, min: 0 },
    perSeatMonthlyPricePaise: { type: Number, required: true, min: 0 },
    amenityIds: [{ type: Schema.Types.ObjectId, ref: "Amenity" }],
    images: [{ type: String }],
    availableFrom: { type: Date },
    status: { type: String, enum: Object.values(OperationalStatus), required: true },
    internalNotes: { type: String },
    archivedAt: { type: Date },
  },
  { timestamps: true },
);
cabinSchema.index({ operatorId: 1, locationId: 1, floorId: 1, cabinNumber: 1 }, { unique: true });
cabinSchema.index({ operatorId: 1, locationId: 1, floorId: 1, status: 1, archivedAt: 1 });

const seatSchema = new Schema<SeatDocument>(
  {
    operatorId: objectId,
    locationId: objectId,
    floorId: objectId,
    cabinId: objectId,
    label: { type: String, required: true, trim: true },
    status: { type: String, enum: Object.values(OperationalStatus), required: true },
    archivedAt: { type: Date },
  },
  { timestamps: true },
);
seatSchema.index({ operatorId: 1, cabinId: 1, label: 1 }, { unique: true });
seatSchema.index({ operatorId: 1, cabinId: 1, status: 1, archivedAt: 1 });

export const AmenityModel = model<AmenityDocument>("Amenity", amenitySchema);
export const LocationModel = model<LocationDocument>("Location", locationSchema);
export const BuildingModel = model<BuildingDocument>("Building", buildingSchema);
export const FloorModel = model<FloorDocument>("Floor", floorSchema);
export const CabinModel = model<CabinDocument>("Cabin", cabinSchema);
export const SeatModel = model<SeatDocument>("Seat", seatSchema);
