import type { Request } from "express";
import { Types } from "mongoose";
import type { z } from "zod";
import {
  AgreementState,
  BillingMode,
  BillingScheduleFrequency,
  CreditNoteState,
  InvoiceItemType,
  InvoiceState,
  PaymentStatus,
  SecurityDepositTransactionType,
} from "@the-office-on-rent/shared";
import { ApiError } from "../../http/api-error.js";
import { AgreementModel, AgreementVersionModel } from "../agreements/agreement.models.js";
import {
  BillingEventModel,
  BillingScheduleModel,
  CreditNoteModel,
  InvoiceModel,
  PaymentAllocationModel,
  PaymentModel,
  SecurityDepositTransactionModel,
  TaxConfigurationModel,
  type InvoiceItemDocument,
  type TaxConfigurationDocument,
} from "./billing.models.js";
import type {
  billingScheduleSchema,
  creditNoteSchema,
  depositTransactionSchema,
  invoiceChargeSchema,
  invoiceCreateSchema,
  paymentAllocationSchema,
  paymentSchema,
  taxConfigurationSchema,
} from "./billing.validation.js";

type Scope = NonNullable<Request["scope"]>;
type TaxInput = z.infer<typeof taxConfigurationSchema>;
type InvoiceInput = z.infer<typeof invoiceCreateSchema>;
type ChargeInput = z.infer<typeof invoiceChargeSchema>;
type ScheduleInput = z.infer<typeof billingScheduleSchema>;
type PaymentInput = z.infer<typeof paymentSchema>;
type AllocationInput = z.infer<typeof paymentAllocationSchema>;
type CreditNoteInput = z.infer<typeof creditNoteSchema>;
type DepositInput = z.infer<typeof depositTransactionSchema>;

const MS_PER_DAY = 86_400_000;

function oid(id: string | Types.ObjectId) {
  return typeof id === "string" ? new Types.ObjectId(id) : id;
}

function actor(request: Request) {
  return request.auth?.userId ? oid(request.auth.userId) : undefined;
}

function serialize(document: unknown): unknown {
  if (document instanceof Date) return document.toISOString();
  if (document instanceof Types.ObjectId) return document.toString();
  if (Array.isArray(document)) return document.map(serialize);
  if (document && typeof document === "object") {
    return Object.fromEntries(
      Object.entries(document).map(([key, value]) => [
        key === "_id" ? "id" : key,
        serialize(value),
      ]),
    );
  }
  return document;
}

function assertOperator(scope: Scope) {
  if (!scope.operatorId) throw ApiError.forbidden("Operator scope is required");
}

function operatorOid(scope: Scope) {
  const operatorId = scope.operatorId;
  if (!operatorId) throw ApiError.forbidden("Operator scope is required");
  return oid(operatorId);
}

function assertTenantScope(scope: Scope, tenantCompanyId: Types.ObjectId) {
  if (scope.tenantId && scope.tenantId !== tenantCompanyId.toString()) {
    throw ApiError.forbidden("Tenant company is outside the authenticated user scope");
  }
}

function assertLocationScope(scope: Scope, locationId: Types.ObjectId) {
  if (scope.locationIds.length > 0 && !scope.locationIds.includes(locationId.toString())) {
    throw ApiError.forbidden("Location is outside the authenticated user scope");
  }
}

function daysBetween(start: Date, end: Date) {
  return Math.max(
    0,
    Math.round(
      (Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) -
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())) /
        MS_PER_DAY,
    ),
  );
}

