import {
  Building2,
  CreditCard,
  LayoutDashboard,
  LogIn,
  MapPinned,
  Settings,
  ShieldCheck,
  Users,
  FileCheck2,
  FileText,
  FileSignature,
  Home,
  Bell,
  ReceiptText,
  Wrench,
  DoorOpen,
  BarChart3,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type NavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
};

export const navItems: NavItem[] = [
  { label: "Admin dashboard", path: "/", icon: LayoutDashboard },
  { label: "Locations", path: "/locations", icon: MapPinned },
  { label: "Cabins", path: "/cabins", icon: Building2 },
  { label: "Tenants", path: "/tenants", icon: Users },
  { label: "KYC", path: "/kyc", icon: FileCheck2 },
  { label: "KYC Review", path: "/admin/kyc", icon: ShieldCheck },
  { label: "Quotations", path: "/commercial", icon: FileText },
  { label: "Agreements", path: "/agreements", icon: FileSignature },
  { label: "Billing", path: "/billing", icon: CreditCard },
  { label: "Notifications", path: "/notifications", icon: Bell },
  { label: "Operations", path: "/operations", icon: Wrench },
  { label: "Reception", path: "/reception", icon: DoorOpen },
  { label: "Reports", path: "/reports", icon: BarChart3 },
  { label: "Tenant Portal", path: "/tenant", icon: Home },
  { label: "Tenant Invoices", path: "/tenant/invoices", icon: ReceiptText },
  { label: "Tenant Preferences", path: "/tenant/notifications", icon: Bell },
  { label: "Tenant Operations", path: "/tenant/operations", icon: Wrench },
  { label: "Users", path: "/admin/users", icon: Users },
  { label: "Roles", path: "/admin/roles", icon: ShieldCheck },
  { label: "Permissions", path: "/admin/permissions", icon: ShieldCheck },
  { label: "Settings", path: "/settings", icon: Settings },
  { label: "Login", path: "/login", icon: LogIn },
];
