"use server";

import { z } from "zod";
import { variantFacts } from "@/database/cart";
import { evaluateCoupon } from "@/database/coupons";
import { getTaxSettings } from "@/database/settings";
import { getCurrentUser } from "@/features/auth/session";
import { isSupabaseConfigured } from "@/lib/env.public";
import { allow, clientKey } from "@/lib/rate-limit";
import type { CartActionResult, CartView } from "@/types/cart";
import { couponMessage, finaliseCart, normaliseCouponCode } from "./coupons";
import { EMPTY_CART, MAX_LINE_QUANTITY, priceCart } from "./pricing";
import { CartFullError, CouponsUnavailableError, currentCart, type CartStore } from "./session";

const variantId = z.string().min(1).max(80);
const quantity = z.number().int().min(1).max(MAX_LINE_QUANTITY);

async function view(cart: CartStore): Promise<CartView> {
  const items = await cart.items();
  if (!items.length) return EMPTY_CART;
  const { details, options } = await variantFacts(items.map((i) => i.variantId));
  const priced = priceCart(items, details, options);
  const [settings, code] = await Promise.all([getTaxSettings(), cart.coupon()]);
  if (!code) return finaliseCart(priced, null, settings);
  try {
    const user = await getCurrentUser();
    const evaluation = await evaluateCoupon({ code, subtotal: priced.subtotal, userId: user?.id, email: user?.email });
    return finaliseCart(priced, evaluation, settings);
  } catch (e) {
    console.error("[cart] coupon check failed", e);
    const view = finaliseCart(priced, null, settings);
    return { ...view, coupon: { code, applied: false, discount: 0, message: "We couldn't check this code right now." } };
  }
}

async function safeView(): Promise<CartView> {
  try {
    return await view(await currentCart());
  } catch (e) {
    console.error("[cart] view failed", e);
    return EMPTY_CART;
  }
}

const failed = async (message: string): Promise<CartActionResult> => ({ ok: false, cart: await safeView(), message });

async function rateLimited(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  return !(await allow("cart", await clientKey(), 120, 60));
}

/** The current cart, priced from the server's catalogue. */
export async function getCart(): Promise<CartView> {
  return safeView();
}

export async function addToCart(input: unknown): Promise<CartActionResult> {
  const parsed = z.object({ variantId, quantity }).safeParse(input);
  if (!parsed.success) return failed("That item could not be added.");
  try {
    if (await rateLimited()) return failed("Too many changes. Please wait a moment.");
    const { details } = await variantFacts([parsed.data.variantId]);
    const d = details.get(parsed.data.variantId);
    if (!d || d.unitPrice === null) return failed("This item is not available to buy.");
    if (d.available <= 0) return failed("Sorry, this size is sold out.");
    const cart = await currentCart({ create: true });
    const existing = (await cart.items()).find((i) => i.variantId === d.variantId)?.quantity ?? 0;
    const room = Math.min(MAX_LINE_QUANTITY, d.available) - existing;
    if (room <= 0) return failed(`You already have the maximum available (${existing}) in your cart.`);
    await cart.add(d.variantId, Math.min(parsed.data.quantity, room));
    const cartView = await view(cart);
    return parsed.data.quantity > room
      ? { ok: false, cart: cartView, message: `Only ${room} more could be added.` }
      : { ok: true, cart: cartView };
  } catch (e) {
    if (e instanceof CartFullError) return failed(e.message);
    console.error("[cart] add failed", e);
    return failed("Something went wrong. Please try again.");
  }
}

export async function updateCartQuantity(input: unknown): Promise<CartActionResult> {
  const parsed = z.object({ variantId, quantity }).safeParse(input);
  if (!parsed.success) return failed("That quantity is not allowed.");
  try {
    if (await rateLimited()) return failed("Too many changes. Please wait a moment.");
    const cart = await currentCart();
    await cart.set(parsed.data.variantId, parsed.data.quantity);
    return { ok: true, cart: await view(cart) };
  } catch (e) {
    console.error("[cart] update failed", e);
    return failed("Something went wrong. Please try again.");
  }
}

