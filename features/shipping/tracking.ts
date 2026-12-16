import "server-only";
import { getOrderTracking } from "@/database/shipping";
import type { OrderStatus, ShipmentStatus } from "@/lib/order-status";

/** Tracking as customers see it (plain data, safe to send to the browser). */
export type TrackingData = {
  orderNumber: string;
  orderStatus: OrderStatus;
  shipments: {
    status: ShipmentStatus;
    courier: string | null;
    awb: string | null;
    /** The courier's own tracking page. Never for TEST/MOCK shipments. */
    trackingUrl: string | null;
    estimatedDelivery: string | null;
    deliveredAt: string | null;
    isMock: boolean;
    events: { at: string; text: string; location: string | null }[];
  }[];
};

/** Call only after checking the visitor may see this order. */
export async function trackingFor(order: { id: string; order_number: string; status: OrderStatus }): Promise<TrackingData> {
  const shipments = await getOrderTracking(order.id);
  return {
    orderNumber: order.order_number,
    orderStatus: order.status,
    shipments: shipments.map((s) => ({
      status: s.status,
      courier: s.courier,
      awb: s.awb,
      trackingUrl: s.tracking_url && !s.is_mock ? s.tracking_url : null,
      estimatedDelivery: s.status === "delivered" ? null : s.estimated_delivery,
      deliveredAt: s.delivered_at,
      isMock: s.is_mock,
      events: s.events.slice(0, 30).map((e) => ({ at: e.occurred_at, text: e.description ?? e.status, location: e.location })),
    })),
  };
}
