import "server-only";
import { getOrderView, type OrderView } from "@/database/orders";
import { canAccessOrder } from "./access";

const ORDER_NUMBER = /^IK-\d{4}-\d{6}$/;

/** The order named in a page's ?order= parameter, if this visitor may see it. */
export async function loadAccessibleOrder(orderParam: unknown): Promise<OrderView | null> {
  if (typeof orderParam !== "string" || !ORDER_NUMBER.test(orderParam)) return null;
  const order = await getOrderView(orderParam);
  if (!order) return null;
  const ok = await canAccessOrder({ orderNumber: order.order_number, userId: order.user_id, accessTokenHash: order.access_token_hash });
  return ok ? order : null;
}
