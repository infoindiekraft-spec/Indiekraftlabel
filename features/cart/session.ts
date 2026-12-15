import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import * as repo from "@/database/cart";
import { getCurrentUser } from "@/features/auth/session";
import { isSupabaseConfigured } from "@/lib/env.public";
import type { CartItemRef } from "@/types/cart";
import { MAX_LINE_QUANTITY } from "./pricing";

/*
 * Which cart a request belongs to:
 *  - signed in: the user's cart (carts.user_id);
 *  - guest: a random token in an httpOnly cookie; only its SHA-256 hash is stored;
 *  - no Supabase (sample mode): the items themselves live in an httpOnly cookie.
 */

const GUEST_COOKIE = "ik_cart";
const SAMPLE_COOKIE = "ik_cart_items";
const MAX_AGE = 60 * 60 * 24 * 30;
const MAX_LINES = 50;

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE,
};

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export interface CartStore {
  items(): Promise<CartItemRef[]>;
  add(variantId: string, quantity: number): Promise<void>;
  set(variantId: string, quantity: number): Promise<void>;
  remove(variantId: string): Promise<void>;
  /** The coupon code saved on the cart, if any. */
  coupon(): Promise<string | null>;
  /** Saves (or clears) the cart's coupon code; creates the cart if needed. */
  setCoupon(code: string | null): Promise<void>;
  /** Removes every item and the coupon. */
  clear(): Promise<void>;
}

class DatabaseCart implements CartStore {
  constructor(
    private owner: repo.CartOwner,
    private cartId: string | null,
  ) {}
  private async id() {
    this.cartId ??= await repo.ensureCartId(this.owner);
    return this.cartId;
  }
  async items() {
    return this.cartId ? repo.listItems(this.cartId) : [];
  }
  async add(variantId: string, quantity: number) {
    const id = await this.id();
    if ((await repo.listItems(id)).length >= MAX_LINES) throw new CartFullError();
    await repo.addItem(id, variantId, quantity);
  }
  async set(variantId: string, quantity: number) {
    if (this.cartId) await repo.setItemQuantity(this.cartId, variantId, quantity);
  }
  async remove(variantId: string) {
    if (this.cartId) await repo.removeItem(this.cartId, variantId);
  }
  async coupon() {
    return this.cartId ? repo.getCartCoupon(this.cartId) : null;
  }
  async setCoupon(code: string | null) {
    if (code === null && !this.cartId) return;
    await repo.setCartCoupon(await this.id(), code);
  }
  async clear() {
    if (this.cartId) await repo.clearCart(this.cartId);
  }
}

const sampleItems = z
  .array(z.object({ variantId: z.string().max(80), quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY) }))
  .max(MAX_LINES);

/** Sample mode only: the cart is a small JSON list in an httpOnly cookie. */
class CookieCart implements CartStore {
  private async read(): Promise<CartItemRef[]> {
    const raw = (await cookies()).get(SAMPLE_COOKIE)?.value;
    if (!raw) return [];
    try {
      const parsed = sampleItems.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : [];
    } catch {
      return [];
    }
  }
  private async write(items: CartItemRef[]) {
    (await cookies()).set(SAMPLE_COOKIE, JSON.stringify(items), cookieOptions);
  }
  items() {
    return this.read();
  }
  async add(variantId: string, quantity: number) {
    const items = await this.read();
    const line = items.find((i) => i.variantId === variantId);
    if (line) line.quantity = Math.min(line.quantity + quantity, MAX_LINE_QUANTITY);
    else if (items.length >= MAX_LINES) throw new CartFullError();
    else items.push({ variantId, quantity: Math.min(quantity, MAX_LINE_QUANTITY) });
    await this.write(items);
  }
  async set(variantId: string, quantity: number) {
    await this.write((await this.read()).map((i) => (i.variantId === variantId ? { ...i, quantity } : i)));
  }
  async remove(variantId: string) {
    await this.write((await this.read()).filter((i) => i.variantId !== variantId));
  }
  // Coupons live in the database; the sample preview has none.
  async coupon() {
    return null;
  }
  async setCoupon(code: string | null) {
    if (code !== null) throw new CouponsUnavailableError();
  }
  async clear() {
    await this.write([]);
  }
}

export class CouponsUnavailableError extends Error {
  constructor() {
    super("Coupons can't be used in this preview.");
  }
}

export class CartFullError extends Error {
  constructor() {
    super(`A cart can hold up to ${MAX_LINES} different items.`);
  }
}

/**
 * The cart for this request. With `create`, a guest gets a cart token cookie if they have
 * none (only when they actually add something, so browsing creates no rows).
 */
export async function currentCart({ create = false } = {}): Promise<CartStore> {
  if (!isSupabaseConfigured()) return new CookieCart();
  const user = await getCurrentUser();
  if (user) {
    const owner = { userId: user.id };
    return new DatabaseCart(owner, await repo.findCartId(owner));
  }
  const jar = await cookies();
  let token = jar.get(GUEST_COOKIE)?.value;
  if (!token || !TOKEN.test(token)) {
    if (!create) return new DatabaseCart({ guestTokenHash: "" }, null);
    token = randomBytes(32).toString("base64url");
    jar.set(GUEST_COOKIE, token, cookieOptions);
  }
  const owner = { guestTokenHash: hashToken(token) };
  return new DatabaseCart(owner, await repo.findCartId(owner));
}

/**
 * After sign-in: move the guest cart (if any) into the user's cart and forget the guest
 * token. Never throws: a failed merge must not block signing in; it is logged instead.
 */
export async function mergeGuestCartInto(userId: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const jar = await cookies();
    const token = jar.get(GUEST_COOKIE)?.value;
    if (!token) return;
    jar.delete(GUEST_COOKIE);
    if (!TOKEN.test(token)) return;
    const guestCartId = await repo.findCartId({ guestTokenHash: hashToken(token) });
    if (!guestCartId) return;
    const userCartId = await repo.ensureCartId({ userId });
    await repo.mergeCarts(guestCartId, userCartId);
  } catch (e) {
    console.error("[cart] guest merge failed", e);
  }
}
