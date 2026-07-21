import { StatePanel } from "@the-office-on-rent/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CheckCircle2,
  FileText,
  IndianRupee,
  Lock,
  Search,
  Send,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useAuth } from "../auth/auth-context.js";
import { apiGet, apiPost } from "../services/api-client.js";

type ListResponse<T> = {
  items: T[];
  total: number;
};

type Tenant = {
  id: string;
  displayName: string;
  status: string;
};

type AvailabilitySeat = {
  id: string;
  label: string;
};

type AvailabilityCabin = {
  cabin: {
    id: string;
    name: string;
    cabinNumber: string;
    fullCabinMonthlyPricePaise: number;
    perSeatMonthlyPricePaise: number;
  };
  availableSeatCount: number;
  totalSeatCount: number;
  canBookFullCabin: boolean;
  seats: AvailabilitySeat[];
  conflict: string | null;
};

type Quotation = {
  id: string;
  tenantCompanyId: string;
  state: string;
  versions?: Array<{ totalPaise: number; rentalType: string }>;
};

type Reservation = {
  id: string;
  state: string;
  rentalType: string;
  resourceSnapshot: { cabinNumber: string; seatLabels: string[] };
};

type Allocation = Reservation & {
  commercialSnapshot: { amountPaise: number };
};

function rupees(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value / 100);
}

function statusClass(status: string) {
  const palette: Record<string, string> = {
    DRAFT: "bg-slate-100 text-slate-700 ring-slate-200",
    SENT: "bg-sky-50 text-sky-700 ring-sky-200",
    ACCEPTED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    REJECTED: "bg-rose-50 text-rose-700 ring-rose-200",
    EXPIRED: "bg-amber-50 text-amber-700 ring-amber-200",
    CANCELLED: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    SCHEDULED: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    CONVERTED: "bg-violet-50 text-violet-700 ring-violet-200",
  };
  return palette[status] ?? "bg-slate-100 text-slate-700 ring-slate-200";
}

