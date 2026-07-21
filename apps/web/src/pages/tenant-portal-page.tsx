import { StatePanel } from "@the-office-on-rent/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Building2,
  CreditCard,
  Download,
  FileCheck2,
  FileSignature,
  FileText,
  Home,
  ReceiptText,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import type React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/auth-context.js";
import { apiGet, apiPatch, apiPost } from "../services/api-client.js";

type PortalView =
  | "dashboard"
  | "space"
  | "members"
  | "kyc"
  | "agreements"
  | "invoices"
  | "payments"
  | "deposit"
  | "documents"
  | "profile"
  | "notifications";

type PortalDashboard = {
  company: {
    id: string;
    displayName: string;
    legalName: string;
    email: string;
    phone: string;
    status: string;
    panMasked?: string;
    gstinMasked?: string;
    billingContact?: { name: string; email: string; phone: string };
  };
  location: { name: string; address?: { city: string; state: string } } | null;
  space: {
    agreement: { id: string; state: string; endDate: string };
    allocation: { id: string } | null;
    resourceSnapshot?: {
      cabinNumber: string;
      cabinName: string;
      seatIds: string[];
      seatLabels: string[];
    };
    currentRentPaise: number;
    agreementExpiry: string;
  } | null;
  members: Array<{
    id: string;
    fullName: string;
    email: string;
    phone: string;
    accessStatus: string;
  }>;
  seatAssignments: Array<{ id: string; seatId: string; tenantMemberId: string }>;
  billing: {
    outstandingBalancePaise: number;
    nextDueDate?: string;
    latestInvoice?: Invoice | null;
    recentPayments: Payment[];
  };
  securityDeposit: {
    balancePaise: number;
    transactions: Array<{ id: string; type: string; amountPaise: number; transactionDate: string }>;
  };
  kyc: { state: string; progressPercent: number; documentsUploaded: number };
  supportSummary: {
    openRequests: number;
    latestRequests: Array<{ id: string; type: string; status: string }>;
  };
  announcements: unknown[];
};

type Invoice = {
  id: string;
  invoiceNumber?: string;
  state: string;
  totalPaise: number;
  amountDuePaise: number;
  dueDate: string;
};

type Payment = {
  id: string;
  paymentNumber: string;
  amountPaise: number;
  allocatedPaise: number;
  receivedAt: string;
};

type Preferences = {
  emailInvoices: boolean;
  emailPayments: boolean;
  emailKyc: boolean;
  emailAnnouncements: boolean;
};

type InAppNotification = {
  id: string;
  eventType: string;
  status: string;
  subject: string;
  body?: string;
  readAt?: string;
  createdAt: string;
};

const viewItems: Array<{ view: PortalView; label: string; icon: typeof Home }> = [
  { view: "dashboard", label: "Dashboard", icon: Home },
  { view: "space", label: "My Space", icon: Building2 },
  { view: "members", label: "Members", icon: Users },
  { view: "kyc", label: "KYC", icon: ShieldCheck },
  { view: "agreements", label: "Agreements", icon: FileSignature },
  { view: "invoices", label: "Invoices", icon: FileText },
  { view: "payments", label: "Payments", icon: CreditCard },
  { view: "deposit", label: "Security Deposit", icon: ReceiptText },
  { view: "documents", label: "Documents", icon: FileCheck2 },
  { view: "profile", label: "Profile", icon: UserRound },
  { view: "notifications", label: "Notifications", icon: Bell },
];

function rupees(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value / 100);
}

function tokenPermissions(accessToken: string | null) {
  if (!accessToken) return [];
  try {
    const payload = JSON.parse(atob(accessToken.split(".")[1] ?? "")) as { permissions?: string[] };
    return payload.permissions ?? [];
  } catch {
    return [];
  }
}

