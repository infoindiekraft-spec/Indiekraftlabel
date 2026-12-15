import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];

export type AdminSection = {
  href: string;
  label: string;
  /** Lowest role that may open it. Every page and action checks this again on the server. */
  role: AppRole;
};

/**
 * Admin sections, in navigation order. A section is listed here only once its page exists,
 * so the navigation never shows a dead link.
 */
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  { href: "/admin", label: "Overview", role: "staff" },
  { href: "/admin/orders", label: "Orders", role: "staff" },
  { href: "/admin/customers", label: "Customers", role: "staff" },
  { href: "/admin/support", label: "Support", role: "staff" },
  { href: "/admin/products", label: "Products", role: "staff" },
  { href: "/admin/collections", label: "Collections", role: "staff" },
  { href: "/admin/inventory", label: "Inventory", role: "staff" },
  { href: "/admin/coupons", label: "Coupons", role: "staff" },
  { href: "/admin/content", label: "Content", role: "admin" },
  { href: "/admin/settings", label: "Settings", role: "admin" },
  { href: "/admin/audit", label: "Audit log", role: "admin" },
];

/** admin can do everything staff can. */
export function roleAllows(roles: readonly AppRole[], needed: AppRole): boolean {
  return needed === "staff" ? roles.includes("staff") || roles.includes("admin") : roles.includes("admin");
}

export function sectionsFor(roles: readonly AppRole[]): AdminSection[] {
  return ADMIN_SECTIONS.filter((s) => roleAllows(roles, s.role));
}