function Badge({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ring-1 ${statusClass(value)}`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

export function CommercialPage() {
  const auth = useAuth();
  const client = useQueryClient();
  const [tenantId, setTenantId] = useState("");
  const [rentalType, setRentalType] = useState("FULL_CABIN");
  const [selectedCabinId, setSelectedCabinId] = useState("");
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState("2026-09-01");
  const [endDate, setEndDate] = useState("2026-10-01");
  const [conflict, setConflict] = useState<string | null>(null);

  const tenantsQuery = useQuery({
    queryKey: ["commercial-tenants"],
    queryFn: () =>
      apiGet<ListResponse<Tenant>>("/api/tenants?limit=50", auth.accessToken ?? undefined),
  });
  const availabilityQuery = useQuery({
    queryKey: ["commercial-availability", startDate, endDate],
    queryFn: () =>
      apiGet<AvailabilityCabin[]>(
        `/api/commercial/availability?startDate=${startDate}&endDate=${endDate}`,
        auth.accessToken ?? undefined,
      ),
  });
  const quotationsQuery = useQuery({
    queryKey: ["commercial-quotations"],
    queryFn: () => apiGet<Quotation[]>("/api/commercial/quotations", auth.accessToken ?? undefined),
  });
  const reservationsQuery = useQuery({
    queryKey: ["commercial-reservations"],
    queryFn: () =>
      apiGet<Reservation[]>("/api/commercial/reservations", auth.accessToken ?? undefined),
  });
  const allocationsQuery = useQuery({
    queryKey: ["commercial-allocations"],
    queryFn: () =>
      apiGet<Allocation[]>("/api/commercial/allocations", auth.accessToken ?? undefined),
  });

  const selectedCabin = useMemo(
    () => availabilityQuery.data?.find((item) => item.cabin.id === selectedCabinId),
    [availabilityQuery.data, selectedCabinId],
  );

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["commercial-availability"] }),
      client.invalidateQueries({ queryKey: ["commercial-quotations"] }),
      client.invalidateQueries({ queryKey: ["commercial-reservations"] }),
      client.invalidateQueries({ queryKey: ["commercial-allocations"] }),
    ]);
  };

  const createQuotation = useMutation({
    mutationFn: () =>
      apiPost<Quotation>(
        "/api/commercial/quotations",
        {
          tenantCompanyId: tenantId,
          rentalType,
          cabinId: selectedCabinId,
          seatIds: rentalType === "FULL_CABIN" ? [] : selectedSeatIds,
          activationDate: startDate,
          startDate,
          endDate,
          items: [
            {
              type: rentalType === "FULL_CABIN" ? "CABIN_RENT" : "PER_SEAT_RENT",
              description: rentalType === "FULL_CABIN" ? "Full cabin rent" : "Per-seat rent",
              quantity: 1,
              unitAmountPaise:
                rentalType === "FULL_CABIN"
                  ? (selectedCabin?.cabin.fullCabinMonthlyPricePaise ?? 0)
                  : (selectedCabin?.cabin.perSeatMonthlyPricePaise ?? 0) * selectedSeatIds.length,
              taxable: true,
            },
            {
              type: "SECURITY_DEPOSIT",
              description: "Security deposit",
              quantity: 1,
              unitAmountPaise: selectedCabin?.cabin.fullCabinMonthlyPricePaise ?? 0,
              taxable: false,
            },
          ],
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: refresh,
    onError: (error) => setConflict(error instanceof Error ? error.message : "Quotation failed"),
  });

  const reserve = useMutation({
    mutationFn: () =>
      apiPost<Reservation>(
        "/api/commercial/reservations",
        {
          tenantCompanyId: tenantId,
          rentalType,
          cabinId: selectedCabinId,
          seatIds: rentalType === "FULL_CABIN" ? [] : selectedSeatIds,
          startDate,
          endDate,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: () => {
      setConflict(null);
      void refresh();
    },
    onError: (error) =>
      setConflict(error instanceof Error ? error.message : "Reservation conflict"),
  });

  const allocate = useMutation({
    mutationFn: () =>
      apiPost<Allocation>(
        "/api/commercial/allocations",
        {
          tenantCompanyId: tenantId,
          rentalType,
          cabinId: selectedCabinId,
          seatIds: rentalType === "FULL_CABIN" ? [] : selectedSeatIds,
          activationDate: startDate,
          startDate,
          endDate,
          amountPaise:
            rentalType === "FULL_CABIN"
              ? (selectedCabin?.cabin.fullCabinMonthlyPricePaise ?? 0)
              : (selectedCabin?.cabin.perSeatMonthlyPricePaise ?? 0) * selectedSeatIds.length,
        },
        auth.accessToken ?? undefined,
      ),
    onSuccess: () => {
      setConflict(null);
      void refresh();
    },
    onError: (error) => setConflict(error instanceof Error ? error.message : "Allocation conflict"),
  });

  const canSubmit = Boolean(
    tenantId && selectedCabinId && (rentalType === "FULL_CABIN" || selectedSeatIds.length),
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium uppercase tracking-wide text-slate-500">Commercial</p>
        <h1 className="text-3xl font-semibold text-slate-950">Quotations and allocation</h1>
      </div>

      <section className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm lg:grid-cols-5">
        <label className="space-y-1 text-sm font-medium text-slate-700">
          Tenant
          <select
            className="w-full rounded-md border border-slate-300 px-3 py-2"
            value={tenantId}
            onChange={(event) => setTenantId(event.target.value)}
          >
            <option value="">Select</option>
            {tenantsQuery.data?.items.map((tenant) => (
              <option key={tenant.id} value={tenant.id}>
                {tenant.displayName}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium text-slate-700">
          Rental
          <select
            className="w-full rounded-md border border-slate-300 px-3 py-2"
            value={rentalType}
            onChange={(event) => setRentalType(event.target.value)}
          >
            <option value="FULL_CABIN">Full cabin</option>
            <option value="SELECTED_SEATS">Selected seats</option>
            <option value="SHARED_CABIN">Shared cabin</option>
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium text-slate-700">
          Start
          <input
            className="w-full rounded-md border border-slate-300 px-3 py-2"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </label>
        <label className="space-y-1 text-sm font-medium text-slate-700">
          End
          <input
            className="w-full rounded-md border border-slate-300 px-3 py-2"
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </label>
        <button
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white"
          onClick={() => availabilityQuery.refetch()}
        >
          <Search className="h-4 w-4" /> Search
        </button>
      </section>

      {conflict ? <StatePanel title="Conflict" description={conflict} tone="danger" /> : null}

      <section className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-slate-600" />
            <h2 className="text-lg font-semibold text-slate-950">Availability calendar</h2>
          </div>
          {availabilityQuery.isLoading ? <StatePanel title="Loading availability" /> : null}
          {availabilityQuery.isError ? (
            <StatePanel title="Availability error" tone="danger" />
          ) : null}
          {availabilityQuery.data?.length === 0 ? (
            <StatePanel title="No inventory available" />
          ) : null}
          <div className="grid gap-3 md:grid-cols-2">
            {availabilityQuery.data?.map((item) => (
              <button
                key={item.cabin.id}
                className={`rounded-lg border p-4 text-left transition ${selectedCabinId === item.cabin.id ? "border-slate-950 bg-slate-50" : "border-slate-200 bg-white hover:border-slate-400"}`}
                onClick={() => {
                  setSelectedCabinId(item.cabin.id);
                  setSelectedSeatIds([]);
                  setConflict(item.conflict);
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-950">{item.cabin.cabinNumber}</p>
                    <p className="text-sm text-slate-600">{item.cabin.name}</p>
                  </div>
                  <Badge value={item.canBookFullCabin ? "ACTIVE" : "PARTIAL"} />
                </div>
                <p className="mt-3 text-sm text-slate-600">
                  {item.availableSeatCount}/{item.totalSeatCount} seats free
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.seats.map((seat) => (
                    <span
                      key={seat.id}
                      className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700"
                    >
                      {seat.label}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Lock className="h-5 w-5 text-slate-600" />
            <h2 className="text-lg font-semibold text-slate-950">Cabin and seats</h2>
          </div>
          {!selectedCabin ? <StatePanel title="Select a cabin" /> : null}
          {selectedCabin ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {selectedCabin.seats.map((seat) => {
                  const selected = selectedSeatIds.includes(seat.id);
                  return (
                    <button
                      key={seat.id}
                      className={`rounded-md border px-3 py-3 text-sm font-semibold ${selected ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 bg-white text-slate-700"}`}
                      disabled={rentalType === "FULL_CABIN"}
                      onClick={() =>
                        setSelectedSeatIds((current) =>
                          selected ? current.filter((id) => id !== seat.id) : [...current, seat.id],
                        )
                      }
                    >
                      {seat.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid gap-2">
                <button
                  disabled={!canSubmit}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  onClick={() => createQuotation.mutate()}
                >
                  <FileText className="h-4 w-4" /> Quotation
                </button>
                <button
                  disabled={!canSubmit}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 disabled:opacity-50"
                  onClick={() => reserve.mutate()}
                >
                  <Send className="h-4 w-4" /> Reserve
                </button>
                <button
                  disabled={!canSubmit}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 disabled:opacity-50"
                  onClick={() => allocate.mutate()}
                >
                  <CheckCircle2 className="h-4 w-4" /> Allocate
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold text-slate-950">Quotation preview</h2>
          <div className="space-y-3">
            {quotationsQuery.data?.map((quote) => (
              <div key={quote.id} className="rounded-md border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-950">{quote.id.slice(-8)}</p>
                  <Badge value={quote.state} />
                </div>
                <p className="mt-2 flex items-center gap-1 text-sm text-slate-600">
                  <IndianRupee className="h-4 w-4" />
                  {rupees(quote.versions?.[0]?.totalPaise ?? 0)}
                </p>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold text-slate-950">Reservations</h2>
          <div className="space-y-3">
            {reservationsQuery.data?.map((reservation) => (
              <div key={reservation.id} className="rounded-md border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-950">
                    {reservation.resourceSnapshot.cabinNumber}
                  </p>
                  <Badge value={reservation.state} />
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {reservation.resourceSnapshot.seatLabels.join(", ")}
                </p>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold text-slate-950">Allocation details</h2>
          <div className="space-y-3">
            {allocationsQuery.data?.map((allocation) => (
              <div key={allocation.id} className="rounded-md border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-950">
                    {allocation.resourceSnapshot.cabinNumber}
                  </p>
                  <Badge value={allocation.state} />
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {rupees(allocation.commercialSnapshot.amountPaise)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
