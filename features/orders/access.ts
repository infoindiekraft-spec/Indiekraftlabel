import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { setOrderAccessTokenHash } from "@/database/payments";
import { getCurrentUser } from "@/features/auth/session";

/*
 * Who may pay for or view an order: its signed-in owner, or the browser that placed it
 * (an httpOnly cookie holding a random token; only its SHA-256 is stored on the order).
 * Guests therefore need no account, and order numbers alone grant nothing.
 */

const cookieName = (orderNumber: string) => `ik_ord_${orderNumber.replace(/[^A-Za-z0-9-]/g, "")}`;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function issueOrderAccess(orderId: string, orderNumber: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await setOrderAccessTokenHash(orderId, hash(token));
  (await cookies()).set(cookieName(orderNumber), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function canAccessOrder(order: { orderNumber: string; userId: string | null; accessTokenHash: string | null }): Promise<boolean> {
  const user = await getCurrentUser();
  if (user && order.userId === user.id) return true;
  const token = (await cookies()).get(cookieName(order.orderNumber))?.value;
  if (!token || !order.accessTokenHash) return false;
  const a = Buffer.from(hash(token), "hex");
  const b = Buffer.from(order.accessTokenHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