export async function removeFromCart(input: unknown): Promise<CartActionResult> {
  const parsed = z.object({ variantId }).safeParse(input);
  if (!parsed.success) return failed("That item could not be removed.");
  try {
    const cart = await currentCart();
    await cart.remove(parsed.data.variantId);
    return { ok: true, cart: await view(cart) };
  } catch (e) {
    console.error("[cart] remove failed", e);
    return failed("Something went wrong. Please try again.");
  }
}

/** Swaps a line to another variant of the same product (e.g. a different size). */
export async function changeCartVariant(input: unknown): Promise<CartActionResult> {
  const parsed = z.object({ from: variantId, to: variantId }).safeParse(input);
  if (!parsed.success) return failed("That option could not be chosen.");
  const { from, to } = parsed.data;
  if (from === to) return { ok: true, cart: await safeView() };
  try {
    if (await rateLimited()) return failed("Too many changes. Please wait a moment.");
    const cart = await currentCart();
    const line = (await cart.items()).find((i) => i.variantId === from);
    if (!line) return failed("That item is no longer in your cart.");
    const { details } = await variantFacts([from, to]);
    const next = details.get(to);
    if (!next || next.productId !== details.get(from)?.productId || next.unitPrice === null) {
      return failed("That option is not available.");
    }
    if (next.available <= 0) return failed(`Sorry, ${next.colour} / ${next.size} is sold out.`);
    await cart.remove(from);
    await cart.add(to, Math.min(line.quantity, next.available));
    return { ok: true, cart: await view(cart) };
  } catch (e) {
    console.error("[cart] change variant failed", e);
    return failed("Something went wrong. Please try again.");
  }
}

/** One-time import of a cart saved in the browser by the earlier preview. */
export async function importBrowserCart(input: unknown): Promise<CartView> {
  const parsed = z.array(z.object({ variantId, quantity })).max(50).safeParse(input);
  if (!parsed.success || !parsed.data.length) return safeView();
  try {
    const { details } = await variantFacts(parsed.data.map((i) => i.variantId));
    const valid = parsed.data.filter((i) => details.get(i.variantId)?.unitPrice != null);
    if (!valid.length) return safeView();
    const cart = await currentCart({ create: true });
    for (const i of valid) await cart.add(i.variantId, i.quantity);
    return await view(cart);
  } catch (e) {
    console.error("[cart] import failed", e);
    return safeView();
  }
}

/**
 * Applies a coupon code to the cart. Abuse protection: codes are format-checked, attempts
 * are limited to 10 per 10 minutes per visitor (on top of the cart limit), unknown,
 * inactive and future codes all get the same answer, and one coupon per cart. The code is
 * checked again on every cart view and, under a row lock, when the order is placed.
 */
export async function applyCoupon(input: unknown): Promise<CartActionResult> {
  try {
    if (!isSupabaseConfigured()) return failed(new CouponsUnavailableError().message);
    if (!(await allow("coupon", await clientKey(), 10, 600))) {
      return failed("Too many code attempts. Please wait a few minutes and try again.");
    }
    const code = normaliseCouponCode((input as { code?: unknown } | null)?.code);
    if (!code) return failed(couponMessage("invalid", 0, 0));
    const cart = await currentCart();
    const current = await view(cart);
    if (!current.lines.length) return failed("Add items to your cart before applying a code.");
    const user = await getCurrentUser();
    const result = await evaluateCoupon({ code, subtotal: current.subtotal, userId: user?.id, email: user?.email });
    if (result.error) return failed(couponMessage(result.error, result.minCart, current.subtotal));
    await cart.setCoupon(result.code);
    return { ok: true, cart: await view(cart) };
  } catch (e) {
    console.error("[cart] apply coupon failed", e);
    return failed("Something went wrong. Please try again.");
  }
}

export async function removeCoupon(): Promise<CartActionResult> {
  try {
    const cart = await currentCart();
    await cart.setCoupon(null);
    return { ok: true, cart: await view(cart) };
  } catch (e) {
    console.error("[cart] remove coupon failed", e);
    return failed("Something went wrong. Please try again.");
  }
}
