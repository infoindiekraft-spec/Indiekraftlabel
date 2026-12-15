import { formatINR } from "@/lib/money";

/*
 * Coupon values as the admin types and reads them. Percent coupons are stored in basis
 * points (1000 = 10%), fixed ones in paise. Dates are typed in India time (UTC+05:30, no
 * daylight saving) and stored as timestamps.
 */

/** "12.5" -> 1250 basis points; NaN when not a percentage from 0.01 to 100 with at most 2 decimals. */
export function parsePercent(input: string): number {
  const v = input.trim().replace(/%$/, "").trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(v)) return Number.NaN;
  const bp = Math.round(Number(v) * 100);
  return bp >= 1 && bp <= 10000 ? bp : Number.NaN;
}

export function percentText(basisPoints: number): string {
  return String(basisPoints / 100);
}

const IST_OFFSET_MS = 330 * 60 * 1000;

/** "2026-12-20T10:00" typed in India time -> ISO timestamp; "" -> null; NaN-date -> undefined. */
export function parseIstInput(input: string): string | null | undefined {
  const v = input.trim();
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return undefined;
  const [, y, mo, d, h, mi] = m.map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi) - IST_OFFSET_MS;
  const check = new Date(utc + IST_OFFSET_MS);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59) return undefined;
  return new Date(utc).toISOString();
}

/** ISO timestamp -> "2026-12-20T10:00" in India time, for a datetime-local input. */
export function istInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = new Date(new Date(iso).getTime() + IST_OFFSET_MS);
  return t.toISOString().slice(0, 16);
}

const istDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const istText = (iso: string) => istDate.format(new Date(iso));

export type CouponLike = {
  discount_type: "percent" | "fixed";
  value: number;
  max_discount_paise: number | null;
  min_cart_paise: number;
  starts_at: string | null;
  expires_at: string | null;
  usage_limit_total: number | null;
  usage_limit_per_customer: number | null;
  is_active: boolean;
};

export function discountText(c: Pick<CouponLike, "discount_type" | "value" | "max_discount_paise">): string {
  if (c.discount_type === "fixed") return `${formatINR(c.value)} off`;
  return `${percentText(c.value)}% off${c.max_discount_paise ? ` (up to ${formatINR(c.max_discount_paise)})` : ""}`;
}

export function conditionsText(c: CouponLike): string[] {
  const out: string[] = [];
  if (c.min_cart_paise > 0) out.push(`Orders from ${formatINR(c.min_cart_paise)}`);
  if (c.usage_limit_total) out.push(`${c.usage_limit_total} uses in total`);
  if (c.usage_limit_per_customer) out.push(`${c.usage_limit_per_customer} per customer`);
  return out;
}

export type CouponState = "off" | "scheduled" | "expired" | "used_up" | "live";
export const COUPON_STATE_TEXT: Record<CouponState, string> = {
  off: "Switched off",
  scheduled: "Scheduled",
  expired: "Expired",
  used_up: "Used up",
  live: "Live",
};

/** Whether customers can use the coupon now, the same order of checks as checkout. */
export function couponState(c: CouponLike, uses: number, now = new Date()): CouponState {
  if (!c.is_active) return "off";
  if (c.starts_at && new Date(c.starts_at) > now) return "scheduled";
  if (c.expires_at && new Date(c.expires_at) <= now) return "expired";
  if (c.usage_limit_total && uses >= c.usage_limit_total) return "used_up";
  return "live";
}
