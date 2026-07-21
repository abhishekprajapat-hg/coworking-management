import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import { ApiError } from "../../http/api-error.js";
import { auditQuerySchema, reportQuerySchema } from "./governance.validation.js";
import { listAuditEvents, runReport, toCsv } from "./governance.service.js";

function scope(request: Parameters<RequestHandler>[0]) {
  if (!request.scope) throw ApiError.forbidden("Scoped request is required");
  return request.scope;
}

export const reportController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await runReport(scope(request), reportQuerySchema.parse(request.query))));
  } catch (error) {
    next(error);
  }
};

export const reportCsvController: RequestHandler = async (request, response, next) => {
  try {
    const report = await runReport(scope(request), reportQuerySchema.parse(request.query));
    response.setHeader("content-type", "text/csv; charset=utf-8");
    response.setHeader("content-disposition", `attachment; filename="${report.report}.csv"`);
    response.send(toCsv(report.rows));
  } catch (error) {
    next(error);
  }
};

export const auditController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listAuditEvents(scope(request), auditQuerySchema.parse(request.query))));
  } catch (error) {
    next(error);
  }
};
