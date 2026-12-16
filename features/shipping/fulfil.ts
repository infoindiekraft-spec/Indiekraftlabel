import "server-only";
import {
  applyTracking,
  claimCourierShipment,
  getCourierShipment,
  getLiveCourierShipment,
  getOrderForShipping,
  releaseClaim,
  ShipmentStateError,
  updateCourierShipment,
  type CourierShipment,
} from "@/database/shipping";
import type { OrderStatus } from "@/lib/order-status";
import { getShipping, ShippingError, type ShippingFailure, type ShippingSetup } from "@/services/shipping";

/*
 * Booking a courier for an order, step by step: create the provider order, assign an AWB, request
 * pickup, then read tracking. Each finished step is saved before the next starts, so a failure
 * (wallet empty, courier refused, provider down) leaves the shipment where it stopped and the same
 * call carries on from there. Nothing is ever booked twice: steps that already have their result
 * are skipped, and provider writes are not retried automatically.
 */

/** Orders that can be handed to a courier. */
export const SHIPPABLE: readonly OrderStatus[] = ["confirmed", "processing", "packed"];

export type FulfilFailure = ShippingFailure | "not_found" | "not_shippable" | "already_open" | "provider_changed" | "not_cancellable";

export class FulfilError extends Error {
  constructor(
    readonly reason: FulfilFailure,
    readonly shipment: CourierShipment | null = null,
  ) {
    super(reason);
    this.name = "FulfilError";
  }
}

/** What staff read when a step fails. Provider text never appears (it can hold customer data). */
export const FAILURE_TEXT: Record<FulfilFailure, string> = {
  not_configured: "No shipping provider is connected. Add the Shiprocket settings (docs/SHIPPING_SETUP.md), or use manual tracking.",
  auth: "Shiprocket refused the API user. Check SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD.",
  rate_limited: "Shiprocket asked us to slow down. Try again in a minute.",
  rejected: "Shiprocket refused this step. Check the order in Shiprocket (address, phone, pickup location, wallet balance), then try again.",
  not_found: "The shipping provider doesn't know this shipment.",
  unavailable: "The shipping provider didn't answer. Try again in a minute.",
  not_shippable: "Only confirmed, processing or packed orders can be shipped.",
  already_open: "This order already has a courier shipment.",
  provider_changed: "This shipment was made with another shipping provider than the one now connected. Continue it in that provider's panel, or cancel it here.",
  not_cancellable: "The parcel has already been picked up, so it can't be cancelled here. Contact the courier.",
};

function reasonOf(e: unknown): FulfilFailure {
  if (e instanceof FulfilError) return e.reason;
  if (e instanceof ShippingError) return e.reason;
  if (e instanceof ShipmentStateError) return e.code;
  throw e;
}

