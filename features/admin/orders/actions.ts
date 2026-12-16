"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logAdminAction } from "@/database/admin/audit";
import {
  OrderAdminError,
  completeMockRefund,
  decideReturn,
  getAdminOrder,
  openReturn,
  recordRefund,
  refundCheck,
  saveManualShipment,
} from "@/database/admin/orders";
import { TransitionRefusedError, transitionOrderStatus } from "@/database/orders";
import { formatINR } from "@/lib/money";
import { type OrderStatus } from "@/lib/order-status";
import { getPaymentProvider } from "@/services/payments";
import { manualNextStatuses } from "./format";
import { AdminForbiddenError, assertRole } from "../guard";
import type { AdminFormState } from "../products/actions";
import { parseRupees } from "../products/format";
import { idSchema } from "../products/schemas";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";

const GENERIC = "That didn't work. Please try again.";
const MESSAGES: Record<OrderAdminError["code"] | TransitionRefusedError["code"], string> = {
  forbidden: "Your account can't do this. Sign in again or ask an admin.",
  not_found: "This order no longer exists. Reload the page.",
  not_returnable: "Returns can only be opened on delivered orders.",
  returns_closed: "Online returns are closed until the store's return window is set.",
  window_closed: "The return window for this order has closed.",
  bad_items: "Choose at least one item and a quantity no larger than what was bought and not already returned.",
  already_open: "One of these items already has an open return.",
  reason_required: "Write a reason.",
  transition_not_allowed: "That step isn't possible from the order's current status. Reload the page.",
  payment_managed: "Payment steps are set by the payment provider, not by hand.",
  not_refundable: "Nothing on this order can be refunded now. Refunds are for paid orders that are cancelled or returned.",
  too_much: "That is more than is left to refund.",
  bad_returns: "Only received returns without a refund can be linked. Reload the page.",
  duplicate_refund: "That refund id has already been recorded.",
};

function refused(e: unknown, context: string): AdminFormState {
  if (e instanceof AdminForbiddenError) return { status: "error", message: MESSAGES.forbidden };
  if (e instanceof OrderAdminError || e instanceof TransitionRefusedError) return { status: "error", message: MESSAGES[e.code] };
  console.error(`[admin orders] ${context}`, e);
  return { status: "error", message: GENERIC };
}

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
};

function changed(orderId: string) {
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  sendQueuedEmailsSoon();
  revalidatePath("/admin");
}

const STATUS_DONE: Partial<Record<OrderStatus, string>> = {
  processing: "Marked as processing.",
  packed: "Marked as packed.",
  shipped: "Marked as shipped.",
  out_for_delivery: "Marked as out for delivery.",
  delivered: "Marked as delivered.",
  cancelled: "Order cancelled. Its stock is back on sale.",
};

/** Moves an order one fulfilment step, or cancels it (with a reason). */
export async function moveOrder(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const orderId = idSchema.safeParse(text(form, "order_id"));
  const to = text(form, "status") as OrderStatus;
  const note = text(form, "note").slice(0, 500);
  if (!orderId.success) return { status: "error", message: GENERIC };
  if (to === "cancelled" && note.length < 3) return { status: "error", message: "Write the reason for cancelling.", fields: { note: "Write the reason for cancelling." } };
  try {
    await assertRole("staff");
    const order = await getAdminOrder(orderId.data);
    if (!order) throw new OrderAdminError("not_found");
    if (!manualNextStatuses(order.status).includes(to)) throw new OrderAdminError("transition_not_allowed");
    await transitionOrderStatus(order.id, to, note || undefined);
    await logAdminAction("order.status", "order", order.id, { from: order.status, to, note: note || null });
  } catch (e) {
    return refused(e, "move");
  }
  changed(orderId.data);
  return { status: "saved", message: STATUS_DONE[to] ?? "Saved." };
}

const shipmentSchema = z.object({
  courier: z.string().trim().min(2, "Enter the courier's name.").max(60, "Keep the courier name to 60 characters."),
  awb: z.string().trim().regex(/^[A-Za-z0-9-]{4,40}$/, "Enter the tracking (AWB) number: 4 to 40 letters, numbers or hyphens."),
  tracking_url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https:\/\/\S+$/.test(v), "Use a full https:// link, or leave it empty.")
    .transform((v) => v || null),
  estimated_delivery: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Choose a date.")
    .transform((v) => v || null),
});

export async function saveTracking(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const orderId = idSchema.safeParse(text(form, "order_id"));
  if (!orderId.success) return { status: "error", message: GENERIC };
  const parsed = shipmentSchema.safeParse({ courier: text(form, "courier"), awb: text(form, "awb"), tracking_url: text(form, "tracking_url"), estimated_delivery: text(form, "estimated_delivery") });
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
    return { status: "error", message: "Check the highlighted fields.", fields };
  }
  try {
    await assertRole("staff");
    await saveManualShipment(orderId.data, parsed.data);
    await logAdminAction("shipment.save", "order", orderId.data, { courier: parsed.data.courier, awb: parsed.data.awb });
  } catch (e) {
    if (e instanceof OrderAdminError && e.code === "already_open") return { status: "error", message: "Another shipment already uses this tracking number.", fields: { awb: "Another shipment already uses this tracking number." } };
    return refused(e, "tracking");
  }
  changed(orderId.data);
  return { status: "saved", message: "Tracking saved. The customer sees it on their order." };
}