function addMonths(date: Date, months: number) {
  const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

function maxDate(left: Date, right: Date) {
  return left > right ? left : right;
}

function minDate(left: Date, right: Date) {
  return left < right ? left : right;
}

function roundPaise(value: number) {
  return Math.round(value);
}

function applyTax(
  amountPaise: number,
  config: TaxConfigurationDocument,
  placeOfSupplyStateCode: string,
) {
  if (amountPaise <= 0) return { cgstPaise: 0, sgstPaise: 0, igstPaise: 0 };
  if (config.supplyStateCode === placeOfSupplyStateCode) {
    return {
      cgstPaise: roundPaise((amountPaise * config.cgstRateBps) / 10_000),
      sgstPaise: roundPaise((amountPaise * config.sgstRateBps) / 10_000),
      igstPaise: 0,
    };
  }
  return {
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: roundPaise((amountPaise * config.igstRateBps) / 10_000),
  };
}

async function audit(
  scope: Scope,
  request: Request,
  action: string,
  message: string,
  metadata: Record<string, unknown>,
) {
  assertOperator(scope);
  await BillingEventModel.create({
    operatorId: operatorOid(scope),
    actorUserId: actor(request),
    action,
    message,
    metadata,
    ...(metadata["tenantCompanyId"]
      ? { tenantCompanyId: oid(String(metadata["tenantCompanyId"])) }
      : {}),
    ...(metadata["invoiceId"] ? { invoiceId: oid(String(metadata["invoiceId"])) } : {}),
    ...(metadata["paymentId"] ? { paymentId: oid(String(metadata["paymentId"])) } : {}),
    ...(metadata["agreementId"] ? { agreementId: oid(String(metadata["agreementId"])) } : {}),
  });
}

async function getTaxConfig(scope: Scope) {
  const config = await TaxConfigurationModel.findOne({ operatorId: operatorOid(scope) });
  if (config) return config;
  return TaxConfigurationModel.create({ operatorId: operatorOid(scope), supplyStateCode: "RJ" });
}

async function nextNumber(
  scope: Scope,
  field: "nextInvoiceSequence" | "nextCreditNoteSequence" | "nextPaymentSequence",
  prefixField: "invoicePrefix" | "creditNotePrefix" | "paymentPrefix",
) {
  assertOperator(scope);
  await getTaxConfig(scope);
  const config = await TaxConfigurationModel.findOneAndUpdate(
    { operatorId: operatorOid(scope) },
    { $inc: { [field]: 1 } },
    { new: false },
  ).lean();
  if (!config) throw new Error("Tax configuration missing");
  const sequence = config[field];
  return `${config[prefixField]}-${String(sequence).padStart(5, "0")}`;
}

async function getAgreementForBilling(scope: Scope, agreementId: string) {
  assertOperator(scope);
  const agreement = await AgreementModel.findOne({
    _id: oid(agreementId),
    operatorId: operatorOid(scope),
  }).lean();
  if (!agreement) throw ApiError.notFound("Agreement not found");
  assertTenantScope(scope, agreement.tenantCompanyId);
  assertLocationScope(scope, agreement.locationId);
  const billableStates: AgreementState[] = [AgreementState.Active, AgreementState.Expiring];
  if (!billableStates.includes(agreement.state)) {
    throw ApiError.badRequest("Only active agreements can be billed");
  }
  const version = await AgreementVersionModel.findById(agreement.currentVersionId).lean();
  if (!version) throw ApiError.notFound("Agreement billing snapshot not found");
  return { agreement, version };
}

function buildItems(
  agreementStart: Date,
  agreementEnd: Date,
  periodStart: Date,
  periodEnd: Date,
  rentPaise: number,
  charges: ChargeInput[],
  discountPaise: number,
  config: TaxConfigurationDocument,
  placeOfSupplyStateCode: string,
) {
  if (periodEnd <= periodStart) throw ApiError.badRequest("Billing period end must be after start");
  const billableStart = maxDate(agreementStart, periodStart);
  const billableEnd = minDate(agreementEnd, periodEnd);
  if (billableEnd <= billableStart)
    throw ApiError.badRequest("Billing period is outside agreement dates");
  const periodDays = daysBetween(periodStart, periodEnd);
  const billableDays = daysBetween(billableStart, billableEnd);
  const rentAmount = roundPaise((rentPaise * billableDays) / periodDays);
  const rawItems = [
    {
      type: InvoiceItemType.Rent,
      description: "Workspace rent",
      quantity: 1,
      unitAmountPaise: rentAmount,
      discountPaise,
      taxable: true,
    },
    ...charges,
  ];

  const items: InvoiceItemDocument[] = rawItems.map((item) => {
    const gross = item.quantity * item.unitAmountPaise;
    const taxableAmountPaise = Math.max(0, gross - item.discountPaise);
    const tax = applyTax(taxableAmountPaise, config, placeOfSupplyStateCode);
    return {
      type: item.type,
      description: item.description,
      quantity: item.quantity,
      unitAmountPaise: item.unitAmountPaise,
      discountPaise: item.discountPaise,
      taxableAmountPaise,
      ...tax,
      totalPaise: taxableAmountPaise + tax.cgstPaise + tax.sgstPaise + tax.igstPaise,
    };
  });
  return items;
}

function invoiceTotals(items: InvoiceItemDocument[]) {
  const subtotalPaise = items.reduce((sum, item) => sum + item.quantity * item.unitAmountPaise, 0);
  const discountPaise = items.reduce((sum, item) => sum + item.discountPaise, 0);
  const taxableAmountPaise = items.reduce((sum, item) => sum + item.taxableAmountPaise, 0);
  const cgstPaise = items.reduce((sum, item) => sum + item.cgstPaise, 0);
  const sgstPaise = items.reduce((sum, item) => sum + item.sgstPaise, 0);
  const igstPaise = items.reduce((sum, item) => sum + item.igstPaise, 0);
  const totalPaise = taxableAmountPaise + cgstPaise + sgstPaise + igstPaise;
  return {
    subtotalPaise,
    discountPaise,
    taxableAmountPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalPaise,
  };
}

async function refreshInvoiceState(invoiceId: Types.ObjectId) {
  const invoice = await InvoiceModel.findById(invoiceId);
  if (!invoice || invoice.state === InvoiceState.Void) return invoice;
  invoice.amountDuePaise = Math.max(
    0,
    invoice.totalPaise - invoice.paidPaise - invoice.creditAppliedPaise,
  );
  if (invoice.amountDuePaise === 0) {
    invoice.state = InvoiceState.Paid;
  } else if (invoice.paidPaise > 0 || invoice.creditAppliedPaise > 0) {
    invoice.state = InvoiceState.PartiallyPaid;
  } else if (invoice.issueDate && invoice.dueDate < new Date()) {
    invoice.state = InvoiceState.Overdue;
  } else if (invoice.issueDate) {
    invoice.state = InvoiceState.Issued;
  }
  await invoice.save();
  return invoice;
}

export async function upsertTaxConfiguration(scope: Scope, input: TaxInput, request: Request) {
  assertOperator(scope);
  const config = await TaxConfigurationModel.findOneAndUpdate(
    { operatorId: operatorOid(scope) },
    {
      $set: {
        ...input,
        gstin: input.gstin?.toUpperCase(),
      },
      $setOnInsert: {
        nextInvoiceSequence: 1,
        nextCreditNoteSequence: 1,
        nextPaymentSequence: 1,
      },
    },
    { new: true, upsert: true },
  ).lean();
  await audit(scope, request, "billing.tax_configured", "Tax configuration updated", {});
  return serialize(config);
}

export async function listInvoices(scope: Scope) {
  assertOperator(scope);
  const query = {
    operatorId: operatorOid(scope),
    ...(scope.tenantId ? { tenantCompanyId: oid(scope.tenantId) } : {}),
  };
  return serialize(await InvoiceModel.find(query).sort({ createdAt: -1 }).lean());
}

export async function createInvoice(scope: Scope, input: InvoiceInput, request: Request) {
  const { agreement, version } = await getAgreementForBilling(scope, input.agreementId);
  const config = await getTaxConfig(scope);
  const issueDate = input.issueDate ?? new Date();
  const dueDate = new Date(issueDate.getTime() + config.dueDays * MS_PER_DAY);
  const duplicate = await InvoiceModel.findOne({
    operatorId: agreement.operatorId,
    agreementId: agreement._id,
    billingPeriodStart: input.billingPeriodStart,
    billingPeriodEnd: input.billingPeriodEnd,
  }).lean();
  if (duplicate) {
    throw ApiError.conflict("Invoice already exists for this agreement and billing period");
  }
  const items = buildItems(
    agreement.startDate,
    agreement.endDate,
    input.billingPeriodStart,
    input.billingPeriodEnd,
    version.commercialSnapshot.agreedRentPaise,
    input.charges,
    input.discountPaise,
    config,
    input.placeOfSupplyStateCode,
  );
  const totals = invoiceTotals(items);
  try {
    const invoice = await InvoiceModel.create({
      operatorId: agreement.operatorId,
      tenantCompanyId: agreement.tenantCompanyId,
      agreementId: agreement._id,
      state: InvoiceState.Draft,
      currency: "INR",
      billingPeriodStart: input.billingPeriodStart,
      billingPeriodEnd: input.billingPeriodEnd,
      dueDate,
      supplyStateCode: config.supplyStateCode,
      placeOfSupplyStateCode: input.placeOfSupplyStateCode,
      items,
      ...totals,
      paidPaise: 0,
      creditAppliedPaise: 0,
      amountDuePaise: totals.totalPaise,
      createdByUserId: actor(request),
    });
    await audit(scope, request, "billing.invoice_created", "Draft invoice created", {
      invoiceId: invoice._id.toString(),
      tenantCompanyId: agreement.tenantCompanyId.toString(),
      agreementId: agreement._id.toString(),
    });
    return serialize(invoice.toObject());
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      throw ApiError.conflict("Invoice already exists for this agreement and billing period");
    }
    throw error;
  }
}

