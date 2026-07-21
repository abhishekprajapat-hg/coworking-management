import crypto from "node:crypto";
import type { RequestHandler } from "express";

export const requestContext: RequestHandler = (request, response, next) => {
  const requestId = request.header("x-request-id") ?? crypto.randomUUID();
  request.id = requestId;
  response.setHeader("x-request-id", requestId);
  next();
};
