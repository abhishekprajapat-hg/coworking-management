import { StatePanel } from "@the-office-on-rent/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, RotateCw, Send } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth/auth-context.js";
import { apiGet, apiPost } from "../services/api-client.js";

type Delivery = {
  id: string;
  eventType: string;
  channel: string;
  status: string;
  subject: string;
  createdAt: string;
  attemptCount: number;
  sanitizedFailureReason?: string;
};

type Template = {
  _id: string;
  eventType: string;
  channel: string;
  subject: string;
  enabled: boolean;
};

export function NotificationsAdminPage() {
  const auth = useAuth();
  const client = useQueryClient();
  const token = auth.accessToken ?? undefined;
  const [message, setMessage] = useState<string | null>(null);

  const logQuery = useQuery({
    queryKey: ["notification-log"],
    queryFn: () => apiGet<Delivery[]>("/api/notifications/admin/log", token),
  });
  const templatesQuery = useQuery({
    queryKey: ["notification-templates"],
    queryFn: () => apiGet<Template[]>("/api/notifications/templates", token),
  });

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["notification-log"] }),
      client.invalidateQueries({ queryKey: ["notification-templates"] }),
    ]);
  };

  const testSend = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/notifications/test-send",
        {
          eventType: "RENT_DUE_TODAY",
          channel: "IN_APP",
          variables: { companyName: "Preview Tenant", dueDate: "2026-07-20" },
        },
        token,
      ),
    onSuccess: () => {
      setMessage("Development test notification queued using the logging provider.");
      void refresh();
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : "Test notification failed"),
  });

  const retry = useMutation({
    mutationFn: (deliveryId: string) =>
      apiPost(`/api/notifications/${deliveryId}/retry`, undefined, token),
    onSuccess: refresh,
  });

  if (logQuery.isLoading || templatesQuery.isLoading) {
    return <StatePanel title="Loading notifications" description="Fetching delivery history." />;
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-950">Notifications</h1>
          <p className="text-sm text-slate-600">
            Delivery log, templates, retries and development test sends.
          </p>
        </div>
        <button
          type="button"
          onClick={() => testSend.mutate()}
          className="inline-flex items-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white"
        >
          <Send className="h-4 w-4" />
          Test send
        </button>
      </div>

      {message ? <StatePanel title="Notification action" description={message} /> : null}

      <div className="grid gap-4 xl:grid-cols-[1fr_2fr]">
        <Panel title="Templates">
          <div className="grid gap-2">
            {(templatesQuery.data ?? []).map((template) => (
              <div key={template._id} className="rounded-md border border-slate-200 p-3">
                <p className="font-semibold">{template.subject}</p>
                <p className="text-xs text-slate-500">
                  {template.eventType} / {template.channel} /{" "}
                  {template.enabled ? "Enabled" : "Disabled"}
                </p>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Delivery log">
          <div className="grid gap-2">
            {(logQuery.data ?? []).map((delivery) => (
              <div
                key={delivery.id}
                className="grid gap-2 rounded-md border border-slate-200 p-3 md:grid-cols-[1fr_auto]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Bell className="h-4 w-4 text-slate-500" />
                    <p className="font-semibold">{delivery.subject}</p>
                    <Badge value={delivery.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {delivery.eventType} / {delivery.channel} / attempts {delivery.attemptCount}
                  </p>
                  {delivery.sanitizedFailureReason ? (
                    <p className="mt-1 text-xs text-rose-700">{delivery.sanitizedFailureReason}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={!["FAILED", "DEAD_LETTER"].includes(delivery.status)}
                  onClick={() => retry.mutate(delivery.id)}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-50"
                >
                  <RotateCw className="h-4 w-4" />
                  Retry
                </button>
              </div>
            ))}
            {(logQuery.data ?? []).length === 0 ? (
              <p className="rounded-md border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                No notifications have been created yet.
              </p>
            ) : null}
          </div>
        </Panel>
      </div>
    </section>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold text-slate-950">{title}</h2>
      {children}
    </div>
  );
}

function Badge({ value }: { value: string }) {
  const tone =
    value === "DELIVERED"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : value === "FAILED" || value === "DEAD_LETTER"
        ? "bg-rose-50 text-rose-700 ring-rose-200"
        : "bg-slate-100 text-slate-700 ring-slate-200";
  return (
    <span className={`rounded-md px-2 py-1 text-xs font-semibold ring-1 ${tone}`}>
      {value.replaceAll("_", " ")}
    </span>
  );
}
