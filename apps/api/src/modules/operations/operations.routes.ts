import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import { operatorScope } from "../../http/middleware/scope.js";
import {
  addInternalNoteController,
  addTicketCommentController,
  assignTicketController,
  checkVisitorController,
  createAnnouncementController,
  createMeetingBookingController,
  createMeetingRoomController,
  createTicketController,
  createVisitorController,
  listAnnouncementsController,
  listMeetingBookingsController,
  listMeetingRoomsController,
  listTicketsController,
  listVisitorsController,
  updateMeetingBookingController,
  updateTicketStatusController,
  updateVisitorController,
} from "./operations.controller.js";

export function createOperationsRouter(env: ApiEnv): ExpressRouter {
  const router = Router();
  router.use(authenticate(env), operatorScope);

  router.get(
    "/operations/tickets",
    requirePermission(Permission.OperationsRead),
    listTicketsController,
  );
  router.post(
    "/operations/tickets",
    requirePermission(Permission.OperationsWrite),
    createTicketController,
  );
  router.post(
    "/operations/tickets/:ticketId/status",
    requirePermission(Permission.OperationsWrite),
    updateTicketStatusController,
  );
  router.post(
    "/operations/tickets/:ticketId/assign",
    requirePermission(Permission.OperationsWrite),
    assignTicketController,
  );
  router.post(
    "/operations/tickets/:ticketId/comments",
    requirePermission(Permission.OperationsWrite),
    addTicketCommentController,
  );
  router.post(
    "/operations/tickets/:ticketId/internal-notes",
    requirePermission(Permission.OperationsWrite),
    addInternalNoteController,
  );

  router.get(
    "/operations/visitors",
    requirePermission(Permission.OperationsRead),
    listVisitorsController,
  );
  router.post(
    "/operations/visitors",
    requirePermission(Permission.OperationsWrite),
    createVisitorController,
  );
  router.post(
    "/operations/visitors/:visitorId/status",
    requirePermission(Permission.ReceptionWrite),
    updateVisitorController,
  );
  router.post(
    "/operations/visitors/:visitorId/check-in",
    requirePermission(Permission.ReceptionWrite),
    checkVisitorController("in"),
  );
  router.post(
    "/operations/visitors/:visitorId/check-out",
    requirePermission(Permission.ReceptionWrite),
    checkVisitorController("out"),
  );

  router.get(
    "/operations/meeting-rooms",
    requirePermission(Permission.OperationsRead),
    listMeetingRoomsController,
  );
  router.post(
    "/operations/meeting-rooms",
    requirePermission(Permission.OperationsWrite),
    createMeetingRoomController,
  );
  router.get(
    "/operations/meeting-bookings",
    requirePermission(Permission.OperationsRead),
    listMeetingBookingsController,
  );
  router.post(
    "/operations/meeting-bookings",
    requirePermission(Permission.OperationsWrite),
    createMeetingBookingController,
  );
  router.post(
    "/operations/meeting-bookings/:bookingId/status",
    requirePermission(Permission.OperationsWrite),
    updateMeetingBookingController,
  );

  router.get(
    "/operations/announcements",
    requirePermission(Permission.OperationsRead),
    listAnnouncementsController,
  );
  router.post(
    "/operations/announcements",
    requirePermission(Permission.OperationsWrite),
    createAnnouncementController,
  );

  return router;
}