/** Books (or carries on booking) a courier for an order. */
export async function shipOrder(orderId: string, setup: ShippingSetup | null = getShipping()): Promise<CourierShipment> {
  if (!setup) throw new FulfilError("not_configured");
  const order = await getOrderForShipping(orderId);
  if (!order) throw new FulfilError("not_found");
  let shipment = await getLiveCourierShipment(orderId);
  if (!shipment) {
    if (!SHIPPABLE.includes(order.status)) throw new FulfilError("not_shippable");
    try {
      shipment = await claimCourierShipment(orderId, setup.provider.name, setup.provider.isMock);
    } catch (e) {
      throw new FulfilError(reasonOf(e));
    }
  }
  if (shipment.provider !== setup.provider.name) throw new FulfilError("provider_changed", shipment);
  const { provider } = setup;

  // 1. Provider order and shipment.
  if (!shipment.provider_shipment_id) {
    const address = order.shipping_address as Record<string, string | null>;
    const units = order.order_items.reduce((n, i) => n + i.quantity, 0);
    try {
      const created = await provider.createShipment({
        orderNumber: order.order_number,
        orderedAt: new Date(order.created_at),
        address: {
          name: String(address.name ?? ""),
          phone: String(address.phone ?? order.phone),
          email: order.email,
          line1: String(address.line1 ?? ""),
          line2: [address.line2, address.landmark].filter(Boolean).join(", ") || null,
          city: String(address.city ?? ""),
          state: String(address.state ?? ""),
          pincode: String(address.pincode ?? ""),
        },
        items: order.order_items.map((i) => ({ sku: i.sku, name: i.product_name, units: i.quantity, unitPrice: i.unit_price_paise })),
        paymentMethod: "prepaid",
        subTotal: order.subtotal_paise - order.discount_paise,
        discount: order.discount_paise,
        shippingCharged: order.shipping_paise,
        parcel: setup.parcelFor(units),
      });
      await updateCourierShipment(shipment.id, { provider_shipment_id: created.providerShipmentId, status: "created", attention: null });
      shipment = { ...shipment, provider_shipment_id: created.providerShipmentId, status: "created", attention: null };
    } catch (e) {
      const reason = reasonOf(e);
      // Nothing reached the provider's books that we know of: free the order for another try.
      await releaseClaim(shipment.id);
      throw new FulfilError(reason);
    }
  }

  // 2. Courier and AWB (the provider's recommended courier).
  if (!shipment.awb) {
    try {
      const awb = await provider.assignAwb(shipment.provider_shipment_id!);
      await updateCourierShipment(shipment.id, { awb: awb.awb, courier: awb.courierName, attention: null });
      shipment = { ...shipment, awb: awb.awb, courier: awb.courierName, attention: null };
    } catch (e) {
      throw await stopped(shipment, reasonOf(e), "Courier not assigned yet");
    }
  }

  // 3. Pickup.
  if (shipment.status === "pending" || shipment.status === "created") {
    try {
      const pickup = await provider.requestPickup(shipment.provider_shipment_id!);
      await updateCourierShipment(shipment.id, { status: "pickup_scheduled", pickup_date: pickup.pickupDate, attention: null });
      shipment = { ...shipment, status: "pickup_scheduled", pickup_date: pickup.pickupDate, attention: null };
    } catch (e) {
      throw await stopped(shipment, reasonOf(e), "Pickup not requested yet");
    }
  }

  // 4. First tracking read; a failure here is fine, the sync tries again later.
  await syncShipment(shipment, setup).catch(() => undefined);
  return (await getCourierShipment(shipment.id)) ?? shipment;
}

async function stopped(shipment: CourierShipment, reason: FulfilFailure, step: string) {
  const attention = `${step}. ${FAILURE_TEXT[reason]}`.slice(0, 300);
  await updateCourierShipment(shipment.id, { attention });
  return new FulfilError(reason, { ...shipment, attention });
}

/** Reads tracking for one shipment and applies it. */
export async function syncShipment(shipment: CourierShipment, setup: ShippingSetup | null = getShipping()) {
  if (!setup) throw new FulfilError("not_configured");
  if (shipment.provider !== setup.provider.name) throw new FulfilError("provider_changed", shipment);
  if (!shipment.awb) return shipment.status;
  const tracking = await setup.provider.track(shipment.awb);
  return applyTracking(shipment.id, tracking);
}

/** Cancels a courier shipment that has not been picked up. The order itself is not changed. */
export async function cancelShipment(shipmentId: string, setup: ShippingSetup | null = getShipping()): Promise<{ cancelledWithProvider: boolean }> {
  const shipment = await getCourierShipment(shipmentId);
  if (!shipment || shipment.status === "cancelled") throw new FulfilError("not_found");
  if (!["pending", "created", "pickup_scheduled"].includes(shipment.status)) throw new FulfilError("not_cancellable", shipment);
  let cancelledWithProvider = false;
  if (shipment.awb) {
    if (!setup) throw new FulfilError("not_configured");
    if (shipment.provider !== setup.provider.name) throw new FulfilError("provider_changed", shipment);
    try {
      await setup.provider.cancel(shipment.awb);
      cancelledWithProvider = true;
    } catch (e) {
      throw new FulfilError(reasonOf(e), shipment);
    }
  }
  await updateCourierShipment(shipment.id, {
    status: "cancelled",
    attention: shipment.provider_shipment_id && !cancelledWithProvider ? "Cancelled here before an AWB was assigned. Cancel the order in the provider's panel too." : null,
  });
  return { cancelledWithProvider };
}
