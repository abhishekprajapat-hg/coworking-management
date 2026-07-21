import { ok } from "@the-office-on-rent/shared";
import type { RequestHandler } from "express";
import { ApiError } from "../../http/api-error.js";
import {
  billingScheduleSchema,
  creditNoteSchema,
  depositTransactionSchema,
  invoiceCreateSchema,
  invoiceIssueSchema,
  paymentAllocationSchema,
  paymentSchema,
  recurringRunSchema,
  statementQuerySchema,
  taxConfigurationSchema,
} from "./billing.validation.js";
import {
  accountStatement,
  allocatePayment,
  createBillingSchedule,
  createCreditNote,
  createInvoice,
  getDepositBalance,
  invoicePdf,
  issueInvoice,
  listInvoices,
  receiptPdf,
  recordDepositTransaction,
  recordPayment,
  runRecurringBilling,
  upsertTaxConfiguration,
} from "./billing.service.js";

function scope(request: Parameters<RequestHandler>[0]) {
  if (!request.scope) throw ApiError.forbidden("Scoped request is required");
  return request.scope;
}

function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export const taxConfigurationController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await upsertTaxConfiguration(
          scope(request),
          taxConfigurationSchema.parse(request.body),
          request,
        ),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const listInvoicesController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await listInvoices(scope(request))));
  } catch (error) {
    next(error);
  }
};

export const createInvoiceController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await createInvoice(scope(request), invoiceCreateSchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const issueInvoiceController: RequestHandler = async (request, response, next) => {
  try {
    invoiceIssueSchema.parse(request.body);
    response.json(
      ok(await issueInvoice(scope(request), param(request.params["invoiceId"]), request)),
    );
  } catch (error) {
    next(error);
  }
};

export const scheduleController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await createBillingSchedule(
            scope(request),
            billingScheduleSchema.parse(request.body),
            request,
          ),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const recurringRunController: RequestHandler = async (request, response, next) => {
  try {
    const input = recurringRunSchema.parse(request.body);
    response.json(
      ok(await runRecurringBilling(scope(request), input.runAt ?? new Date(), request)),
    );
  } catch (error) {
    next(error);
  }
};

export const recordPaymentController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(ok(await recordPayment(scope(request), paymentSchema.parse(request.body), request)));
  } catch (error) {
    next(error);
  }
};

export const allocatePaymentController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(
        await allocatePayment(scope(request), paymentAllocationSchema.parse(request.body), request),
      ),
    );
  } catch (error) {
    next(error);
  }
};

export const creditNoteController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(await createCreditNote(scope(request), creditNoteSchema.parse(request.body), request)),
      );
  } catch (error) {
    next(error);
  }
};

export const depositTransactionController: RequestHandler = async (request, response, next) => {
  try {
    response
      .status(201)
      .json(
        ok(
          await recordDepositTransaction(
            scope(request),
            depositTransactionSchema.parse(request.body),
            request,
          ),
        ),
      );
  } catch (error) {
    next(error);
  }
};

export const depositBalanceController: RequestHandler = async (request, response, next) => {
  try {
    response.json(
      ok(await getDepositBalance(scope(request), param(request.params["agreementId"]))),
    );
  } catch (error) {
    next(error);
  }
};

export const statementController: RequestHandler = async (request, response, next) => {
  try {
    const query = statementQuerySchema.parse(request.query);
    response.json(ok(await accountStatement(scope(request), query.tenantCompanyId)));
  } catch (error) {
    next(error);
  }
};

export const invoicePdfController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await invoicePdf(scope(request), param(request.params["invoiceId"]))));
  } catch (error) {
    next(error);
  }
};

export const receiptPdfController: RequestHandler = async (request, response, next) => {
  try {
    response.json(ok(await receiptPdf(scope(request), param(request.params["paymentId"]))));
  } catch (error) {
    next(error);
  }
};
