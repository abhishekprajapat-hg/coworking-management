import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import { ApiError } from "../../http/api-error.js";
import {
  announcementSchema,
  meetingBookingSchema,
  meetingBookingStatusSchema,
  meetingRoomSchema,
  ticketAssignSchema,
  ticketCommentSchema,
  ticketCreateSchema,
  ticketInternalNoteSchema,
  ticketStatusSchema,
  visitorCheckSchema,
  visitorCreateSchema,
  visitorStatusSchema,
} from "./operations.validation.js";
import {
  addInternalNote,
  addTicketComment,
  assignTicket,
  checkVisitor,
  createAnnouncement,
  createMeetingBooking,
  createMeetingRoom,
  createTicket,
  createVisitor,
  listAnnouncements,
  listMeetingBookings,
  listMeetingRooms,
  listTickets,
  listVisitors,
  updateMeetingBooking,
  updateTicketStatus,
  updateVisitor,
} from "./operations.service.js";

function scope(request: Parameters<RequestHandler>[0]) {
  if (!request.scope) throw ApiError.forbidden("Scoped request is required");
  return request.scope;
}

function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export const listTicketsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listTickets(scope(request), request)));
  } catch (error) {
    next(error);
  }
};

export const createTicketController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await createTicket(scope(request), ticketCreateSchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const updateTicketStatusController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await updateTicketStatus(
          scope(request),
          param(request.params["ticketId"]),
          ticketStatusSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const assignTicketController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await assignTicket(
          scope(request),
          param(request.params["ticketId"]),
          ticketAssignSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const addTicketCommentController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await addTicketComment(
          scope(request),
          param(request.params["ticketId"]),
          ticketCommentSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const addInternalNoteController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await addInternalNote(
          scope(request),
          param(request.params["ticketId"]),
          ticketInternalNoteSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const listVisitorsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listVisitors(scope(request), request)));
  } catch (error) {
    next(error);
  }
};

export const createVisitorController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await createVisitor(scope(request), visitorCreateSchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const updateVisitorController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await updateVisitor(
          scope(request),
          param(request.params["visitorId"]),
          visitorStatusSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export function checkVisitorController(action: "in" | "out"): RequestHandler {
  return async (request, response, next) => {
    try {
      response.json(
        ok(
          await checkVisitor(
            scope(request),
            param(request.params["visitorId"]),
            action,
            visitorCheckSchema.parse(request.body),
            request,
          ),
        ),
      );
    } catch (error) {
      next(error);
    }
  };
}

export const listMeetingRoomsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listMeetingRooms(scope(request), request)));
  } catch (error) {
    next(error);
  }
};

export const createMeetingRoomController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await createMeetingRoom(scope(request), meetingRoomSchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const listMeetingBookingsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listMeetingBookings(scope(request), request)));
  } catch (error) {
    next(error);
  }
};

export const createMeetingBookingController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await createMeetingBooking(
            scope(request),
            meetingBookingSchema.parse(request.body),
            request,
          ),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const updateMeetingBookingController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await updateMeetingBooking(
          scope(request),
          param(request.params["bookingId"]),
          meetingBookingStatusSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const createAnnouncementController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await createAnnouncement(scope(request), announcementSchema.parse(request.body), request),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const listAnnouncementsController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listAnnouncements(scope(request), request)));
  } catch (error) {
    next(error);
  }
};
