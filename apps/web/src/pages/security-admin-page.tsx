import { StatePanel } from "@the-office-on-rent/ui";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/auth-context.js";
import { apiGet } from "../services/api-client.js";

type AdminSummary = {
  users: Array<{ id: string; email: string; name: string; status: string }>;
  roles: Array<{ name: string; permissions: string[] }>;
  permissions: Array<{ key: string; description: string }>;
};

export function SecurityAdminPage({ view }: { view: "users" | "roles" | "permissions" }) {
  const auth = useAuth();
  const query = useQuery({
    queryKey: ["admin-security"],
    queryFn: () => apiGet<AdminSummary>("/api/admin/security", auth.accessToken ?? undefined),
  });

  if (query.isLoading) {
    return <StatePanel title="Loading security settings" />;
  }

  if (query.isError) {
    return (
      <StatePanel
        tone="danger"
        title="Security settings unavailable"
        description={query.error instanceof Error ? query.error.message : "Request failed"}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <section className="border-b border-slate-200 pb-5">
        <p className="text-sm font-medium text-brand-700">Administration</p>
        <h2 className="mt-2 text-2xl font-semibold capitalize text-slate-950">{view}</h2>
      </section>
      {view === "users"
        ? query.data?.users.map((user) => (
            <StatePanel
              key={user.id}
              title={user.name}
              description={`${user.email} · ${user.status}`}
            />
          ))
        : null}
      {view === "roles"
        ? query.data?.roles.map((role) => (
            <StatePanel
              key={role.name}
              title={role.name}
              description={role.permissions.join(", ")}
            />
          ))
        : null}
      {view === "permissions"
        ? query.data?.permissions.map((permission) => (
            <StatePanel
              key={permission.key}
              title={permission.key}
              description={permission.description}
            />
          ))
        : null}
    </div>
  );
}
