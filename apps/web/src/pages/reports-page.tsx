import { StatePanel } from "@the-office-on-rent/ui";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Download, FileSearch } from "lucide-react";
import { useMemo, useState } from "react";
import { useAuth } from "../auth/auth-context.js";
import { webEnv } from "../config/env.js";
import { apiGet } from "../services/api-client.js";

type ReportResponse = {
  report: string;
  rows: Array<Record<string, unknown>>;
  page: number;
  limit: number;
  total: number;
};

type AuditResponse = {
  rows: Array<Record<string, unknown>>;
  page: number;
  limit: number;
  total: number;
};

const reportOptions = [
  "location-occupancy",
  "cabin-occupancy",
  "seat-occupancy",
  "available-inventory",
  "monthly-revenue",
  "invoice-collection",
  "outstanding-balances",
  "aging-buckets",
  "tenant-ledger",
  "security-deposits",
  "agreements-expiring",
  "pending-kyc",
  "move-ins-move-outs",
  "ticket-sla-performance",
  "meeting-room-utilization",
];

export function ReportsPage() {
  const auth = useAuth();
  const token = auth.accessToken ?? undefined;
  const [report, setReport] = useState(reportOptions[0]!);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [locationId, setLocationId] = useState("");
  const [auditAction, setAuditAction] = useState("");

  const reportQueryString = useMemo(() => {
    const params = new URLSearchParams({ report, limit: "25" });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (locationId) params.set("locationId", locationId);
    return params.toString();
  }, [from, locationId, report, to]);

  const reportQuery = useQuery({
    queryKey: ["report", reportQueryString],
    queryFn: () => apiGet<ReportResponse>(`/api/reports?${reportQueryString}`, token),
  });

  const auditQueryString = useMemo(() => {
    const params = new URLSearchParams({ limit: "25" });
    if (auditAction) params.set("action", auditAction);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return params.toString();
  }, [auditAction, from, to]);

  const auditQuery = useQuery({
    queryKey: ["audit-events", auditQueryString],
    queryFn: () => apiGet<AuditResponse>(`/api/audit-events?${auditQueryString}`, token),
  });

  const csvHref = `${webEnv.VITE_API_BASE_URL}/api/reports.csv?${reportQueryString}`;

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-950">Reports and Audit</h1>
        <p className="text-sm text-slate-600">
          Operational, financial, inventory and security reporting with scoped audit search.
        </p>
      </div>

      <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-5">
        <label className="grid gap-1 text-sm">
          <span className="font-semibold text-slate-700">Report</span>
          <select
            value={report}
            onChange={(event) => setReport(event.target.value)}
            className="rounded-md border border-slate-200 px-3 py-2"
          >
            {reportOptions.map((option) => (
              <option key={option} value={option}>
                {option.replaceAll("-", " ")}
              </option>
            ))}
          </select>
        </label>
        <Input label="From" type="date" value={from} onChange={setFrom} />
        <Input label="To" type="date" value={to} onChange={setTo} />
        <Input label="Location ID" value={locationId} onChange={setLocationId} />
        <a
          href={csvHref}
          className="inline-flex items-center justify-center gap-2 self-end rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white"
        >
          <Download className="h-4 w-4" />
          CSV
        </a>
      </div>

      {reportQuery.isError ? (
        <StatePanel title="Report failed" description="Adjust filters and try again." />
      ) : null}
      {reportQuery.isLoading ? (
        <StatePanel title="Loading report" description="Aggregating backend data." />
      ) : (
        <ReportTable rows={reportQuery.data?.rows ?? []} total={reportQuery.data?.total ?? 0} />
      )}

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-950">
          <BarChart3 className="h-4 w-4 text-slate-500" />
          Dashboard chart
        </h2>
        <div className="grid gap-2">
          {(reportQuery.data?.rows ?? []).slice(0, 8).map((row, index) => {
            const value = numericValue(row);
            return (
              <div key={index} className="grid grid-cols-[140px_1fr] items-center gap-3 text-xs">
                <span className="truncate text-slate-600">{String(labelValue(row))}</span>
                <div className="h-3 rounded bg-slate-100">
                  <div
                    className="h-3 rounded bg-slate-900"
                    style={{ width: `${Math.min(100, Math.max(4, value))}%` }}
                  />
                </div>
              </div>
            );
          })}
          {(reportQuery.data?.rows ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">No chart data for the selected filters.</p>
          ) : null}
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-950">
              <FileSearch className="h-4 w-4 text-slate-500" />
              Audit events
            </h2>
            <p className="text-xs text-slate-500">Search append-only audit activity.</p>
          </div>
          <Input label="Action filter" value={auditAction} onChange={setAuditAction} />
        </div>
        {auditQuery.isLoading ? (
          <StatePanel title="Loading audit" description="Fetching audit events." />
        ) : (
          <ReportTable rows={auditQuery.data?.rows ?? []} total={auditQuery.data?.total ?? 0} />
        )}
      </div>
    </section>
  );
}

function Input({
  label,
  type = "text",
  value,
  onChange,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-semibold text-slate-700">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-md border border-slate-200 px-3 py-2"
      />
    </label>
  );
}

function ReportTable({ rows, total }: { rows: Array<Record<string, unknown>>; total: number }) {
  if (rows.length === 0) {
    return <StatePanel title="No data" description="No rows match the selected filters." />;
  }
  const headers = Object.keys(rows[0] ?? {}).slice(0, 8);
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-3 py-2">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-slate-100">
              {headers.map((header) => (
                <td key={header} className="max-w-[220px] truncate px-3 py-2 text-slate-700">
                  {formatCell(row[header])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
        Showing {rows.length} of {total} rows
      </p>
    </div>
  );
}

function formatCell(value: unknown) {
  if (value && typeof value === "object") return JSON.stringify(value);
  return String(value ?? "");
}

function numericValue(row: Record<string, unknown>) {
  const value = Object.values(row).find((entry) => typeof entry === "number") as number | undefined;
  return value ?? 10;
}

function labelValue(row: Record<string, unknown>) {
  return row["name"] ?? row["tenantName"] ?? row["month"] ?? row["title"] ?? row["id"] ?? "Row";
}
