"use client";

import { useSyncExternalStore } from "react";
import { createLocalStore } from "@/lib/local-store";
import type { Paise } from "@/lib/money";

/**
 * Phase 2 cart: kept in the browser so the storefront is usable end to end.
 * Prices here are for display only. In P4.1 the cart moves to the server
 * (Supabase, guest merge) and every total is recalculated from the database.
 */

export const MAX_LINE_QUANTITY = 10;

export type CartLine = {
  variantId: string;
  productSlug: string;
  name: string;
  size: string;
  colour: string;
  image: { src: string; alt: string };
  unitPrice: Paise;
  quantity: number;
  /** Known availability when added; the server re-checks at checkout. */
  maxAvailable: number;
  isSample: boolean;
};

type CartState = { lines: CartLine[] };

function isCartState(v: unknown): v is CartState {
  if (typeof v !== "object" || v === null) return false;
  const lines = (v as { lines?: unknown }).lines;
  return (
    Array.isArray(lines) &&
    lines.every(
      (l) =>
        typeof l === "object" &&
        l !== null &&
        typeof l.variantId === "string" &&
        Number.isSafeInteger(l.quantity) &&
        Number.isSafeInteger(l.unitPrice),
    )
  );
}

const store = createLocalStore<CartState>("ik-cart-v1", { lines: [] }, isCartState);

export const useCart = store.useValue;

// Drawer visibility is per tab and never persisted.
let drawerOpen = false;
const drawerListeners = new Set<() => void>();
function setDrawer(open: boolean) {
  drawerOpen = open;
  drawerListeners.forEach((l) => l());
}
export function useCartDrawerOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      drawerListeners.add(l);
      return () => drawerListeners.delete(l);
    },
    () => drawerOpen,
    () => false,
  );
}

const clampQty = (q: number, max: number) =>
  Math.max(1, Math.min(Math.floor(q), MAX_LINE_QUANTITY, Math.max(max, 1)));

export const cartActions = {
  add(line: Omit<CartLine, "quantity">, quantity = 1) {
    store.set((s) => {
      const existing = s.lines.find((l) => l.variantId === line.variantId);
      const lines = existing
        ? s.lines.map((l) =>
            l.variantId === line.variantId
              ? { ...l, ...line, quantity: clampQty(l.quantity + quantity, line.maxAvailable) }
              : l,
          )
        : [...s.lines, { ...line, quantity: clampQty(quantity, line.maxAvailable) }];
      return { lines };
    });
    setDrawer(true);
  },
  setQuantity(variantId: string, quantity: number) {
    store.set((s) => ({
      ...s,
      lines: s.lines.map((l) =>
        l.variantId === variantId ? { ...l, quantity: clampQty(quantity, l.maxAvailable) } : l,
      ),
    }));
  },
  remove(variantId: string) {
    store.set((s) => ({ ...s, lines: s.lines.filter((l) => l.variantId !== variantId) }));
  },
  clear() {
    store.set({ lines: [] });
  },
  open() {
    setDrawer(true);
  },
  close() {
    setDrawer(false);
  },
};

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.quantity, 0);
}

export function cartSubtotal(lines: CartLine[]): Paise {
  return lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
}
