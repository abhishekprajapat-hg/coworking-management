import { StatePanel } from "@the-office-on-rent/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileSignature, RefreshCw, Upload, XCircle } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth/auth-context.js";
import { apiGet, apiPost } from "../services/api-client.js";

type Agreement = {
  id: string;
  state: string;
  signatureStatus: string;
  startDate: string;
  endDate: string;
  tenantCompanyId: string;
  versions?: Array<{
    commercialSnapshot: {
      agreedRentPaise: number;
      securityDepositPaise: number;
      billingFrequency: string;
      noticePeriodDays: number;
    };
    resourceSnapshot: { cabinNumber: string; seatLabels: string[] };
  }>;
  moveInChecklist?: Array<{ key: string; label: string; status: string }>;
  moveOutChecklist?: Array<{ key: string; label: string; status: string }>;
  events?: Array<{ id: string; action: string; message: string; createdAt: string }>;
};

type Quotation = {
  id: string;
  state: string;
  tenantCompanyId: string;
  versions?: Array<{ subtotalPaise: number; securityDepositPaise: number }>;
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
    SENT_FOR_SIGNATURE: "bg-sky-50 text-sky-700 ring-sky-200",
    SIGNED: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    EXPIRING: "bg-amber-50 text-amber-700 ring-amber-200",
    EXPIRED: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    TERMINATED: "bg-rose-50 text-rose-700 ring-rose-200",
    RENEWED: "bg-violet-50 text-violet-700 ring-violet-200",
  };
  return (
    <span
      className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ring-1 ${palette[value] ?? palette.DRAFT}`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

export function AgreementsPage({ mode = "admin" }: { mode?: "admin" | "tenant" }) {
  const auth = useAuth();
  const client = useQueryClient();
  const [selectedAgreementId, setSelectedAgreementId] = useState("");
  const [quotationId, setQuotationId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const agreementsQuery = useQuery({
    queryKey: ["agreements"],
    queryFn: () => apiGet<Agreement[]>("/api/agreements", auth.accessToken ?? undefined),
  });
  const selectedAgreementQuery = useQuery({
    queryKey: ["agreement", selectedAgreementId],
    enabled: Boolean(selectedAgreementId),
    queryFn: () =>
      apiGet<Agreement>(`/api/agreements/${selectedAgreementId}`, auth.accessToken ?? undefined),
  });
  const quotationsQuery = useQuery({
    queryKey: ["agreement-quotations"],
    enabled: mode === "admin",
    queryFn: () => apiGet<Quotation[]>("/api/commercial/quotations", auth.accessToken ?? undefined),
  });

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["agreements"] }),
      client.invalidateQueries({ queryKey: ["agreement", selectedAgreementId] }),
    ]);
  };

  const createAgreement = useMutation({
    mutationFn: () =>
      apiPost<Agreement>(
        "/api/agreements",
        {
          quotationId,
          lockInMonths: 6,
          noticePeriodDays: 30,
          billingFrequency: "MONTHLY",
          includedServices: ["Internet", "Housekeeping"],
          rentIncrementClause: "5% annual escalation",
          terms: "Standard operator agreement terms.",
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: (agreement) => {
      setSelectedAgreementId(agreement.id);
      setError(null);
      void refresh();
    },
    onError: (failure) => setError(failure instanceof Error ? failure.message : "Agreement failed"),
  });

  const transition = useMutation({
    mutationFn: (state: string) =>
      apiPost<Agreement>(
        `/api/agreements/${selectedAgreementId}/transition`,
        { state },
        auth.accessToken ?? undefined,
      ),
    onSuccess: refresh,
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Transition failed"),
  });

  const uploadSigned = useMutation({
    mutationFn: () =>
      apiPost(
        `/api/agreements/${selectedAgreementId}/signed-document`,
        {
          fileName: "signed-agreement.pdf",
          contentBase64: btoa("%PDF-1.4\nmanual signed agreement"),
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: refresh,
    onError: (failure) => setError(failure instanceof Error ? failure.message : "Upload failed"),
  });

  const activate = useMutation({
    mutationFn: () =>
      apiPost<Agreement>(
        `/api/agreements/${selectedAgreementId}/activate`,
        {
          depositPaidPaise:
            selectedAgreementQuery.data?.versions?.[0]?.commercialSnapshot.securityDepositPaise ??
            0,
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: refresh,
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Activation failed"),
  });

  const renew = useMutation({
    mutationFn: () =>
      apiPost<Agreement>(
        `/api/agreements/${selectedAgreementId}/renew`,
        {
          startDate: new Date(Date.now() + 365 * 86_400_000).toISOString(),
          endDate: new Date(Date.now() + 730 * 86_400_000).toISOString(),
          rentIncrementClause: "5% annual escalation",
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: (agreement) => {
      setSelectedAgreementId(agreement.id);
      void refresh();
    },
    onError: (failure) => setError(failure instanceof Error ? failure.message : "Renewal failed"),
  });

  const terminate = useMutation({
    mutationFn: () =>
      apiPost<Agreement>(
        `/api/agreements/${selectedAgreementId}/terminate`,
        {
          requestedMoveOutDate: new Date(Date.now() + 45 * 86_400_000).toISOString(),
          reason: "Development move-out request",
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: refresh,
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Termination failed"),
  });

  const agreement = selectedAgreementQuery.data;
  const latest = agreement?.versions?.[0];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium uppercase tracking-wide text-slate-500">
          {mode === "admin" ? "Agreements" : "Tenant agreements"}
        </p>
        <h1 className="text-3xl font-semibold text-slate-950">
          {mode === "admin" ? "Agreement lifecycle" : "My agreements"}
        </h1>
      </div>

      {error ? <StatePanel title="Action blocked" description={error} tone="danger" /> : null}

      {mode === "admin" ? (
        <section className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_auto]">
          <select
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            value={quotationId}
            onChange={(event) => setQuotationId(event.target.value)}
          >
            <option value="">Accepted quotation</option>
            {quotationsQuery.data
              ?.filter((quote) => quote.state === "ACCEPTED")
              .map((quote) => (
                <option key={quote.id} value={quote.id}>
                  {quote.id.slice(-8)}
                </option>
              ))}
          </select>
          <button
            className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            disabled={!quotationId}
            onClick={() => createAgreement.mutate()}
          >
            <FileSignature className="h-4 w-4" /> Create
          </button>
        </section>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold text-slate-950">Agreement list</h2>
          {agreementsQuery.isLoading ? <StatePanel title="Loading agreements" /> : null}
          {agreementsQuery.data?.length === 0 ? <StatePanel title="No agreements" /> : null}
          <div className="space-y-3">
            {agreementsQuery.data?.map((item) => (
              <button
                key={item.id}
                className={`w-full rounded-md border p-3 text-left ${selectedAgreementId === item.id ? "border-slate-950 bg-slate-50" : "border-slate-200"}`}
                onClick={() => setSelectedAgreementId(item.id)}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-950">{item.id.slice(-8)}</p>
                  <Badge value={item.state} />
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {new Date(item.startDate).toLocaleDateString()} -{" "}
                  {new Date(item.endDate).toLocaleDateString()}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          {!agreement ? <StatePanel title="Select an agreement" /> : null}
          {agreement ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-slate-950">
                    Cabin {latest?.resourceSnapshot.cabinNumber ?? "-"}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {latest?.resourceSnapshot.seatLabels.join(", ")}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Badge value={agreement.state} />
                  <Badge value={agreement.signatureStatus} />
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-md bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Rent</p>
                  <p className="font-semibold">
                    {rupees(latest?.commercialSnapshot.agreedRentPaise ?? 0)}
                  </p>
                </div>
                <div className="rounded-md bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Deposit</p>
                  <p className="font-semibold">
                    {rupees(latest?.commercialSnapshot.securityDepositPaise ?? 0)}
                  </p>
                </div>
                <div className="rounded-md bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Notice</p>
                  <p className="font-semibold">
                    {latest?.commercialSnapshot.noticePeriodDays ?? 0} days
                  </p>
                </div>
              </div>

              {mode === "admin" ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold"
                    onClick={() => transition.mutate("SENT_FOR_SIGNATURE")}
                  >
                    <FileSignature className="h-4 w-4" /> Send
                  </button>
                  <button
                    className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold"
                    onClick={() => uploadSigned.mutate()}
                  >
                    <Upload className="h-4 w-4" /> Signed PDF
                  </button>
                  <button
                    className="inline-flex items-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white"
                    onClick={() => activate.mutate()}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Activate
                  </button>
                  <button
                    className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold"
                    onClick={() => renew.mutate()}
                  >
                    <RefreshCw className="h-4 w-4" /> Renew
                  </button>
                  <button
                    className="inline-flex items-center gap-2 rounded-md border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-700"
                    onClick={() => terminate.mutate()}
                  >
                    <XCircle className="h-4 w-4" /> Terminate
                  </button>
                </div>
              ) : null}

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <h3 className="mb-2 font-semibold text-slate-950">Move-in checklist</h3>
                  <div className="space-y-2">
                    {agreement.moveInChecklist?.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between rounded-md border border-slate-200 p-2 text-sm"
                      >
                        <span>{item.label}</span>
                        <Badge value={item.status} />
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="mb-2 font-semibold text-slate-950">Activity</h3>
                  <div className="space-y-2">
                    {agreement.events?.map((event) => (
                      <div
                        key={event.id}
                        className="rounded-md border border-slate-200 p-2 text-sm"
                      >
                        <p className="font-medium text-slate-800">{event.message}</p>
                        <p className="text-xs text-slate-500">{event.action}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
