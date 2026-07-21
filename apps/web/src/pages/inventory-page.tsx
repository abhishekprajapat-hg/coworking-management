import { StatePanel } from "@the-office-on-rent/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Grid2X2, MapPinned, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { useAuth } from "../auth/auth-context.js";
import { ApiClientError, apiGet, apiPost } from "../services/api-client.js";

const listMetaSchema = {
  total: z.number().default(0),
  page: z.number().default(1),
  limit: z.number().default(20),
};

const locationListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      code: z.string(),
      address: z.object({
        city: z.string(),
        state: z.string(),
        postalCode: z.string(),
      }),
      status: z.string(),
    }),
  ),
  ...listMetaSchema,
});

const floorListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      code: z.string(),
      level: z.number(),
      locationId: z.string(),
      status: z.string(),
    }),
  ),
  ...listMetaSchema,
});

const cabinSchema = z.object({
  id: z.string(),
  cabinNumber: z.string(),
  name: z.string(),
  locationId: z.string(),
  floorId: z.string(),
  capacity: z.number(),
  cabinType: z.string(),
  fullCabinMonthlyPricePaise: z.number(),
  perSeatMonthlyPricePaise: z.number(),
  status: z.string(),
  seats: z.array(z.object({ id: z.string(), label: z.string(), status: z.string() })).optional(),
});

const cabinListSchema = z.object({
  items: z.array(cabinSchema),
  ...listMetaSchema,
});

function isAccessDenied(error: unknown) {
  return error instanceof ApiClientError && error.status === 403;
}

function isSessionExpired(error: unknown) {
  return error instanceof ApiClientError && error.status === 401;
}

const statusStyles: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  UNDER_MAINTENANCE: "bg-amber-50 text-amber-700 ring-amber-200",
  BLOCKED: "bg-red-50 text-red-700 ring-red-200",
  INACTIVE: "bg-slate-100 text-slate-600 ring-slate-200",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ring-1 ${statusStyles[status] ?? statusStyles.INACTIVE}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

function paiseToRupees(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value / 100);
}

function defaultLocationPayload() {
  return {
    name: "New Location",
    code: `LOC-${Date.now().toString().slice(-4)}`,
    address: { line1: "Address line", city: "Jaipur", state: "Rajasthan", postalCode: "302001" },
    contactDetails: { phone: "+91-9000000000", email: "location@example.com" },
    businessHours: { timezone: "Asia/Kolkata", weekly: [] },
    gstConfiguration: { enabled: false },
    status: "ACTIVE",
    amenityIds: [],
  };
}

function defaultCabinPayload(locationId?: string, floorId?: string) {
  return {
    cabinNumber: `C-${Date.now().toString().slice(-3)}`,
    name: "New Cabin",
    locationId,
    floorId,
    capacity: 4,
    cabinType: "PRIVATE_OFFICE",
    areaSqFt: 220,
    fullCabinMonthlyPricePaise: 6000000,
    perSeatMonthlyPricePaise: 1500000,
    amenityIds: [],
    images: [],
    status: "ACTIVE",
  };
}

