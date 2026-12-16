"use server";

import { revalidatePath } from "next/cache";
import { logAdminAction } from "@/database/admin/audit";
import { getCourierShipment } from "@/database/shipping";
import { cancelShipment, FAILURE_TEXT, FulfilError, shipOrder, syncShipment } from "@/features/shipping/fulfil";
import { ShippingError } from "@/services/shipping";
import { AdminForbiddenError, assertRole } from "../guard";
import type { AdminFormState } from "../products/actions";
import { idSchema } from "../products/schemas";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";

const GENERIC = "That didn't work. Please try again.";

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
};

function refused(e: unknown, context: string): AdminFormState {
  if (e instanceof AdminForbiddenError) return { status: "error", message: "Your account can't do this. Sign in again or ask an admin." };
  if (e instanceof FulfilError || e instanceof ShippingError) return { status: "error", message: FAILURE_TEXT[e.reason] };
  console.error(`[admin shipping] ${context}`, e instanceof Error ? e.message : e);
  return { status: "error", message: GENERIC };
}

function changed(orderId: string) {
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  sendQueuedEmailsSoon();
}

/** Books a courier for the order, or carries on where an earlier attempt stopped. */
export async function bookCourier(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const orderId = idSchema.safeParse(text(form, "order_id"));
  if (!orderId.success) return { status: "error", message: GENERIC };
  try {
    await assertRole("staff");
    const shipment = await shipOrder(orderId.data);
    await logAdminAction("shipment.book", "order", orderId.data, { provider: shipment.provider, awb: shipment.awb, courier: shipment.courier });
    changed(orderId.data);
    return {
      status: "saved",
      message: shipment.awb ? `Courier booked: ${shipment.courier ?? "courier"}, AWB ${shipment.awb}. Pickup requested.` : "Shipment created.",
    };
  } catch (e) {
    // A step that stopped part-way has saved what it reached; show it.
    changed(orderId.data);
    return refused(e, "book");
  }
}

/** Reads the latest tracking from the provider now. */
export async function refreshShipment(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const shipmentId = idSchema.safeParse(text(form, "shipment_id"));
  if (!shipmentId.success) return { status: "error", message: GENERIC };
  try {
    await assertRole("staff");
    const shipment = await getCourierShipment(shipmentId.data);
    if (!shipment) return { status: "error", message: FAILURE_TEXT.not_found };
    await syncShipment(shipment);
    changed(shipment.order_id);
    return { status: "saved", message: "Tracking refreshed." };
  } catch (e) {
    return refused(e, "refresh");
  }
}

/** Cancels a shipment before pickup. The order stays as it is. */
export async function cancelCourierShipment(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const shipmentId = idSchema.safeParse(text(form, "shipment_id"));
  if (!shipmentId.success) return { status: "error", message: GENERIC };
  try {
    await assertRole("staff");
    const shipment = await getCourierShipment(shipmentId.data);
    if (!shipment) return { status: "error", message: FAILURE_TEXT.not_found };
    const result = await cancelShipment(shipment.id);
    await logAdminAction("shipment.cancel", "order", shipment.order_id, { awb: shipment.awb, provider: shipment.provider });
    changed(shipment.order_id);
    return {
      status: "saved",
      message: result.cancelledWithProvider ? "Shipment cancelled with the courier. You can book again." : "Shipment cancelled here. You can book again.",
    };
  } catch (e) {
    return refused(e, "cancel");
  }
}
