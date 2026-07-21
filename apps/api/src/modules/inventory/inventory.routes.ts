import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import { locationScope, operatorScope } from "../../http/middleware/scope.js";
import {
  archiveCabinController,
  archiveLocationController,
  createAmenityController,
  createCabinController,
  createFloorController,
  createLocationController,
  getCabinController,
  listAmenitiesController,
  listAvailableCabinsController,
  listCabinsController,
  listFloorsController,
  listLocationsController,
  updateCabinController,
} from "./inventory.controller.js";

export function createInventoryRouter(env: ApiEnv): ExpressRouter {
  const router = Router();

  router.use(authenticate(env), operatorScope);

  router.get(
    "/inventory/locations",
    requirePermission(Permission.InventoryRead),
    listLocationsController,
  );
  router.post(
    "/inventory/locations",
    requirePermission(Permission.InventoryWrite),
    createLocationController,
  );
  router.post(
    "/inventory/locations/:locationId/archive",
    requirePermission(Permission.InventoryArchive),
    archiveLocationController,
  );
  router.get(
    "/inventory/floors",
    requirePermission(Permission.InventoryRead),
    listFloorsController,
  );
  router.post(
    "/inventory/floors",
    locationScope,
    requirePermission(Permission.InventoryWrite),
    createFloorController,
  );
  router.get(
    "/inventory/amenities",
    requirePermission(Permission.InventoryRead),
    listAmenitiesController,
  );
  router.post(
    "/inventory/amenities",
    requirePermission(Permission.InventoryWrite),
    createAmenityController,
  );
  router.get(
    "/inventory/cabins",
    locationScope,
    requirePermission(Permission.InventoryRead),
    listCabinsController,
  );
  router.get(
    "/inventory/cabins/available",
    locationScope,
    requirePermission(Permission.InventoryRead),
    listAvailableCabinsController,
  );
  router.post(
    "/inventory/cabins",
    locationScope,
    requirePermission(Permission.InventoryWrite),
    createCabinController,
  );
  router.get(
    "/inventory/cabins/:cabinId",
    requirePermission(Permission.InventoryRead),
    getCabinController,
  );
  router.patch(
    "/inventory/cabins/:cabinId",
    requirePermission(Permission.InventoryWrite),
    updateCabinController,
  );
  router.post(
    "/inventory/cabins/:cabinId/archive",
    requirePermission(Permission.InventoryArchive),
    archiveCabinController,
  );

  return router;
}
