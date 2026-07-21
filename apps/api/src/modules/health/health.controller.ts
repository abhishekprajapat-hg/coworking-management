import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import { getDatabaseState } from "../../config/database.js";
import { getHealth, getReadiness } from "./health.service.js";

export const healthController: RequestHandler = (_request, response) => {
  response.json(ok(getHealth()));
};

export const readinessController: RequestHandler = (_request, response) => {
  const readiness = getReadiness(getDatabaseState());
  response.status(readiness.status === "ready" ? 200 : 503).json(ok(readiness));
};
