import { StatePanel } from "@the-office-on-rent/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileUp, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth/auth-context.js";
import { apiGet, apiPost } from "../services/api-client.js";

type Requirement = { id: string; label: string; code: string; required: boolean };
type DocumentItem = {
  id: string;
  requirementId: string;
  displayName: string;
  status: string;
  expiryDate?: string;
  versions: Array<{
    id: string;
    versionNumber: number;
    originalFileName: string;
    createdAt: string;
  }>;
};
type Checklist = {
  submission: { id: string; state: string; progressPercent: number; reviewerRemarks?: string };
  requirements: Requirement[];
  documents: DocumentItem[];
  notifications: Array<{ id: string; title: string; message: string; createdAt: string }>;
};

function demoPdfBase64() {
  return btoa("%PDF-1.4\nweb-upload-placeholder");
}

export function KycPage({ mode }: { mode: "tenant" | "admin" }) {
  const auth = useAuth();
  const client = useQueryClient();
  const [tenantCompanyId, setTenantCompanyId] = useState("");
  const [remarks, setRemarks] = useState("");
  const checklistQuery = useQuery({
    queryKey: ["kyc-checklist", tenantCompanyId],
    enabled: Boolean(tenantCompanyId),
    queryFn: () =>
      apiGet<Checklist>(`/api/tenants/${tenantCompanyId}/kyc`, auth.accessToken ?? undefined),
  });
  const queueQuery = useQuery({
    queryKey: ["kyc-review-queue"],
    enabled: mode === "admin",
    queryFn: () =>
      apiGet<Array<Record<string, unknown>>>(
        "/api/kyc/review-queue",
        auth.accessToken ?? undefined,
      ),
  });
  const uploadMutation = useMutation({
    mutationFn: (requirementId: string) =>
      apiPost(
        `/api/tenants/${tenantCompanyId}/kyc/upload`,
        { requirementId, fileName: "document.pdf", contentBase64: demoPdfBase64() },
        auth.accessToken ?? undefined,
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ["kyc-checklist", tenantCompanyId] }),
  });
  const transitionMutation = useMutation({
    mutationFn: (state: string) =>
      apiPost(
        `/api/tenants/${tenantCompanyId}/kyc/transition`,
        { state, remarks: remarks || undefined },
        auth.accessToken ?? undefined,
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ["kyc-checklist", tenantCompanyId] }),
  });
  const checklist = checklistQuery.data;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <section className="border-b border-slate-200 pb-5">
        <p className="text-sm font-medium text-brand-700">Phase 5 KYC</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">
          {mode === "admin" ? "KYC review queue" : "Tenant KYC checklist"}
        </h2>
        <label className="mt-4 block max-w-md text-sm font-medium text-slate-700">
          Tenant company ID
          <input
            className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 text-sm"
            value={tenantCompanyId}
            onChange={(event) => setTenantCompanyId(event.target.value)}
            placeholder="Paste tenant company id"
          />
        </label>
      </section>

      {mode === "admin" ? (
        <StatePanel
          title="Review queue"
          description="Submitted, under-review, and information-request KYC submissions."
        >
          <pre className="max-h-48 overflow-auto rounded-md bg-slate-100 p-3 text-xs">
            {JSON.stringify(queueQuery.data ?? [], null, 2)}
          </pre>
        </StatePanel>
      ) : null}

      {checklistQuery.isLoading ? <StatePanel title="Loading KYC checklist" /> : null}
      {checklistQuery.isError ? <StatePanel tone="danger" title="KYC unavailable" /> : null}

      {checklist ? (
        <>
          <StatePanel
            title={`KYC status: ${checklist.submission.state}`}
            description="Progress is calculated from required uploaded documents."
          >
            <div className="h-3 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-brand-700"
                style={{ width: `${checklist.submission.progressPercent}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-slate-600">
              {checklist.submission.progressPercent}% complete
            </p>
          </StatePanel>

          <div className="grid gap-4 md:grid-cols-2">
            {checklist.requirements.map((requirement) => {
              const document = checklist.documents.find(
                (item) => item.requirementId === requirement.id,
              );
              return (
                <StatePanel
                  key={requirement.id}
                  title={requirement.label}
                  description={document ? document.status : "Not uploaded"}
                >
                  <button
                    className="inline-flex h-9 items-center gap-2 rounded-md bg-brand-700 px-3 text-sm font-semibold text-white"
                    onClick={() => uploadMutation.mutate(requirement.id)}
                  >
                    <FileUp className="h-4 w-4" /> Upload demo PDF
                  </button>
                  {document ? (
                    <div className="mt-3 space-y-2 text-sm">
                      {document.versions.map((version) => (
                        <div key={version.id} className="rounded-md border border-slate-200 p-2">
                          v{version.versionNumber} · {version.originalFileName}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </StatePanel>
              );
            })}
          </div>

          {mode === "admin" ? (
            <StatePanel
              title="Review actions"
              description="Remarks are mandatory for rejection and information requests."
            >
              <textarea
                className="h-24 w-full rounded-md border border-slate-200 p-2 text-sm"
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
                placeholder="Reviewer remarks"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {["UNDER_REVIEW", "APPROVED", "REJECTED", "MORE_INFO_REQUIRED", "EXPIRED"].map(
                  (state) => (
                    <button
                      key={state}
                      className="inline-flex h-9 items-center gap-2 rounded-md bg-slate-900 px-3 text-sm font-semibold text-white"
                      onClick={() => transitionMutation.mutate(state)}
                    >
                      <ShieldCheck className="h-4 w-4" /> {state.replaceAll("_", " ")}
                    </button>
                  ),
                )}
              </div>
            </StatePanel>
          ) : null}

          <StatePanel title="Notifications">
            <div className="space-y-2">
              {checklist.notifications.map((notification) => (
                <div
                  key={notification.id}
                  className="flex gap-2 rounded-md border border-slate-200 p-3 text-sm"
                >
                  <CheckCircle2 className="h-4 w-4 text-brand-700" />
                  <div>
                    <p className="font-semibold">{notification.title}</p>
                    <p className="text-slate-600">{notification.message}</p>
                  </div>
                </div>
              ))}
            </div>
          </StatePanel>
        </>
      ) : null}
    </div>
  );
}
