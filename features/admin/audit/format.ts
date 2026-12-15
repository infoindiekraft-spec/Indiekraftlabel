/*
 * Pure helpers for the audit log page (unit-tested).
 */

export const AUDIT_ENTITIES = {
  product: "Products",
  variant: "Sizes",
  inventory: "Stock",
  image: "Photos",
  collection: "Collections",
  coupon: "Coupons",
  order: "Orders",
  return: "Returns",
  content: "Content",
  settings: "Settings",
  user: "Team",
} as const;
export type AuditEntity = keyof typeof AUDIT_ENTITIES;
export const isAuditEntity = (v: string): v is AuditEntity => v in AUDIT_ENTITIES;

const UUID = /^[0-9a-f-]{36}$/;

/** Where an entry's subject can be opened in the admin, if anywhere. */
export function auditHref(entity: string, entityId: string | null, diff: unknown): string | null {
  const id = entityId ?? "";
  switch (entity) {
    case "product":
      return UUID.test(id) ? `/admin/products/${id}` : null;
    case "collection":
      return UUID.test(id) ? `/admin/collections/${id}` : null;
    case "coupon":
      return UUID.test(id) ? `/admin/coupons/${id}` : null;
    case "order":
      return UUID.test(id) ? `/admin/orders/${id}` : null;
    case "return": {
      const orderId = diff && typeof diff === "object" && "order_id" in diff ? String((diff as { order_id: unknown }).order_id) : "";
      return UUID.test(orderId) ? `/admin/orders/${orderId}` : null;
    }
    case "content":
      return /^[a-z0-9_]+$/.test(id) ? `/admin/content/${id}` : null;
    case "settings":
      return "/admin/settings";
    case "user":
      return UUID.test(id) ? `/admin/customers/${id}` : null;
    default:
      return null;
  }
}

/** A stored value as short readable text. */
export function valueText(value: unknown, max = 80): string {
  if (value === null || value === undefined || value === "") return "empty";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * The entry's details as lines: "field: old → new" for changes (stored as [old, new]),
 * "field: value" otherwise.
 */
export function diffLines(diff: unknown): string[] {
  if (diff === null || diff === undefined) return [];
  if (typeof diff !== "object" || Array.isArray(diff)) return [valueText(diff)];
  return Object.entries(diff as Record<string, unknown>).map(([key, value]) => {
    const label = key.replaceAll("_", " ");
    if (Array.isArray(value) && value.length === 2) return `${label}: ${valueText(value[0])} → ${valueText(value[1])}`;
    return `${label}: ${valueText(value)}`;
  });
}
