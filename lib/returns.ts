/*
 * Pure return helpers shared by the account and admin order pages (unit-tested).
 */

type ReturnLike = { order_item_id: string; quantity: number; status: string };

/** Quantity of each order item already in a return that is not rejected or cancelled. */
export function returnedQuantities(returns: readonly ReturnLike[]): Map<string, number> {
  const taken = new Map<string, number>();
  for (const r of returns) {
    if (r.status === "rejected" || r.status === "cancelled") continue;
    taken.set(r.order_item_id, (taken.get(r.order_item_id) ?? 0) + r.quantity);
  }
  return taken;
}

/** When the order was last marked delivered, from its status history. */
export function deliveredAt(history: readonly { to_status: string; created_at: string }[]): string | null {
  return history.filter((h) => h.to_status === "delivered").map((h) => h.created_at).sort().at(-1) ?? null;
}

/**
 * The last moment a customer can ask for a return online: delivery plus the window, or null
 * when there is no window (policy not set) or the order has no delivery yet. The database
 * applies the same rule (request_return).
 */
export function returnDeadline(delivered: string | null, windowDays: number | null): Date | null {
  if (!delivered || !windowDays) return null;
  return new Date(new Date(delivered).getTime() + windowDays * 24 * 60 * 60 * 1000);
}

/** Whether online return requests are still open (a deadline exists and has not passed). */
export function returnWindowOpen(deadline: Date | null, now: Date = new Date()): boolean {
  return deadline != null && deadline.getTime() > now.getTime();
}
