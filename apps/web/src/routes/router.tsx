import { createBrowserRouter, Navigate } from "react-router-dom";
import { ProtectedRoute } from "../auth/protected-route.js";
import { AppShell } from "../shell/app-shell.js";
import { AuthLayout } from "../shell/auth-layout.js";
import { AuthFlowPage } from "../pages/auth-flow-page.js";
import { PlaceholderPage } from "../pages/placeholder-page.js";
import { LoginPage } from "../pages/login-page.js";
import { SecurityAdminPage } from "../pages/security-admin-page.js";
import { InventoryPage } from "../pages/inventory-page.js";
import { TenantDirectoryPage } from "../pages/tenant-directory-page.js";
import { KycPage } from "../pages/kyc-page.js";
import { CommercialPage } from "../pages/commercial-page.js";
import { AgreementsPage } from "../pages/agreements-page.js";
import { BillingPage } from "../pages/billing-page.js";
import { NotificationsAdminPage } from "../pages/notifications-admin-page.js";
import { OperationsPage } from "../pages/operations-page.js";
import { ReportsPage } from "../pages/reports-page.js";
import { TenantPortalPage } from "../pages/tenant-portal-page.js";

export const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      {
        path: "login",
        element: <LoginPage />,
      },
      {
        path: "forgot-password",
        element: <AuthFlowPage mode="forgot" />,
      },
      {
        path: "reset-password",
        element: <AuthFlowPage mode="reset" />,
      },
      {
        path: "invitation",
        element: <AuthFlowPage mode="invitation" />,
      },
    ],
  },
  {
    element: <AppShell />,
    children: [
      {
        element: <ProtectedRoute />,
        children: [
          {
            index: true,
            element: (
              <PlaceholderPage
                title="Admin dashboard"
                description="Operational overview placeholder for future admin analytics."
              />
            ),
          },
          {
            path: "locations",
            element: <InventoryPage />,
          },
          {
            path: "cabins",
            element: <InventoryPage />,
          },
          {
            path: "tenants",
            element: <TenantDirectoryPage />,
          },
          {
            path: "kyc",
            element: <KycPage mode="tenant" />,
          },
          {
            path: "commercial",
            element: <CommercialPage />,
          },
          {
            path: "agreements",
            element: <AgreementsPage mode="admin" />,
          },
          {
            path: "billing",
            element: <BillingPage />,
          },
          {
            path: "notifications",
            element: <NotificationsAdminPage />,
          },
          {
            path: "operations",
            element: <OperationsPage mode="admin" />,
          },
          {
            path: "reports",
            element: <ReportsPage />,
          },
          {
            path: "reception",
            element: <OperationsPage mode="reception" />,
          },
          {
            path: "settings",
            element: (
              <PlaceholderPage
                title="Settings"
                description="Workspace and operator configuration extension point."
              />
            ),
          },
          { path: "admin/users", element: <SecurityAdminPage view="users" /> },
          { path: "admin/roles", element: <SecurityAdminPage view="roles" /> },
          { path: "admin/permissions", element: <SecurityAdminPage view="permissions" /> },
          { path: "admin/kyc", element: <KycPage mode="admin" /> },
          { path: "tenant", element: <TenantPortalPage view="dashboard" /> },
          { path: "tenant/space", element: <TenantPortalPage view="space" /> },
          { path: "tenant/members", element: <TenantPortalPage view="members" /> },
          { path: "tenant/kyc", element: <TenantPortalPage view="kyc" /> },
          { path: "tenant/agreements", element: <AgreementsPage mode="tenant" /> },
          { path: "tenant/invoices", element: <TenantPortalPage view="invoices" /> },
          { path: "tenant/payments", element: <TenantPortalPage view="payments" /> },
          { path: "tenant/deposit", element: <TenantPortalPage view="deposit" /> },
          { path: "tenant/documents", element: <TenantPortalPage view="documents" /> },
          { path: "tenant/profile", element: <TenantPortalPage view="profile" /> },
          { path: "tenant/notifications", element: <TenantPortalPage view="notifications" /> },
          { path: "tenant/operations", element: <OperationsPage mode="tenant" /> },
        ],
      },
      {
        path: "*",
        element: <Navigate to="/" replace />,
      },
    ],
  },
]);
