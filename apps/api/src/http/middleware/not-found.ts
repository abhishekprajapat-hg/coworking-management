import type { RequestHandler } from "express";
import { ApiError } from "../api-error.js";

export const notFoundHandler: RequestHandler = (request, _response, next) => {
  next(ApiError.notFound(`Route ${request.method} ${request.path} was not found`));
};