export async function issueInvoice(scope: Scope, invoiceId: string, request: Request) {
  const invoice = await InvoiceModel.findOne({
    _id: oid(invoiceId),
    operatorId: operatorOid(scope),
  });
  if (!invoice) throw ApiError.notFound("Invoice not found");
  assertTenantScope(scope, invoice.tenantCompanyId);
  if (invoice.state !== InvoiceState.Draft)
    throw ApiError.badRequest("Only draft invoices can be issued");
  invoice.invoiceNumber = await nextNumber(scope, "nextInvoiceSequence", "invoicePrefix");
  invoice.issueDate = new Date();
  invoice.state = InvoiceState.Issued;
  invoice.updatedByUserId = actor(request);
  await invoice.save();
  await audit(scope, request, "billing.invoice_issued", "Invoice issued", {
    invoiceId: invoice._id.toString(),
    tenantCompanyId: invoice.tenantCompanyId.toString(),
    agreementId: invoice.agreementId.toString(),
    invoiceNumber: invoice.invoiceNumber,
  });
  return serialize(invoice.toObject());
}

export async function createBillingSchedule(scope: Scope, input: ScheduleInput, request: Request) {
  const { agreement } = await getAgreementForBilling(scope, input.agreementId);
  if (input.frequency === BillingScheduleFrequency.Custom && !input.customIntervalMonths) {
    throw ApiError.badRequest("Custom billing requires customIntervalMonths");
  }
  const schedule = await BillingScheduleModel.findOneAndUpdate(
    { operatorId: agreement.operatorId, agreementId: agreement._id },
    {
      $set: {
        tenantCompanyId: agreement.tenantCompanyId,
        frequency: input.frequency,
        customIntervalMonths: input.customIntervalMonths,
        mode: input.mode,
        nextRunAt: input.nextRunAt,
        active: true,
        createdByUserId: actor(request),
      },
    },
    { new: true, upsert: true },
  ).lean();
  await audit(scope, request, "billing.schedule_saved", "Billing schedule saved", {
    tenantCompanyId: agreement.tenantCompanyId.toString(),
    agreementId: agreement._id.toString(),
  });
  return serialize(schedule);
}