function Badge({ value }: { value: string }) {
  const styles: Record<string, string> = {
    ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    PAID: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    APPROVED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    OVERDUE: "bg-rose-50 text-rose-700 ring-rose-200",
    MORE_INFO_REQUIRED: "bg-amber-50 text-amber-700 ring-amber-200",
    PARTIALLY_PAID: "bg-amber-50 text-amber-700 ring-amber-200",
  };
  return (
    <span
      className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ring-1 ${
        styles[value] ?? "bg-slate-100 text-slate-700 ring-slate-200"
      }`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

function StatCard({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className={`mt-2 text-xl font-semibold ${tone ?? "text-slate-950"}`}>{value}</p>
    </div>
  );
}

export function TenantPortalPage({ view = "dashboard" }: { view?: PortalView }) {
  const auth = useAuth();
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [memberName, setMemberName] = useState("");
  const [paymentReference, setPaymentReference] = useState("");

  const canManage = tokenPermissions(auth.accessToken).includes("tenant-portal:write");
  const token = auth.accessToken ?? undefined;
  const dashboardQuery = useQuery({
    queryKey: ["tenant-portal-dashboard"],
    queryFn: () => apiGet<PortalDashboard>("/api/tenant-portal/dashboard", token),
  });
  const invoicesQuery = useQuery({
    queryKey: ["tenant-portal-invoices"],
    queryFn: () => apiGet<Invoice[]>("/api/billing/invoices", token),
  });
  const preferencesQuery = useQuery({
    queryKey: ["tenant-portal-preferences"],
    queryFn: () => apiGet<Preferences>("/api/tenant-portal/notification-preferences", token),
  });
  const notificationsQuery = useQuery({
    queryKey: ["tenant-in-app-notifications"],
    queryFn: () => apiGet<InAppNotification[]>("/api/notifications/in-app", token),
  });

  const dashboard = dashboardQuery.data;
  const firstInvoice = invoicesQuery.data?.[0];
  const firstSeat = dashboard?.space?.resourceSnapshot?.seatIds?.[0];
  const firstMember = dashboard?.members?.[0];

  const assignedSeatLabels = useMemo(() => {
    const labels = dashboard?.space?.resourceSnapshot?.seatLabels ?? [];
    const ids = dashboard?.space?.resourceSnapshot?.seatIds ?? [];
    return new Map(ids.map((id, index) => [id, labels[index] ?? id.slice(-4)]));
  }, [dashboard]);

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["tenant-portal-dashboard"] }),
      client.invalidateQueries({ queryKey: ["tenant-portal-invoices"] }),
      client.invalidateQueries({ queryKey: ["tenant-portal-preferences"] }),
      client.invalidateQueries({ queryKey: ["tenant-in-app-notifications"] }),
    ]);
  };

  const addMember = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/tenant-portal/members",
        {
          fullName: memberName,
          email: `${memberName.toLowerCase().replaceAll(" ", ".")}@tenant.local`,
          phone: "+919800000001",
          designation: "Team member",
        },
        token,
      ),
    onSuccess: () => {
      setMemberName("");
      setError(null);
      void refresh();
    },
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Member action failed"),
  });

  const assignSeat = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/tenant-portal/seat-assignments",
        { tenantMemberId: firstMember?.id, seatId: firstSeat },
        token,
      ),
    onSuccess: refresh,
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Seat assignment failed"),
  });

  const submitPayment = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/tenant-portal/payment-references",
        {
          invoiceId: firstInvoice?.id,
          amountPaise: firstInvoice?.amountDuePaise || 100,
          reference: paymentReference,
          notes: "Submitted from tenant portal",
        },
        token,
      ),
    onSuccess: () => {
      setPaymentReference("");
      void refresh();
    },
    onError: (failure) =>
      setError(failure instanceof Error ? failure.message : "Payment reference failed"),
  });

  const requestSpace = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/tenant-portal/requests/additional-space",
        { seats: 2, message: "Need two more seats next month" },
        token,
      ),
    onSuccess: refresh,
  });

  const requestMoveOut = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/tenant-portal/requests/move-out",
        {
          requestedMoveOutDate: new Date(Date.now() + 45 * 86_400_000).toISOString(),
          reason: "Planning team relocation",
        },
        token,
      ),
    onSuccess: refresh,
  });

  const savePreferences = useMutation({
    mutationFn: (payload: Preferences) =>
      apiPatch<Preferences>("/api/tenant-portal/notification-preferences", payload, token),
    onSuccess: refresh,
  });

  const markRead = useMutation({
    mutationFn: (notificationId: string) =>
      apiPost(`/api/notifications/${notificationId}/read`, undefined, token),
    onSuccess: refresh,
  });

  if (dashboardQuery.isLoading) {
    return (
      <section className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
        <div className="grid gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      </section>
    );
  }

  if (dashboardQuery.isError || !dashboard) {
    return <StatePanel title="Tenant portal unavailable" description="Refresh or sign in again." />;
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-950">Tenant Portal</h1>
        <p className="text-sm text-slate-600">{dashboard.company.displayName}</p>
      </div>

      <nav aria-label="Tenant portal" className="flex gap-2 overflow-x-auto pb-1">
        {viewItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.view}
              to={item.view === "dashboard" ? "/tenant" : `/tenant/${item.view}`}
              className={`inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold ${
                view === item.view
                  ? "bg-slate-950 text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {error ? <StatePanel title="Action failed" description={error} /> : null}

      {view === "dashboard" ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Current rent" value={rupees(dashboard.space?.currentRentPaise ?? 0)} />
            <StatCard
              label="Outstanding"
              value={rupees(dashboard.billing.outstandingBalancePaise)}
              tone={
                dashboard.billing.outstandingBalancePaise > 0 ? "text-rose-700" : "text-emerald-700"
              }
            />
            <StatCard
              label="Security deposit"
              value={rupees(dashboard.securityDeposit.balancePaise)}
            />
            <StatCard label="KYC progress" value={`${dashboard.kyc.progressPercent}%`} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Company details">
              <p className="font-semibold">{dashboard.company.legalName}</p>
              <p>{dashboard.company.email}</p>
              <p>{dashboard.company.phone}</p>
              <div className="mt-2 flex gap-2">
                <Badge value={dashboard.company.status} />
                <Badge value={dashboard.kyc.state} />
              </div>
            </Panel>
            <Panel title="My space">
              <p>{dashboard.location?.name ?? "No active location"}</p>
              <p className="font-semibold">
                Cabin {dashboard.space?.resourceSnapshot?.cabinNumber ?? "not allocated"}
              </p>
              <p>
                {dashboard.space?.resourceSnapshot?.seatLabels?.join(", ") || "No seats allocated"}
              </p>
            </Panel>
            <Panel title="Quick actions">
              <div className="grid gap-2">
                <ActionButton disabled={!canManage} onClick={() => requestSpace.mutate()}>
                  Request seats
                </ActionButton>
                <ActionButton disabled={!canManage} onClick={() => requestMoveOut.mutate()}>
                  Submit move-out request
                </ActionButton>
                <Link
                  className="rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold"
                  to="/tenant/kyc"
                >
                  Upload KYC
                </Link>
              </div>
            </Panel>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Latest invoice">
              {dashboard.billing.latestInvoice ? (
                <InvoiceRow invoice={dashboard.billing.latestInvoice} />
              ) : (
                <Empty text="No invoices have been issued yet." />
              )}
            </Panel>
            <Panel title="Support and announcements">
              <p>Open requests: {dashboard.supportSummary.openRequests}</p>
              <p className="mt-2 text-slate-500">Announcements placeholder for operator notices.</p>
              <p className="text-slate-500">Support summary placeholder for future ticketing.</p>
            </Panel>
          </div>
        </div>
      ) : null}

      {view === "space" ? (
        <Panel title="My Space">
          <p>{dashboard.location?.name ?? "No location assigned"}</p>
          <p className="mt-2 font-semibold">
            {dashboard.space?.resourceSnapshot?.cabinName ?? "No cabin allocated"}
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(dashboard.space?.resourceSnapshot?.seatIds ?? []).map((seatId) => {
              const assignment = dashboard.seatAssignments.find((item) => item.seatId === seatId);
              const member = dashboard.members.find(
                (item) => item.id === assignment?.tenantMemberId,
              );
              return (
                <div key={seatId} className="rounded-md border border-slate-200 p-3">
                  <p className="font-semibold">Seat {assignedSeatLabels.get(seatId)}</p>
                  <p className="text-sm text-slate-600">{member?.fullName ?? "Unassigned"}</p>
                </div>
              );
            })}
          </div>
        </Panel>
      ) : null}

      {view === "members" ? (
        <Panel title="Members">
          {canManage ? (
            <div className="mb-4 flex flex-col gap-2 sm:flex-row">
              <input
                value={memberName}
                onChange={(event) => setMemberName(event.target.value)}
                placeholder="Full name"
                className="rounded-md border border-slate-200 px-3 py-2 text-sm"
              />
              <ActionButton disabled={!memberName} onClick={() => addMember.mutate()}>
                Add member
              </ActionButton>
              <ActionButton
                disabled={!firstMember || !firstSeat}
                onClick={() => assignSeat.mutate()}
              >
                Assign first seat
              </ActionButton>
            </div>
          ) : null}
          <div className="grid gap-2">
            {dashboard.members.map((member) => (
              <div key={member.id} className="rounded-md border border-slate-200 p-3">
                <p className="font-semibold">{member.fullName}</p>
                <p className="text-sm text-slate-600">{member.email}</p>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {view === "kyc" || view === "documents" ? (
        <Panel title={view === "kyc" ? "KYC" : "Documents"}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <Badge value={dashboard.kyc.state} />
              <p className="mt-2 text-sm text-slate-600">
                {dashboard.kyc.documentsUploaded} documents uploaded,{" "}
                {dashboard.kyc.progressPercent}% complete.
              </p>
            </div>
            <Link
              className="rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white"
              to="/kyc"
            >
              Open upload flow
            </Link>
          </div>
        </Panel>
      ) : null}

      {view === "agreements" ? (
        <Panel title="Agreements">
          <p>Agreement state: {dashboard.space?.agreement.state ?? "No active agreement"}</p>
          <p>
            Expiry:{" "}
            {dashboard.space?.agreement.endDate
              ? new Date(dashboard.space.agreement.endDate).toLocaleDateString()
              : "Not available"}
          </p>
          <Link
            className="mt-3 inline-flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold"
            to="/tenant/agreements"
          >
            <Download className="h-4 w-4" /> View agreement documents
          </Link>
        </Panel>
      ) : null}

      {view === "invoices" ? (
        <Panel title="Invoices">
          <div className="grid gap-2">
            {(invoicesQuery.data ?? []).map((invoice) => (
              <InvoiceRow key={invoice.id} invoice={invoice} />
            ))}
            {(invoicesQuery.data ?? []).length === 0 ? <Empty text="No invoices yet." /> : null}
          </div>
        </Panel>
      ) : null}

      {view === "payments" ? (
        <Panel title="Payments and receipts">
          {canManage ? (
            <div className="mb-4 flex flex-col gap-2 sm:flex-row">
              <input
                value={paymentReference}
                onChange={(event) => setPaymentReference(event.target.value)}
                placeholder="Payment reference"
                className="rounded-md border border-slate-200 px-3 py-2 text-sm"
              />
              <ActionButton disabled={!paymentReference} onClick={() => submitPayment.mutate()}>
                Submit reference
              </ActionButton>
            </div>
          ) : null}
          {dashboard.billing.recentPayments.length ? (
            dashboard.billing.recentPayments.map((payment) => (
              <div key={payment.id} className="rounded-md border border-slate-200 p-3">
                <p className="font-semibold">{payment.paymentNumber}</p>
                <p className="text-sm text-slate-600">{rupees(payment.amountPaise)}</p>
              </div>
            ))
          ) : (
            <Empty text="No payments recorded yet." />
          )}
        </Panel>
      ) : null}

      {view === "deposit" ? (
        <Panel title="Security deposit">
          <p className="text-xl font-semibold">{rupees(dashboard.securityDeposit.balancePaise)}</p>
          <div className="mt-4 grid gap-2">
            {dashboard.securityDeposit.transactions.map((entry) => (
              <div
                key={entry.id}
                className="flex justify-between rounded-md border border-slate-200 p-3 text-sm"
              >
                <span>{entry.type.replaceAll("_", " ")}</span>
                <span className="font-semibold">{rupees(entry.amountPaise)}</span>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {view === "profile" ? (
        <Panel title="Profile">
          <p className="font-semibold">{dashboard.company.displayName}</p>
          <p className="text-sm text-slate-600">
            {dashboard.company.gstinMasked ?? "GSTIN not available"}
          </p>
          <p className="text-sm text-slate-600">
            {dashboard.company.panMasked ?? "PAN not available"}
          </p>
        </Panel>
      ) : null}

      {view === "notifications" ? (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Panel title="Notification center">
            <div className="grid gap-2">
              {(notificationsQuery.data ?? []).map((notification) => (
                <div key={notification.id} className="rounded-md border border-slate-200 p-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-semibold">{notification.subject}</p>
                      <p className="text-sm text-slate-600">
                        {notification.body ?? notification.eventType}
                      </p>
                    </div>
                    <ActionButton
                      disabled={Boolean(notification.readAt)}
                      onClick={() => markRead.mutate(notification.id)}
                    >
                      {notification.readAt ? "Read" : "Mark read"}
                    </ActionButton>
                  </div>
                </div>
              ))}
              {(notificationsQuery.data ?? []).length === 0 ? (
                <Empty text="No in-app notifications yet." />
              ) : null}
            </div>
          </Panel>
          <Panel title="Notification preferences">
            {preferencesQuery.data ? (
              <div className="grid gap-2">
                {Object.entries(preferencesQuery.data).map(([key, checked]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between rounded-md border border-slate-200 p-3"
                  >
                    <span>{key.replace("email", "Email ").replace(/([A-Z])/g, " $1")}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) =>
                        savePreferences.mutate({
                          ...preferencesQuery.data,
                          [key]: event.target.checked,
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            ) : (
              <Empty text="Loading preferences." />
            )}
          </Panel>
        </div>
      ) : null}
    </section>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold text-slate-950">{title}</h2>
      <div className="text-sm text-slate-700">{children}</div>
    </div>
  );
}

function ActionButton({
  children,
  disabled,
  onClick,
}: {
  children: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-md border border-dashed border-slate-200 p-4 text-sm text-slate-500">
      {text}
    </p>
  );
}

function InvoiceRow({ invoice }: { invoice: Invoice }) {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-semibold">{invoice.invoiceNumber ?? invoice.id.slice(-6)}</p>
        <p className="text-sm text-slate-600">
          Due {new Date(invoice.dueDate).toLocaleDateString()}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Badge value={invoice.state} />
        <span className="font-semibold">
          {rupees(invoice.amountDuePaise || invoice.totalPaise)}
        </span>
      </div>
    </div>
  );
}
