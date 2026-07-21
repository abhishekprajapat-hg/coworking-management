import { Permission } from "@the-office-on-rent/shared";
import { Router, type Router as ExpressRouter } from "express";
import type { ApiEnv } from "../../config/env.js";
import { authenticate } from "../../http/middleware/authenticate.js";
import { requirePermission } from "../../http/middleware/authorize.js";
import { operatorScope } from "../../http/middleware/scope.js";
import {
  allocatePaymentController,
  creditNoteController,
  createInvoiceController,
  depositBalanceController,
  depositTransactionController,
  invoicePdfController,
  issueInvoiceController,
  listInvoicesController,
  receiptPdfController,
  recordPaymentController,
  recurringRunController,
  scheduleController,
  statementController,
  taxConfigurationController,
} from "./billing.controller.js";

export function createBillingRouter(env: ApiEnv): ExpressRouter {
  const router = Router();
  router.use(authenticate(env), operatorScope);

  router.get(
    "/billing/invoices",
    requirePermission(Permission.BillingRead),
    listInvoicesController,
  );
  router.post(
    "/billing/invoices",
    requirePermission(Permission.BillingWrite),
    createInvoiceController,
  );
  router.post(
    "/billing/invoices/:invoiceId/issue",
    requirePermission(Permission.BillingWrite),
    issueInvoiceController,
  );
  router.get(
    "/billing/invoices/:invoiceId/pdf",
    requirePermission(Permission.BillingRead),
    invoicePdfController,
  );
  router.post(
    "/billing/payments",
    requirePermission(Permission.BillingWrite),
    recordPaymentController,
  );
  router.post(
    "/billing/payment-allocations",
    requirePermission(Permission.BillingWrite),
    allocatePaymentController,
  );
  router.get(
    "/billing/payments/:paymentId/receipt",
    requirePermission(Permission.BillingRead),
    receiptPdfController,
  );
  router.post(
    "/billing/credit-notes",
    requirePermission(Permission.BillingWrite),
    creditNoteController,
  );
  router.post(
    "/billing/security-deposits",
    requirePermission(Permission.BillingWrite),
    depositTransactionController,
  );
  router.get(
    "/billing/security-deposits/:agreementId/balance",
    requirePermission(Permission.BillingRead),
    depositBalanceController,
  );
  router.post("/billing/schedules", requirePermission(Permission.BillingWrite), scheduleController);
  router.post(
    "/billing/recurring/run",
    requirePermission(Permission.BillingWrite),
    recurringRunController,
  );
  router.post(
    "/billing/tax-configuration",
    requirePermission(Permission.BillingWrite),
    taxConfigurationController,
  );
  router.get("/billing/statements", requirePermission(Permission.BillingRead), statementController);

  return router;
}
