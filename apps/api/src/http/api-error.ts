import { AppError, ErrorCode } from "@the-office-on-rent/shared";

export class ApiError extends AppError {
  static badRequest(message = "Bad request", details?: Record<string, unknown>) {
    return new ApiError(400, ErrorCode.BadRequest, message, details);
  }

  static unauthorized(message = "Authentication is required") {
    return new ApiError(401, ErrorCode.Unauthorized, message);
  }

  static forbidden(message = "Permission denied") {
    return new ApiError(403, ErrorCode.Forbidden, message);
  }

  static conflict(message = "Conflict") {
    return new ApiError(409, ErrorCode.Conflict, message);
  }

  static tooManyRequests(message = "Too many requests") {
    return new ApiError(429, ErrorCode.TooManyRequests, message);
  }

  static notFound(message = "Resource not found") {
    return new ApiError(404, ErrorCode.NotFound, message);
  }

  static serviceUnavailable(message = "Service unavailable") {
    return new ApiError(503, ErrorCode.ServiceUnavailable, message);
  }
}