function intervalMonths(frequency: BillingScheduleFrequency, customIntervalMonths?: number) {
  if (frequency === BillingScheduleFrequency.Monthly) return 1;
  if (frequency === BillingScheduleFrequency.Quarterly) return 3;
  return customIntervalMonths ?? 1;
}

export async function runRecurringBilling(scope: Scope, runAt: Date, request: Request) {
  assertOperator(scope);
  const schedules = await BillingScheduleModel.find({
    operatorId: operatorOid(scope),
    active: true,
    nextRunAt: { $lte: runAt },
  });
  const generated = [];
  for (const schedule of schedules) {
    const months = intervalMonths(schedule.frequency, schedule.customIntervalMonths);
    const periodStart =
      schedule.mode === BillingMode.Advance
        ? schedule.nextRunAt
        : addMonths(schedule.nextRunAt, -months);
    const periodEnd = addMonths(periodStart, months);
    const existing = await InvoiceModel.findOne({
      operatorId: schedule.operatorId,
      agreementId: schedule.agreementId,
      billingPeriodStart: periodStart,
      billingPeriodEnd: periodEnd,
    }).lean();
    if (!existing) {
      generated.push(
        await createInvoice(
          scope,
          {
            agreementId: schedule.agreementId.toString(),
            billingPeriodStart: periodStart,
            billingPeriodEnd: periodEnd,
            issueDate: runAt,
            placeOfSupplyStateCode: (await getTaxConfig(scope)).supplyStateCode,
            discountPaise: 0,
            charges: [],
          },
          request,
        ),
      );
    }
    schedule.nextRunAt = addMonths(schedule.nextRunAt, months);
    await schedule.save();
  }
  await audit(scope, request, "billing.recurring_run", "Recurring billing run completed", {
    generatedCount: generated.length,
  });
  return { generated };
}

