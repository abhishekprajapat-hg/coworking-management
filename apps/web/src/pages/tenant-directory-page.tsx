import { StatePanel } from "@the-office-on-rent/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Plus, Search, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { useAuth } from "../auth/auth-context.js";
import { apiGet, apiPost } from "../services/api-client.js";

type Tenant = {
  id: string;
  legalName: string;
  displayName: string;
  email: string;
  phone: string;
  status: string;
  panMasked?: string;
  gstinMasked?: string;
  industry?: string;
  members?: Array<{ id: string; fullName: string; email: string; accessStatus: string }>;
  activity?: Array<{ id: string; message: string; action: string; createdAt: string }>;
};

type ListResponse = { items: Tenant[]; total: number; page: number; limit: number };

const tabs = [
  "Overview",
  "Members",
  "Space",
  "KYC",
  "Agreements",
  "Billing",
  "Documents",
  "Activity",
];

function badge(status: string) {
  const color =
    status === "ACTIVE"
      ? "bg-emerald-50 text-emerald-700"
      : status === "SUSPENDED"
        ? "bg-red-50 text-red-700"
        : "bg-slate-100 text-slate-700";
  return (
    <span className={`rounded-md px-2 py-1 text-xs font-semibold ${color}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

function defaultTenant() {
  const suffix = Date.now().toString().slice(-4);
  return {
    legalName: `New Tenant ${suffix} Private Limited`,
    displayName: `New Tenant ${suffix}`,
    companyType: "PRIVATE_LIMITED",
    authorizedContact: {
      name: "Tenant Admin",
      email: `admin${suffix}@tenant.test`,
      phone: "+91-9000000000",
    },
    billingContact: {
      name: "Tenant Billing",
      email: `billing${suffix}@tenant.test`,
      phone: "+91-9000000001",
    },
    email: `hello${suffix}@tenant.test`,
    phone: `+91-900000${suffix}`,
    pan: `ABCDE${suffix}F`,
    gstin: `08ABCDE${suffix}F1Z5`,
    registeredAddress: {
      line1: "Registered office",
      city: "Jaipur",
      state: "Rajasthan",
      postalCode: "302001",
      country: "India",
    },
    billingAddress: {
      line1: "Billing office",
      city: "Jaipur",
      state: "Rajasthan",
      postalCode: "302001",
      country: "India",
    },
    industry: "Technology",
    status: "LEAD",
    preferredCommunicationMethod: "EMAIL",
  };
}

export function TenantDirectoryPage() {
  const auth = useAuth();
  const client = useQueryClient();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [selectedTenantId, setSelectedTenantId] = useState<string | undefined>();
  const [tab, setTab] = useState("Overview");
  const [csv, setCsv] = useState("legalName,displayName,email,phone\n");
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);

  const tenantsQuery = useQuery({
    queryKey: ["tenants", query, status],
    queryFn: () =>
      apiGet<ListResponse>(
        `/api/tenants?q=${encodeURIComponent(query)}${status ? `&status=${status}` : ""}`,
        auth.accessToken ?? undefined,
      ),
  });
  const selectedTenant = useMemo(
    () => tenantsQuery.data?.items.find((tenant) => tenant.id === selectedTenantId),
    [selectedTenantId, tenantsQuery.data?.items],
  );
  const tenantProfileQuery = useQuery({
    queryKey: ["tenant", selectedTenantId],
    enabled: Boolean(selectedTenantId),
    queryFn: () =>
      apiGet<Tenant>(`/api/tenants/${selectedTenantId}`, auth.accessToken ?? undefined),
  });
  const profile = tenantProfileQuery.data ?? selectedTenant;

  const createTenant = useMutation({
    mutationFn: () => apiPost("/api/tenants", defaultTenant(), auth.accessToken ?? undefined),
    onSuccess: () => client.invalidateQueries({ queryKey: ["tenants"] }),
  });
  const addMember = useMutation({
    mutationFn: () =>
      apiPost(
        `/api/tenants/${selectedTenantId}/members`,
        {
          fullName: "New Member",
          email: `member${Date.now().toString().slice(-4)}@tenant.test`,
          phone: "+91-9555555555",
          designation: "Team Member",
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ["tenant", selectedTenantId] }),
  });
  const csvPreview = useMutation({
    mutationFn: () =>
      apiPost<Record<string, unknown>>(
        "/api/tenants/csv-preview",
        { csv },
        auth.accessToken ?? undefined,
      ),
    onSuccess: setPreview,
  });

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <section className="flex flex-col gap-3 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-brand-700">Phase 4 tenants</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-950">Tenant directory</h2>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="flex h-11 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm">
            <Search className="h-4 w-4 text-slate-500" />
            <input
              className="outline-none"
              placeholder="Search tenants"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <select
            className="h-11 rounded-md border border-slate-200 bg-white px-3 text-sm"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="LEAD">Lead</option>
            <option value="ONBOARDING">Onboarding</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="ARCHIVED">Archived</option>
          </select>
          <button
            className="inline-flex h-11 items-center gap-2 rounded-md bg-brand-700 px-4 text-sm font-semibold text-white"
            onClick={() => createTenant.mutate()}
          >
            <Plus className="h-4 w-4" /> Tenant
          </button>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <section className="space-y-3">
          {tenantsQuery.isLoading ? <StatePanel title="Loading tenants" /> : null}
          {tenantsQuery.isError ? (
            <StatePanel tone="danger" title="Tenant directory unavailable" />
          ) : null}
          {tenantsQuery.data?.items.length === 0 ? (
            <StatePanel title="No tenants" description="Create the first tenant company." />
          ) : null}
          {tenantsQuery.data?.items.map((tenant) => (
            <button
              key={tenant.id}
              className={`w-full rounded-md border bg-white p-4 text-left shadow-sm ${selectedTenantId === tenant.id ? "border-brand-700" : "border-slate-200"}`}
              onClick={() => {
                setSelectedTenantId(tenant.id);
                setTab("Overview");
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{tenant.displayName}</p>
                  <p className="mt-1 text-sm text-slate-600">{tenant.email}</p>
                </div>
                {badge(tenant.status)}
              </div>
              <p className="mt-3 text-xs text-slate-500">
                PAN {tenant.panMasked ?? "not set"} · GSTIN {tenant.gstinMasked ?? "not set"}
              </p>
            </button>
          ))}
          <StatePanel
            title="CSV import preview"
            description="Validation preview only. Invalid rows are not imported."
          >
            <textarea
              className="h-24 w-full rounded-md border border-slate-200 p-2 text-xs"
              value={csv}
              onChange={(event) => setCsv(event.target.value)}
            />
            <button
              className="mt-3 inline-flex h-9 items-center gap-2 rounded-md bg-slate-900 px-3 text-sm font-semibold text-white"
              onClick={() => csvPreview.mutate()}
            >
              <FileText className="h-4 w-4" /> Preview
            </button>
            {preview ? (
              <pre className="mt-3 max-h-40 overflow-auto rounded-md bg-slate-100 p-2 text-xs">
                {JSON.stringify(preview, null, 2)}
              </pre>
            ) : null}
          </StatePanel>
        </section>

        <section className="space-y-5">
          <StatePanel
            title={profile?.displayName ?? "Tenant profile"}
            description={profile ? profile.legalName : "Select a tenant company."}
          >
            {profile ? (
              <div className="grid gap-3 text-sm md:grid-cols-3">
                <span>Email: {profile.email}</span>
                <span>Phone: {profile.phone}</span>
                <span>{badge(profile.status)}</span>
                <span>PAN: {profile.panMasked}</span>
                <span>GSTIN: {profile.gstinMasked}</span>
                <span>Industry: {profile.industry ?? "Not set"}</span>
              </div>
            ) : null}
          </StatePanel>

          <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-2">
            {tabs.map((item) => (
              <button
                key={item}
                className={`rounded-md px-3 py-2 text-sm font-medium ${tab === item ? "bg-brand-50 text-brand-900" : "text-slate-600"}`}
                onClick={() => setTab(item)}
              >
                {item}
              </button>
            ))}
          </div>

          {tab === "Overview" ? (
            <StatePanel
              title="Overview"
              description="Core company profile, contacts, masked tax identifiers, and status."
            />
          ) : null}
          {tab === "Members" ? (
            <StatePanel
              title="Members"
              description="Add, deactivate, invite, and archive tenant members."
            >
              <button
                className="mb-3 inline-flex h-9 items-center gap-2 rounded-md bg-brand-700 px-3 text-sm font-semibold text-white disabled:bg-slate-300"
                disabled={!selectedTenantId}
                onClick={() => addMember.mutate()}
              >
                <Users className="h-4 w-4" /> Add member
              </button>
              <div className="grid gap-2">
                {profile?.members?.map((member) => (
                  <div key={member.id} className="rounded-md border border-slate-200 p-3 text-sm">
                    <p className="font-semibold">{member.fullName}</p>
                    <p className="text-slate-600">
                      {member.email} · {member.accessStatus}
                    </p>
                  </div>
                ))}
              </div>
            </StatePanel>
          ) : null}
          {["Space", "KYC", "Agreements", "Billing", "Documents"].includes(tab) ? (
            <StatePanel
              title={`${tab} placeholder`}
              description="Reserved for later phases. No cabin allocation or agreements are created in Phase 4."
            />
          ) : null}
          {tab === "Activity" ? (
            <StatePanel title="Activity">
              <div className="space-y-2">
                {profile?.activity?.map((event) => (
                  <div key={event.id} className="rounded-md border border-slate-200 p-3 text-sm">
                    <p className="font-semibold">{event.message}</p>
                    <p className="text-slate-500">{event.action}</p>
                  </div>
                ))}
              </div>
            </StatePanel>
          ) : null}
        </section>
      </div>
    </div>
  );
}