export async function openReturnForCustomer(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const orderId = idSchema.safeParse(text(form, "order_id"));
  if (!orderId.success) return { status: "error", message: GENERIC };
  const items = form
    .getAll("item")
    .filter((v): v is string => typeof v === "string" && idSchema.safeParse(v).success)
    .map((id) => ({ order_item_id: id, quantity: Number(text(form, `qty_${id}`) || "1") }));
  const reason = text(form, "reason");
  if (!items.length) return { status: "error", message: MESSAGES.bad_items };
  if (reason.length < 3) return { status: "error", message: MESSAGES.reason_required, fields: { reason: MESSAGES.reason_required } };
  try {
    await assertRole("staff");
    await openReturn(orderId.data, items, reason.slice(0, 1000));
  } catch (e) {
    return refused(e, "open return");
  }
  changed(orderId.data);
  return { status: "saved", message: `Return opened for ${items.length} ${items.length === 1 ? "item" : "items"}.` };
}

const DECISIONS = ["approved", "rejected", "received", "cancelled"] as const;
const DECIDED: Record<(typeof DECISIONS)[number], string> = {
  approved: "Return approved.",
  rejected: "Return not approved.",
  received: "Return received.",
  cancelled: "Return cancelled.",
};

export async function decideReturnAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const orderId = idSchema.safeParse(text(form, "order_id"));
  const returnId = idSchema.safeParse(text(form, "return_id"));
  const decision = z.enum(DECISIONS).safeParse(text(form, "decision"));
  const note = text(form, "note").slice(0, 500);
  if (!orderId.success || !returnId.success || !decision.success) return { status: "error", message: GENERIC };
  if (decision.data === "rejected" && note.length < 3) return { status: "error", message: "Write why it isn't approved; the customer sees this.", fields: { note: "Write why it isn't approved." } };
  try {
    await assertRole("staff");
    await decideReturn(returnId.data, decision.data, note, form.get("restock") === "on");
  } catch (e) {
    return refused(e, "decide return");
  }
  changed(orderId.data);
  return { status: "saved", message: DECIDED[decision.data] };
}

const REFUND_ID = /^rfnd_[A-Za-z0-9]{8,30}$/;

function readRefund(form: FormData) {
  const orderId = idSchema.safeParse(text(form, "order_id"));
  const amount = parseRupees(text(form, "amount"));
  const reason = text(form, "reason").slice(0, 500);
  const returnIds = form.getAll("return_id").filter((v): v is string => typeof v === "string" && idSchema.safeParse(v).success);
  return { orderId, amount, reason, returnIds };
}

/** Refunds through the payment provider (admins only). */
export async function refundOrder(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const { orderId, amount, reason, returnIds } = readRefund(form);
  if (!orderId.success) return { status: "error", message: GENERIC };
  if (amount == null || Number.isNaN(amount) || amount < 100) return { status: "error", message: "Enter the amount in rupees, at least ₹1.", fields: { amount: "Enter the amount in rupees, at least ₹1." } };
  if (reason.length < 3) return { status: "error", message: "Write the reason for the refund.", fields: { reason: "Write the reason for the refund." } };
  let refundId: string;
  let mock = false;
  try {
    await assertRole("admin");
    const check = await refundCheck(orderId.data);
    if (amount > check.refundable_paise) throw new OrderAdminError("too_much");
    if (!check.provider_payment_id) throw new OrderAdminError("not_refundable");
    const provider = getPaymentProvider();
    if (!provider || provider.name !== check.provider) {
      return { status: "error", message: `This order was paid with ${check.provider === "mock" ? "the test provider" : "Razorpay"}, which isn't connected here. Refund it in the provider's dashboard, then record it below.` };
    }
    mock = provider.name === "mock";
    const order = await getAdminOrder(orderId.data);
    ({ refundId } = await provider.refundPayment(check.provider_payment_id, amount, { order_number: order?.order_number ?? "", reason: reason.slice(0, 200) }));
    try {
      await recordRefund({ orderId: orderId.data, providerRefundId: refundId, amount, reason, returnIds, isMock: mock, recordedOnly: false });
    } catch (e) {
      console.error(`[admin orders] refund ${refundId} accepted by the provider but not recorded`, e);
      return { status: "error", message: `The provider accepted refund ${refundId} but it couldn't be saved here. Record it below with that id; don't refund again.` };
    }
    if (mock) await completeMockRefund(refundId);
  } catch (e) {
    return refused(e, "refund");
  }
  changed(orderId.data);
  return {
    status: "saved",
    message: mock ? `TEST/MOCK refund of ${formatINR(amount)} completed (no money moved).` : `Refund of ${formatINR(amount)} sent to Razorpay (${refundId}). It completes when Razorpay confirms it.`,
  };
}

/** Records a refund already made in the Razorpay Dashboard (admins only). */
export async function recordDashboardRefund(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const { orderId, amount, reason, returnIds } = readRefund(form);
  const refundId = text(form, "refund_id");
  if (!orderId.success) return { status: "error", message: GENERIC };
  if (!REFUND_ID.test(refundId)) return { status: "error", message: "Enter the Razorpay refund id, like rfnd_ABC123xyz.", fields: { refund_id: "Enter the Razorpay refund id, like rfnd_ABC123xyz." } };
  if (amount == null || Number.isNaN(amount) || amount < 100) return { status: "error", message: "Enter the amount in rupees, at least ₹1.", fields: { amount: "Enter the amount in rupees, at least ₹1." } };
  try {
    await assertRole("admin");
    await recordRefund({ orderId: orderId.data, providerRefundId: refundId, amount, reason: reason || "Refund made in the Razorpay Dashboard", returnIds, isMock: false, recordedOnly: true });
  } catch (e) {
    return refused(e, "record refund");
  }
  changed(orderId.data);
  return { status: "saved", message: `Refund ${refundId} recorded. It completes when Razorpay confirms it.` };
}