export async function recordPayment(scope: Scope, input: PaymentInput, request: Request) {
  assertOperator(scope);
  if (scope.tenantId && scope.tenantId !== input.tenantCompanyId) {
    throw ApiError.forbidden("Tenant company is outside the authenticated user scope");
  }
  const payment = await PaymentModel.create({
    operatorId: operatorOid(scope),
    tenantCompanyId: oid(input.tenantCompanyId),
    paymentNumber: await nextNumber(scope, "nextPaymentSequence", "paymentPrefix"),
    method: input.method,
    status: PaymentStatus.Recorded,
    amountPaise: input.amountPaise,
    allocatedPaise: 0,
    refundedPaise: 0,
    receivedAt: input.receivedAt ?? new Date(),
    reference: input.reference,
    notes: input.notes,
    provider: input.provider,
    providerPaymentId: input.providerPaymentId,
    createdByUserId: actor(request),
  });
  await audit(scope, request, "billing.payment_recorded", "Payment recorded", {
    paymentId: payment._id.toString(),
    tenantCompanyId: payment.tenantCompanyId.toString(),
    amountPaise: payment.amountPaise,
  });
  return serialize(payment.toObject());
}

export async function allocatePayment(scope: Scope, input: AllocationInput, request: Request) {
  const payment = await PaymentModel.findOne({
    _id: oid(input.paymentId),
    operatorId: operatorOid(scope),
  });
  const invoice = await InvoiceModel.findOne({
    _id: oid(input.invoiceId),
    operatorId: operatorOid(scope),
  });
  if (!payment || !invoice) throw ApiError.notFound("Payment or invoice not found");
  assertTenantScope(scope, invoice.tenantCompanyId);
  if (!payment.tenantCompanyId.equals(invoice.tenantCompanyId)) {
    throw ApiError.badRequest("Payment and invoice belong to different tenants");
  }
  const availablePayment = payment.amountPaise - payment.allocatedPaise - payment.refundedPaise;
  if (input.amountPaise > availablePayment)
    throw ApiError.badRequest("Payment allocation exceeds available amount");
  if (input.amountPaise > invoice.amountDuePaise)
    throw ApiError.badRequest("Payment allocation exceeds invoice due amount");
  await PaymentAllocationModel.create({
    operatorId: payment.operatorId,
    tenantCompanyId: payment.tenantCompanyId,
    paymentId: payment._id,
    invoiceId: invoice._id,
    amountPaise: input.amountPaise,
    createdByUserId: actor(request),
  });
  payment.allocatedPaise += input.amountPaise;
  payment.status =
    payment.allocatedPaise + payment.refundedPaise === payment.amountPaise
      ? PaymentStatus.Allocated
      : PaymentStatus.PartiallyAllocated;
  invoice.paidPaise += input.amountPaise;
  await payment.save();
  await invoice.save();
  const refreshed = await refreshInvoiceState(invoice._id);
  await audit(scope, request, "billing.payment_allocated", "Payment allocated to invoice", {
    paymentId: payment._id.toString(),
    invoiceId: invoice._id.toString(),
    tenantCompanyId: invoice.tenantCompanyId.toString(),
    amountPaise: input.amountPaise,
  });
  return serialize(refreshed?.toObject());
}

