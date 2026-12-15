"use client";

import { useSyncExternalStore } from "react";
import type { CartActionResult, CartView } from "@/types/cart";
import {
  addToCart,
  applyCoupon,
  changeCartVariant,
  getCart,
  importBrowserCart,
  removeCoupon,
  removeFromCart,
  updateCartQuantity,
} from "./actions";
import { EMPTY_CART } from "./pricing";

export { MAX_LINE_QUANTITY } from "./pricing";

/**
 * Client copy of the server cart. The server is the source of truth: every change goes
 * through a server action that returns the freshly priced cart, which replaces this state.
 */
type State = { cart: CartView; loaded: boolean; pending: boolean; message: string | null; drawerOpen: boolean };

let state: State = { cart: EMPTY_CART, loaded: false, pending: false, message: null, drawerOpen: false };
const listeners = new Set<() => void>();
const SERVER_STATE = state;

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useCart(): State {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}

export function useCartDrawerOpen(): boolean {
  return useCart().drawerOpen;
}

// Cart saved in the browser by the Phase 2 preview; imported once, then removed.
const LEGACY_KEY = "ik-cart-v1";

function takeLegacyCart(): { variantId: string; quantity: number }[] {
  try {
    const raw = window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return [];
    window.localStorage.removeItem(LEGACY_KEY);
    const lines = (JSON.parse(raw) as { lines?: { variantId?: unknown; quantity?: unknown }[] }).lines ?? [];
    return lines.flatMap((l) =>
      typeof l.variantId === "string" && typeof l.quantity === "number"
        ? [{ variantId: l.variantId, quantity: Math.min(Math.max(Math.floor(l.quantity), 1), 10) }]
        : [],
    );
  } catch {
    return [];
  }
}

// Every server round trip gets a number; only the newest response may replace the cart,
// so a slow refresh can never overwrite a later change (or a sign-in/sign-out switch).
let issued = 0;
let applied = 0;
const accept = (seq: number) => {
  if (seq < applied) return false;
  applied = seq;
  return true;
};

/** `inline`: the caller shows the failure message itself (e.g. next to the coupon field). */
async function run(action: () => Promise<CartActionResult>, { inline = false } = {}): Promise<CartActionResult> {
  const seq = ++issued;
  set({ pending: true, message: null });
  try {
    const result = await action();
    if (accept(seq))
      set({ cart: result.cart, loaded: true, pending: false, message: result.ok || inline ? null : result.message });
    else set({ pending: false });
    return result;
  } catch {
    const message = "We couldn't update your cart. Check your connection and try again.";
    set({ pending: false, message });
    return { ok: false, cart: state.cart, message };
  }
}

export const cartActions = {
  /** Loads the cart from the server (and imports a legacy browser cart once). */
  async refresh(): Promise<void> {
    const seq = ++issued;
    try {
      const legacy = state.loaded ? [] : takeLegacyCart();
      const cart = legacy.length ? await importBrowserCart(legacy) : await getCart();
      if (accept(seq)) set({ cart, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },
  async add(variantId: string, quantity = 1, options: { openDrawer?: boolean } = {}): Promise<CartActionResult> {
    const result = await run(() => addToCart({ variantId, quantity }), { inline: options.openDrawer === false });
    if (result.ok && options.openDrawer !== false) set({ drawerOpen: true });
    return result;
  },
  setQuantity: (variantId: string, quantity: number) => run(() => updateCartQuantity({ variantId, quantity })),
  remove: (variantId: string) => run(() => removeFromCart({ variantId })),
  changeVariant: (from: string, to: string) => run(() => changeCartVariant({ from, to })),
  applyCoupon: (code: string) => run(() => applyCoupon({ code }), { inline: true }),
  removeCoupon: () => run(() => removeCoupon(), { inline: true }),
  dismissMessage: () => set({ message: null }),
  open: () => set({ drawerOpen: true }),
  close: () => set({ drawerOpen: false, message: null }),
};
