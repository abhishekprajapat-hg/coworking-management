import { StatePanel } from "@the-office-on-rent/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, FileText, ReceiptText, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth/auth-context.js";
import { apiGet, apiPost } from "../services/api-client.js";

type Agreement = {
  id: string;
  state: string;
  tenantCompanyId: string;
  startDate: string;
  versions?: Array<{
    commercialSnapshot: { agreedRentPaise: number };
    resourceSnapshot: { cabinNumber: string; seatLabels: string[] };
  }>;
};

type Invoice = {
  id: string;
  invoiceNumber?: string;
  state: string;
  tenantCompanyId: string;
  agreementId: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  totalPaise: number;
  amountDuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
};

type Payment = {
  id: string;
  paymentNumber: string;
  amountPaise: number;
  allocatedPaise: number;
};

function rupees(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value / 100);
}

function Badge({ value }: { value: string }) {
  const palette: Record<string, string> = {
    DRAFT: "bg-slate-100 text-slate-700 ring-slate-200",
    ISSUED: "bg-sky-50 text-sky-700 ring-sky-200",
    PARTIALLY_PAID: "bg-amber-50 text-amber-700 ring-amber-200",
    PAID: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    OVERDUE: "bg-rose-50 text-rose-700 ring-rose-200",
    VOID: "bg-zinc-100 text-zinc-600 ring-zinc-200",
  };
  return (
    <span
      className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ring-1 ${palette[value] ?? palette.DRAFT}`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

export function BillingPage() {
  const auth = useAuth();
  const client = useQueryClient();
  const [agreementId, setAgreementId] = useState("");
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const [paymentId, setPaymentId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const agreementsQuery = useQuery({
    queryKey: ["billing-agreements"],
    queryFn: () => apiGet<Agreement[]>("/api/agreements", auth.accessToken ?? undefined),
  });
  const invoicesQuery = useQuery({
    queryKey: ["billing-invoices"],
    queryFn: () => apiGet<Invoice[]>("/api/billing/invoices", auth.accessToken ?? undefined),
  });

  const selectedInvoice = invoicesQuery.data?.find((invoice) => invoice.id === selectedInvoiceId);
  const selectedAgreement = agreementsQuery.data?.find((agreement) => agreement.id === agreementId);

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["billing-invoices"] }),
      client.invalidateQueries({ queryKey: ["billing-agreements"] }),
    ]);
  };

  const createInvoice = useMutation({
    mutationFn: () => {
      const start = selectedAgreement?.startDate
        ? new Date(selectedAgreement.startDate)
        : new Date(Date.UTC(2026, 8, 1));
      const end = new Date(start);
      end.setUTCMonth(end.getUTCMonth() + 1);
      return apiPost<Invoice>(
        "/api/billing/invoices",
        {
          agreementId,
          billingPeriodStart: start.toISOString(),
          billingPeriodEnd: end.toISOString(),
          placeOfSupplyStateCode: "RJ",
          discountPaise: 0,
          charges: [
            {
              type: "MAINTENANCE",
              description: "Monthly maintenance",
              quantity: 1,
              unitAmountPaise: 250000,
            },
          ],
        },
        auth.accessToken ?? undefined,
      );
    },
    onSuccess: (invoice) => {
      setSelectedInvoiceId(invoice.id);
      setError(null);
      void refresh();
    },
    onError: (failure) => setError(failure instanceof Error ? failure.message : "Invoice failed"),
  });

  const issueInvoice = useMutation({
    mutationFn: () =>
      apiPost<Invoice>(
        `/api/billing/invoices/${selectedInvoiceId}/issue`,
        {},
        auth.accessToken ?? undefined,
      ),
    onSuccess: refresh,
    onError: (failure) => setError(failure instanceof Error ? failure.message : "Issue failed"),
  });

  const recordPayment = useMutation({
    mutationFn: () =>
      apiPost<Payment>(
        "/api/billing/payments",
        {
          tenantCompanyId: selectedInvoice?.tenantCompanyId,
          method: "BANK_TRANSFER",
          amountPaise: selectedInvoice?.amountDuePaise ?? 0,
          reference: "Manual offline payment",
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: (payment) => {
      setPaymentId(payment.id);
      setError(null);
      void refresh();
    },
    onError: (failure) => setError(failure instanceof Error ? failure.message : "Payment failed"),
  });

  const allocatePayment = useMutation({
    mutationFn: () =>
      apiPost<Invoice>(
        "/api/billing/payment-allocations",
        {
          paymentId,
          invoiceId: selectedInvoiceId,
          amountPaise: selectedInvoice?.amountDuePaise ?? 0,
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: refresh,
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Allocation failed"),
  });

  const createCreditNote = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/billing/credit-notes",
        {
          invoiceId: selectedInvoiceId,
          amountPaise: Math.min(100000, selectedInvoice?.amountDuePaise ?? 0),
          reason: "Manual billing adjustment",
          applyImmediately: true,
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: refresh,
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Credit note failed"),
  });

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-950">Billing</h1>
          <p className="text-sm text-slate-600">Invoices, payments, credits and deposits in INR.</p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {error ? <StatePanel title="Billing action failed" description={error} /> : null}

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-950">
            <FileText className="h-4 w-4" /> Generate invoice
          </h2>
          <select
            value={agreementId}
            onChange={(event) => setAgreementId(event.target.value)}
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">Select active agreement</option>
            {(agreementsQuery.data ?? [])
              .filter((agreement) => agreement.state === "ACTIVE" || agreement.state === "EXPIRING")
              .map((agreement) => (
                <option key={agreement.id} value={agreement.id}>
                  {agreement.versions?.[0]?.resourceSnapshot.cabinNumber ?? agreement.id} -{" "}
                  {rupees(agreement.versions?.[0]?.commercialSnapshot.agreedRentPaise ?? 0)}
                </option>
              ))}
          </select>
          <button
            type="button"
            disabled={!agreementId || createInvoice.isPending}
            onClick={() => createInvoice.mutate()}
            className="w-full rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Create draft invoice
          </button>
          <div className="border-t border-slate-100 pt-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-950">
              <CreditCard className="h-4 w-4" /> Payment actions
            </h2>
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                disabled={!selectedInvoiceId}
                onClick={() => issueInvoice.mutate()}
                className="rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-50"
              >
                Issue invoice
              </button>
              <button
                type="button"
                disabled={!selectedInvoiceId}
                onClick={() => recordPayment.mutate()}
                className="rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-50"
              >
                Record offline payment
              </button>
              <button
                type="button"
                disabled={!selectedInvoiceId || !paymentId}
                onClick={() => allocatePayment.mutate()}
                className="rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-50"
              >
                Allocate payment
              </button>
              <button
                type="button"
                disabled={!selectedInvoiceId}
                onClick={() => createCreditNote.mutate()}
                className="rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-50"
              >
                Apply credit note
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white">
          {invoicesQuery.isLoading ? (
            <StatePanel title="Loading invoices" description="Fetching billing records." />
          ) : (invoicesQuery.data ?? []).length === 0 ? (
            <StatePanel
              title="No invoices yet"
              description="Create a draft invoice from an active agreement."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Invoice</th>
                    <th className="px-4 py-3">State</th>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3">GST</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(invoicesQuery.data ?? []).map((invoice) => (
                    <tr
                      key={invoice.id}
                      onClick={() => setSelectedInvoiceId(invoice.id)}
                      className={`cursor-pointer ${selectedInvoiceId === invoice.id ? "bg-slate-50" : ""}`}
                    >
                      <td className="px-4 py-3 font-medium text-slate-950">
                        <ReceiptText className="mr-2 inline h-4 w-4 text-slate-400" />
                        {invoice.invoiceNumber ?? invoice.id.slice(-6)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge value={invoice.state} />
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {new Date(invoice.billingPeriodStart).toLocaleDateString()} -{" "}
                        {new Date(invoice.billingPeriodEnd).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {rupees(invoice.cgstPaise + invoice.sgstPaise + invoice.igstPaise)}
                      </td>
                      <td className="px-4 py-3 font-semibold">{rupees(invoice.totalPaise)}</td>
                      <td className="px-4 py-3 font-semibold">{rupees(invoice.amountDuePaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