export async function createCreditNote(scope: Scope, input: CreditNoteInput, request: Request) {
  const invoice = await InvoiceModel.findOne({
    _id: oid(input.invoiceId),
    operatorId: operatorOid(scope),
  });
  if (!invoice) throw ApiError.notFound("Invoice not found");
  assertTenantScope(scope, invoice.tenantCompanyId);
  if (invoice.state === InvoiceState.Draft || invoice.state === InvoiceState.Void) {
    throw ApiError.badRequest("Credit notes can only adjust issued invoices");
  }
  if (input.amountPaise > invoice.amountDuePaise) {
    throw ApiError.badRequest("Credit note exceeds invoice due amount");
  }
  const credit = await CreditNoteModel.create({
    operatorId: invoice.operatorId,
    tenantCompanyId: invoice.tenantCompanyId,
    invoiceId: invoice._id,
    creditNoteNumber: await nextNumber(scope, "nextCreditNoteSequence", "creditNotePrefix"),
    state: CreditNoteState.Issued,
    reason: input.reason,
    amountPaise: input.amountPaise,
    appliedPaise: input.applyImmediately ? input.amountPaise : 0,
    createdByUserId: actor(request),
  });
  if (input.applyImmediately) {
    await PaymentAllocationModel.create({
      operatorId: invoice.operatorId,
      tenantCompanyId: invoice.tenantCompanyId,
      creditNoteId: credit._id,
      invoiceId: invoice._id,
      amountPaise: input.amountPaise,
      createdByUserId: actor(request),
    });
    invoice.creditAppliedPaise += input.amountPaise;
    await invoice.save();
    await refreshInvoiceState(invoice._id);
  }
  await audit(scope, request, "billing.credit_note_issued", "Credit note issued", {
    invoiceId: invoice._id.toString(),
    tenantCompanyId: invoice.tenantCompanyId.toString(),
    amountPaise: input.amountPaise,
  });
  return serialize(credit.toObject());
}

export async function recordDepositTransaction(
  scope: Scope,
  input: DepositInput,
  request: Request,
) {
  const { agreement } = await getAgreementForBilling(scope, input.agreementId);
  const currentBalance = await getDepositBalancePaise(scope, input.agreementId);
  const negativeTypes: SecurityDepositTransactionType[] = [
    SecurityDepositTransactionType.Deducted,
    SecurityDepositTransactionType.RefundInitiated,
    SecurityDepositTransactionType.Refunded,
  ];
  if (negativeTypes.includes(input.type) && input.amountPaise > currentBalance) {
    throw ApiError.badRequest("Security deposit transaction exceeds available balance");
  }
  const entry = await SecurityDepositTransactionModel.create({
    operatorId: agreement.operatorId,
    tenantCompanyId: agreement.tenantCompanyId,
    agreementId: agreement._id,
    type: input.type,
    amountPaise: input.amountPaise,
    transactionDate: input.transactionDate ?? new Date(),
    reference: input.reference,
    notes: input.notes,
    createdByUserId: actor(request),
  });
  await audit(
    scope,
    request,
    "billing.deposit_transaction_recorded",
    "Security deposit ledger entry recorded",
    {
      tenantCompanyId: agreement.tenantCompanyId.toString(),
      agreementId: agreement._id.toString(),
      type: input.type,
      amountPaise: input.amountPaise,
    },
  );
  return serialize(entry.toObject());
}

