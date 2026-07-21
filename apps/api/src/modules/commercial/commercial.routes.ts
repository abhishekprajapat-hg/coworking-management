import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import { locationScope, operatorScope } from "../../http/middleware/scope.js";
import {
  availabilityController,
  convertReservationController,
  createAllocationController,
  createQuotationController,
  createReservationController,
  getQuotationController,
  listAllocationsController,
  listQuotationsController,
  listReservationsController,
  quotationPdfController,
  transitionAllocationController,
  transitionQuotationController,
  transitionReservationController,
} from "./commercial.controller.js";

export function createCommercialRouter(env: ApiEnv): ExpressRouter {
  const router = Router();
  router.use(authenticate(env), operatorScope);

  router.get(
    "/commercial/availability",
    locationScope,
    requirePermission(Permission.InventoryRead),
    availabilityController,
  );
  router.get(
    "/commercial/quotations",
    requirePermission(Permission.QuotationsRead),
    listQuotationsController,
  );
  router.post(
    "/commercial/quotations",
    requirePermission(Permission.QuotationsWrite),
    createQuotationController,
  );
  router.get(
    "/commercial/quotations/:quotationId",
    requirePermission(Permission.QuotationsRead),
    getQuotationController,
  );
  router.post(
    "/commercial/quotations/:quotationId/transition",
    requirePermission(Permission.QuotationsWrite),
    transitionQuotationController,
  );
  router.get(
    "/commercial/quotations/:quotationId/pdf",
    requirePermission(Permission.QuotationsRead),
    quotationPdfController,
  );

  router.get(
    "/commercial/reservations",
    requirePermission(Permission.ReservationsRead),
    listReservationsController,
  );
  router.post(
    "/commercial/reservations",
    requirePermission(Permission.ReservationsWrite),
    createReservationController,
  );
  router.post(
    "/commercial/reservations/:reservationId/transition",
    requirePermission(Permission.ReservationsWrite),
    transitionReservationController,
  );
  router.post(
    "/commercial/reservations/:reservationId/convert",
    requirePermission(Permission.AllocationsWrite),
    convertReservationController,
  );

  router.get(
    "/commercial/allocations",
    requirePermission(Permission.AllocationsRead),
    listAllocationsController,
  );
  router.post(
    "/commercial/allocations",
    requirePermission(Permission.AllocationsWrite),
    createAllocationController,
  );
  router.post(
    "/commercial/allocations/:allocationId/transition",
    requirePermission(Permission.AllocationsWrite),
    transitionAllocationController,
  );

  return router;
}
