"use client";

import { Minus, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { SampleBadge } from "@/components/ui/container";
import { formatINR } from "@/lib/money";
import { type CartLine, cartActions, MAX_LINE_QUANTITY } from "./cart-store";

export function CartLines({ lines, onNavigate }: { lines: CartLine[]; onNavigate?: () => void }) {
  return (
    <ul className="divide-y divide-line">
      {lines.map((l) => {
        const max = Math.min(MAX_LINE_QUANTITY, l.maxAvailable);
        return (
          <li key={l.variantId} className="flex gap-4 py-5">
            <Link
              href={`/products/${l.productSlug}`}
              onClick={onNavigate}
              className="relative aspect-[4/5] w-24 shrink-0 bg-paper-2"
            >
              <Image src={l.image.src} alt={l.image.alt} fill sizes="96px" className="object-cover" />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={`/products/${l.productSlug}`}
                    onClick={onNavigate}
                    className="block truncate text-sm hover:underline"
                  >
                    {l.name}
                  </Link>
                  <p className="mt-1 text-xs text-ink-2">
                    {l.colour} / {l.size}
                  </p>
                  {l.isSample && (
                    <div className="mt-1">
                      <SampleBadge />
                    </div>
                  )}
                </div>
                <p className="text-sm">{formatINR(l.unitPrice * l.quantity)}</p>
              </div>
              <div className="mt-auto flex items-center justify-between pt-3">
                <div className="flex items-center border border-line" role="group" aria-label={`Quantity for ${l.name}`}>
                  <button
                    type="button"
                    className="p-2 disabled:opacity-30"
                    onClick={() => cartActions.setQuantity(l.variantId, l.quantity - 1)}
                    disabled={l.quantity <= 1}
                    aria-label="Decrease quantity"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="w-8 text-center text-sm" aria-live="polite">
                    {l.quantity}
                  </span>
                  <button
                    type="button"
                    className="p-2 disabled:opacity-30"
                    onClick={() => cartActions.setQuantity(l.variantId, l.quantity + 1)}
                    disabled={l.quantity >= max}
                    aria-label="Increase quantity"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => cartActions.remove(l.variantId)}
                  className="text-xs text-ink-2 underline underline-offset-4 hover:text-ink"
                >
                  Remove
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function CartSummary({ subtotal }: { subtotal: number }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-between text-sm">
        <span>Subtotal</span>
        <span>{formatINR(subtotal)}</span>
      </div>
      <p className="text-xs text-ink-2">
        Shipping, tax and discounts are calculated at checkout.
      </p>
      <button
        type="button"
        disabled
        aria-describedby="checkout-note"
        className="h-12 w-full bg-ink text-micro uppercase tracking-[0.12em] text-paper disabled:cursor-not-allowed disabled:opacity-40"
      >
        Checkout
      </button>
      <p id="checkout-note" className="text-xs text-ink-2">
        Checkout is not available yet in this preview.
      </p>
    </div>
  );
}