async function getDepositBalancePaise(scope: Scope, agreementId: string) {
  assertOperator(scope);
  const entries = await SecurityDepositTransactionModel.find({
    operatorId: operatorOid(scope),
    agreementId: oid(agreementId),
  }).lean();
  return entries.reduce((sum, entry) => {
    if (entry.type === SecurityDepositTransactionType.Received) {
      return sum + entry.amountPaise;
    }
    if (
      entry.type === SecurityDepositTransactionType.Deducted ||
      entry.type === SecurityDepositTransactionType.Refunded
    ) {
      return sum - entry.amountPaise;
    }
    return sum;
  }, 0);
}

export async function getDepositBalance(scope: Scope, agreementId: string) {
  const balancePaise = await getDepositBalancePaise(scope, agreementId);
  return { agreementId, balancePaise, currency: "INR" };
}

export async function accountStatement(scope: Scope, tenantCompanyId: string) {
  assertOperator(scope);
  if (scope.tenantId && scope.tenantId !== tenantCompanyId) {
    throw ApiError.forbidden("Tenant company is outside the authenticated user scope");
  }
  const [invoices, payments, credits, deposits] = await Promise.all([
    InvoiceModel.find({
      operatorId: operatorOid(scope),
      tenantCompanyId: oid(tenantCompanyId),
    }).lean(),
    PaymentModel.find({
      operatorId: operatorOid(scope),
      tenantCompanyId: oid(tenantCompanyId),
    }).lean(),
    CreditNoteModel.find({
      operatorId: operatorOid(scope),
      tenantCompanyId: oid(tenantCompanyId),
    }).lean(),
    SecurityDepositTransactionModel.find({
      operatorId: operatorOid(scope),
      tenantCompanyId: oid(tenantCompanyId),
    }).lean(),
  ]);
  return {
    tenantCompanyId,
    currency: "INR",
    invoiceTotalPaise: invoices.reduce((sum, invoice) => sum + invoice.totalPaise, 0),
    paidPaise: payments.reduce((sum, payment) => sum + payment.allocatedPaise, 0),
    creditAppliedPaise: credits.reduce((sum, credit) => sum + credit.appliedPaise, 0),
    outstandingPaise: invoices.reduce((sum, invoice) => sum + invoice.amountDuePaise, 0),
    depositBalancePaise: deposits.reduce((sum, entry) => {
      if (entry.type === SecurityDepositTransactionType.Received) {
        return sum + entry.amountPaise;
      }
      if (
        entry.type === SecurityDepositTransactionType.Deducted ||
        entry.type === SecurityDepositTransactionType.Refunded
      ) {
        return sum - entry.amountPaise;
      }
      return sum;
    }, 0),
    invoices: serialize(invoices),
    payments: serialize(payments),
    creditNotes: serialize(credits),
  };
}

export async function invoicePdf(scope: Scope, invoiceId: string) {
  const invoice = await InvoiceModel.findOne({
    _id: oid(invoiceId),
    operatorId: operatorOid(scope),
  }).lean();
  if (!invoice) throw ApiError.notFound("Invoice not found");
  assertTenantScope(scope, invoice.tenantCompanyId);
  return {
    fileName: `${invoice.invoiceNumber ?? "draft-invoice"}.pdf`,
    mimeType: "application/pdf",
    contentBase64: Buffer.from(
      `Invoice ${invoice.invoiceNumber ?? invoice._id.toString()}\nTotal paise: ${invoice.totalPaise}`,
    ).toString("base64"),
  };
}

export async function receiptPdf(scope: Scope, paymentId: string) {
  const payment = await PaymentModel.findOne({
    _id: oid(paymentId),
    operatorId: operatorOid(scope),
  }).lean();
  if (!payment) throw ApiError.notFound("Payment not found");
  assertTenantScope(scope, payment.tenantCompanyId);
  return {
    fileName: `${payment.paymentNumber}.pdf`,
    mimeType: "application/pdf",
    contentBase64: Buffer.from(
      `Receipt ${payment.paymentNumber}\nAmount paise: ${payment.amountPaise}`,
    ).toString("base64"),
  };
}
