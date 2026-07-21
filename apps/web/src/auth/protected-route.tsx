import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./auth-context.js";

export function ProtectedRoute() {
  const auth = useAuth();
  const location = useLocation();

  if (!auth.isReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
        Restoring secure session
      </div>
    );
  }

  if (!auth.isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
