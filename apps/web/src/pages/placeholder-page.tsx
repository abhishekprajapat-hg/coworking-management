import { StatePanel } from "@the-office-on-rent/ui";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../services/api-client.js";

type PlaceholderPageProps = {
  title: string;
  description: string;
};

type HealthPayload = {
  status: "ok";
  service: string;
  timestamp: string;
};

export function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  const healthQuery = useQuery({
    queryKey: ["api-health"],
    queryFn: () => apiGet<HealthPayload>("/health"),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="border-b border-slate-200 pb-5">
        <p className="text-sm font-medium text-brand-700">Phase 1 foundation</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">{title}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{description}</p>
      </section>

      {healthQuery.isLoading ? (
        <StatePanel
          title="Checking API status"
          description="Loading the backend health endpoint."
        />
      ) : null}

      {healthQuery.isError ? (
        <StatePanel
          tone="danger"
          title="API health unavailable"
          description="The shell is running, but the API health check could not be reached."
        />
      ) : null}

      {healthQuery.data ? (
        <StatePanel
          title="Foundation ready"
          description={`Connected to ${healthQuery.data.service}. Last checked ${new Date(
            healthQuery.data.timestamp,
          ).toLocaleString()}.`}
        />
      ) : null}

      <StatePanel
        title="No production data yet"
        description="Business records are intentionally empty until authentication and operator-owned modules are added."
      />
    </div>
  );
}
