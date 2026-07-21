import { Outlet } from "react-router-dom";

export function AuthLayout() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">
              The Office on Rent
            </p>
            <p className="text-xs text-slate-500">Management console</p>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <Outlet />
        </div>
      </div>
    </main>
  );
}