export function InventoryPage() {
  const auth = useAuth();
  const client = useQueryClient();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [selectedLocationId, setSelectedLocationId] = useState<string | undefined>();
  const [selectedCabinId, setSelectedCabinId] = useState<string | undefined>();
  const apiGetWithRefresh = async (path: string) => {
    if (!auth.accessToken) {
      throw new ApiClientError(401, "UNAUTHORIZED", "Authentication is required");
    }

    try {
      return await apiGet<unknown>(path, auth.accessToken);
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        const refreshedToken = await auth.refreshAccessToken();

        if (refreshedToken) {
          return apiGet<unknown>(path, refreshedToken);
        }
      }

      throw error;
    }
  };

  const locationsQuery = useQuery({
    queryKey: ["inventory-locations", query, status],
    enabled: auth.isReady && Boolean(auth.accessToken),
    queryFn: async () =>
      locationListSchema.parse(
        await apiGetWithRefresh(
          `/api/inventory/locations?q=${encodeURIComponent(query)}${status ? `&status=${status}` : ""}`,
        ),
      ),
  });
  const floorsQuery = useQuery({
    queryKey: ["inventory-floors", selectedLocationId],
    enabled: auth.isReady && Boolean(auth.accessToken),
    queryFn: async () =>
      floorListSchema.parse(
        await apiGetWithRefresh(
          `/api/inventory/floors${selectedLocationId ? `?locationId=${selectedLocationId}` : ""}`,
        ),
      ),
  });
  const cabinsQuery = useQuery({
    queryKey: ["inventory-cabins", selectedLocationId, status, query],
    enabled: auth.isReady && Boolean(auth.accessToken),
    queryFn: async () =>
      cabinListSchema.parse(
        await apiGetWithRefresh(
          `/api/inventory/cabins?q=${encodeURIComponent(query)}${selectedLocationId ? `&locationId=${selectedLocationId}` : ""}${status ? `&status=${status}` : ""}`,
        ),
      ),
  });
  const cabinDetailsQuery = useQuery({
    queryKey: ["inventory-cabin", selectedCabinId],
    enabled: auth.isReady && Boolean(auth.accessToken && selectedCabinId),
    queryFn: () =>
      apiGetWithRefresh(`/api/inventory/cabins/${selectedCabinId}`).then((data) =>
        cabinSchema.parse(data),
      ),
  });

  const selectedLocation = useMemo(
    () => locationsQuery.data?.items.find((location) => location.id === selectedLocationId),
    [locationsQuery.data?.items, selectedLocationId],
  );
  const firstFloor = floorsQuery.data?.items[0];
  const accessDenied =
    isAccessDenied(locationsQuery.error) ||
    isAccessDenied(floorsQuery.error) ||
    isAccessDenied(cabinsQuery.error);
  const sessionExpired =
    isSessionExpired(locationsQuery.error) ||
    isSessionExpired(floorsQuery.error) ||
    isSessionExpired(cabinsQuery.error);

  const createLocation = useMutation({
    mutationFn: () =>
      apiPost("/api/inventory/locations", defaultLocationPayload(), auth.accessToken ?? undefined),
    onSuccess: () => client.invalidateQueries({ queryKey: ["inventory-locations"] }),
  });
  const createCabin = useMutation({
    mutationFn: () =>
      apiPost(
        "/api/inventory/cabins",
        defaultCabinPayload(selectedLocationId, firstFloor?.id),
        auth.accessToken ?? undefined,
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ["inventory-cabins"] }),
  });

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <section className="flex flex-col gap-3 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-brand-700">Phase 3 inventory</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-950">
            Property and cabin management
          </h2>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="flex h-11 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm">
            <Search className="h-4 w-4 text-slate-500" />
            <input
              className="min-w-0 outline-none"
              placeholder="Search locations or cabins"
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
            <option value="ACTIVE">Active</option>
            <option value="UNDER_MAINTENANCE">Maintenance</option>
            <option value="BLOCKED">Blocked</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <section className="space-y-3">
          {accessDenied ? (
            <StatePanel
              tone="danger"
              title="Access denied"
              description="Your account does not have permission to read inventory. Ask an administrator to update your role, then sign in again."
            />
          ) : null}
          {sessionExpired ? (
            <StatePanel
              tone="danger"
              title="Session expired"
              description="Sign in again to continue managing inventory."
            />
          ) : null}
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-950">Locations</h3>
            <button
              type="button"
              className="inline-flex h-9 items-center gap-2 rounded-md bg-brand-700 px-3 text-sm font-semibold text-white"
              onClick={() => createLocation.mutate()}
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
          {locationsQuery.isLoading ? <StatePanel title="Loading locations" /> : null}
          {locationsQuery.isError ? (
            <StatePanel
              tone="danger"
              title="Locations unavailable"
              description={
                locationsQuery.error instanceof Error
                  ? locationsQuery.error.message
                  : "Inventory locations could not be loaded."
              }
            />
          ) : null}
          {locationsQuery.data?.items.length === 0 ? (
            <StatePanel title="No locations" description="Create the first location." />
          ) : null}
          {locationsQuery.data?.items.map((location) => (
            <button
              key={location.id}
              type="button"
              className={`w-full rounded-md border bg-white p-4 text-left shadow-sm ${
                selectedLocationId === location.id ? "border-brand-700" : "border-slate-200"
              }`}
              onClick={() => setSelectedLocationId(location.id)}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-950">{location.name}</p>
                  <p className="mt-1 text-sm text-slate-600">
                    {location.code} · {location.address.city}
                  </p>
                </div>
                <StatusBadge status={location.status} />
              </div>
            </button>
          ))}
        </section>

        <section className="space-y-5">
          <div className="grid gap-5 xl:grid-cols-2">
            <StatePanel
              title={selectedLocation?.name ?? "Location details"}
              description={
                selectedLocation
                  ? `${selectedLocation.address.city}, ${selectedLocation.address.state} ${selectedLocation.address.postalCode}`
                  : "Select a location to inspect floors and cabins."
              }
            >
              <div className="mt-2 flex flex-wrap gap-2">
                {floorsQuery.data?.items.map((floor) => (
                  <span
                    key={floor.id}
                    className="rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700"
                  >
                    {floor.name} · Level {floor.level}
                  </span>
                ))}
              </div>
            </StatePanel>

            <StatePanel
              title="Floor management"
              description="Floors and zones are operator-scoped inventory parents."
            >
              <div className="grid grid-cols-2 gap-2">
                {floorsQuery.data?.items.map((floor) => (
                  <div key={floor.id} className="rounded-md border border-slate-200 p-3">
                    <MapPinned className="h-4 w-4 text-brand-700" />
                    <p className="mt-2 text-sm font-semibold">{floor.name}</p>
                    <StatusBadge status={floor.status} />
                  </div>
                ))}
              </div>
            </StatePanel>
          </div>

          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-950">Cabin grid</h3>
            <button
              type="button"
              disabled={!selectedLocationId || !firstFloor}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-brand-700 px-3 text-sm font-semibold text-white disabled:bg-slate-300"
              onClick={() => createCabin.mutate()}
            >
              <Plus className="h-4 w-4" /> Cabin
            </button>
          </div>

          {cabinsQuery.isLoading ? <StatePanel title="Loading cabins" /> : null}
          {cabinsQuery.isError ? <StatePanel tone="danger" title="Cabins unavailable" /> : null}
          {cabinsQuery.data?.items.length === 0 ? (
            <StatePanel title="No cabins" description="Create a cabin to generate seats." />
          ) : null}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {cabinsQuery.data?.items.map((cabin) => (
              <button
                key={cabin.id}
                type="button"
                className="rounded-md border border-slate-200 bg-white p-4 text-left shadow-sm"
                onClick={() => setSelectedCabinId(cabin.id)}
              >
                <div className="flex items-start justify-between gap-3">
                  <Building2 className="h-5 w-5 text-brand-700" />
                  <StatusBadge status={cabin.status} />
                </div>
                <p className="mt-3 font-semibold text-slate-950">{cabin.cabinNumber}</p>
                <p className="text-sm text-slate-600">{cabin.name}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
                  <span>{cabin.capacity} seats</span>
                  <span>{paiseToRupees(cabin.perSeatMonthlyPricePaise)}/seat</span>
                </div>
              </button>
            ))}
          </div>

          <StatePanel
            title={cabinDetailsQuery.data?.name ?? "Cabin details"}
            description={
              cabinDetailsQuery.data
                ? `${cabinDetailsQuery.data.cabinNumber} · ${cabinDetailsQuery.data.capacity} seats · ${paiseToRupees(
                    cabinDetailsQuery.data.fullCabinMonthlyPricePaise,
                  )}/month`
                : "Select a cabin to view its generated seat layout."
            }
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {cabinDetailsQuery.data?.seats?.map((seat) => (
                <div
                  key={seat.id}
                  className="flex items-center gap-2 rounded-md border border-slate-200 p-3 text-sm"
                >
                  <Grid2X2 className="h-4 w-4 text-brand-700" />
                  <span>{seat.label}</span>
                </div>
              ))}
            </div>
          </StatePanel>
        </section>
      </div>
    </div>
  );
}
