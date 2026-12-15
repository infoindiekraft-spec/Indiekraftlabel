import "server-only";
import * as repo from "@/database/payments";
import { reconcileProviderOrder } from "./settle";

/**
 * Safety net behind the browser callback and the webhook: asks the provider about every
 * recent payment still not settled, and releases expired reservations. Run on a schedule
 * (see /api/cron/reconcile-payments) and safe to run at any time.
 */
export async function reconcilePayments(): Promise<{ checked: number; paid: number; failed: number; errors: number; released: number }> {
  const result = { checked: 0, paid: 0, failed: 0, errors: 0, released: 0 };
  for (const row of await repo.paymentsToReconcile()) {
    result.checked++;
    try {
      const outcome = await reconcileProviderOrder(row.providerOrderId);
      if (outcome === "paid") result.paid++;
      if (outcome === "failed") result.failed++;
    } catch (e) {
      result.errors++;
      console.error("[reconcile] order failed", { orderNumber: row.orderNumber, error: e instanceof Error ? e.message : e });
    }
  }
  result.released = await repo.releaseExpiredReservations();
  return result;
}
