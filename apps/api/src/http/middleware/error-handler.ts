import { fail, AppError, ErrorCode } from "@the-office-on-rent/shared";
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export const errorHandler: ErrorRequestHandler = (error, request, response, _next) => {
  if (error instanceof ZodError) {
    response.status(400).json(
      fail(ErrorCode.Validation, "Request validation failed", {
        issues: error.issues,
      }),
    );
    return;
  }

  if (error instanceof AppError) {
    response.status(error.statusCode).json(fail(error.code, error.message, error.details));
    return;
  }

  request.log.error({ error }, "Unhandled request error");
  response.status(500).json(fail(ErrorCode.Internal, "Unexpected server error"));
};
