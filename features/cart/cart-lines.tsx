"use client";

import { Minus, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
import { SampleBadge } from "@/components/ui/container";
import { formatINR } from "@/lib/money";
import type { CartLineView, CartView } from "@/types/cart";
import { cartActions, MAX_LINE_QUANTITY, useCart } from "./cart-store";
import { LINE_MESSAGES } from "./pricing";

function LineOptions({ line }: { line: CartLineView }) {
  const sameColour = line.options.filter((o) => o.colour === line.colour);
  if (sameColour.length < 2) return <p className="mt-1 text-xs text-ink-2">{line.colour} / {line.size}</p>;
  return (
    <p className="mt-1 flex items-center gap-1 text-xs text-ink-2">
      {line.colour} /
      <select
        aria-label={`Size for ${line.name}`}
        value={line.variantId}
        onChange={(e) => void cartActions.changeVariant(line.variantId, e.target.value)}
        className="border-b border-line bg-transparent py-0.5 text-ink outline-none focus:border-ink"
      >
        {sameColour.map((o) => (
          <option key={o.variantId} value={o.variantId} disabled={o.available <= 0 && o.variantId !== line.variantId}>
            {o.size}
            {o.available <= 0 ? " (sold out)" : ""}
          </option>
        ))}
      </select>
    </p>
  );
}

export function CartLines({ lines, onNavigate }: { lines: CartLineView[]; onNavigate?: () => void }) {
  const { pending } = useCart();
  return (
    <ul className="divide-y divide-line" aria-busy={pending}>
      {lines.map((l) => {
        const max = Math.min(MAX_LINE_QUANTITY, Math.max(l.available, 1));
        const href = l.productSlug ? `/products/${l.productSlug}` : null;
        return (
          <li key={l.variantId} className="flex gap-4 py-5">
            <div className="relative aspect-[4/5] w-24 shrink-0 bg-paper-2">
              {l.image ? (
                href ? (
                  <Link href={href} onClick={onNavigate} tabIndex={-1} aria-hidden>
                    <Image src={l.image.src} alt="" fill sizes="96px" className="object-cover" />
                  </Link>
                ) : (
                  <Image src={l.image.src} alt="" fill sizes="96px" className="object-cover" />
                )
              ) : null}
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {href ? (
                    <Link href={href} onClick={onNavigate} className="block truncate text-sm hover:underline">
                      {l.name}
                    </Link>
                  ) : (
                    <p className="truncate text-sm">{l.name}</p>
                  )}
                  {l.status !== "unavailable" ? <LineOptions line={l} /> : null}
                  {l.isSample && (
                    <div className="mt-1">
                      <SampleBadge />
                    </div>
                  )}
                </div>
                <p className="text-sm">{l.unitPrice !== null && l.status !== "unavailable" ? formatINR(l.lineTotal) : "—"}</p>
              </div>
              {l.status !== "ok" ? (
                <p className="mt-2 text-xs text-danger">
                  {l.status === "insufficient" ? `Only ${l.available} left: reduce the quantity to continue.` : LINE_MESSAGES[l.status]}
                </p>
              ) : null}
              <div className="mt-auto flex items-center justify-between pt-3">
                {l.status === "unavailable" || l.status === "sold-out" ? (
                  <span className="text-xs text-ink-2">Qty {l.quantity}</span>
                ) : (
                  <div className="flex items-center border border-line" role="group" aria-label={`Quantity for ${l.name}`}>
                    <button
                      type="button"
                      className="p-2 disabled:opacity-30"
                      onClick={() => void cartActions.setQuantity(l.variantId, Math.min(l.quantity - 1, max))}
                      disabled={l.quantity <= 1 || pending}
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
                      onClick={() => void cartActions.setQuantity(l.variantId, l.quantity + 1)}
                      disabled={l.quantity >= max || pending}
                      aria-label="Increase quantity"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void cartActions.remove(l.variantId)}
                  disabled={pending}
                  className="text-xs text-ink-2 underline underline-offset-4 hover:text-ink"
                  aria-label={`Remove ${l.name}${l.size ? `, ${l.colour} / ${l.size}` : ""}`}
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

export function CartMessage() {
  const { message } = useCart();
  if (!message) return null;
  return (
    <p role="alert" className="border border-danger px-3 py-2 text-sm text-danger">
      {message}
    </p>
  );
}

function CouponForm({ cart }: { cart: CartView }) {
  const { pending } = useCart();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  if (cart.coupon) {
    const { coupon } = cart;
    return (
      <div className="border border-line px-3 py-2 text-sm" data-coupon={coupon.code}>
        <div className="flex items-center justify-between gap-3">
          <span>
            Code <strong className="font-medium">{coupon.code}</strong> {coupon.applied ? "applied" : "not applied"}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={async () => {
              const result = await cartActions.removeCoupon();
              setError(result.ok ? null : result.message);
            }}
            className="text-xs underline underline-offset-4 disabled:opacity-40"
            aria-label={`Remove code ${coupon.code}`}
          >
            Remove
          </button>
        </div>
        {coupon.message ? <p className="mt-1 text-xs text-danger">{coupon.message}</p> : null}
        {error ? <p role="alert" className="mt-1 text-xs text-danger">{error}</p> : null}
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (!code.trim()) return setError("Enter a code.");
        const result = await cartActions.applyCoupon(code);
        if (result.ok) setCode("");
        setError(result.ok ? null : result.message);
      }}
    >
      <label htmlFor={`${id}-coupon`} className="text-xs text-ink-2">
        Coupon code
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id={`${id}-coupon`}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={32}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-coupon-error` : undefined}
          className="h-10 min-w-0 flex-1 border border-line bg-transparent px-3 text-sm uppercase outline-none focus:border-ink"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-10 border border-ink px-4 text-micro uppercase tracking-[0.12em] disabled:opacity-40"
        >
          Apply
        </button>
      </div>
      {error ? (
        <p id={`${id}-coupon-error`} role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** Coupon field and the money rows: subtotal, discount, shipping, GST, total. */
export function CartTotals({ cart }: { cart: CartView }) {
  return (
    <div className="space-y-3">
      <CouponForm cart={cart} />
      <div className="flex justify-between text-sm">
        <span>Subtotal</span>
        <span data-cart-subtotal>{formatINR(cart.subtotal)}</span>
      </div>
      {cart.discount > 0 ? (
        <div className="flex justify-between text-sm">
          <span>Discount ({cart.coupon?.code})</span>
          <span data-cart-discount>−{formatINR(cart.discount)}</span>
        </div>
      ) : null}
      <div className="flex justify-between text-sm">
        <span>Shipping</span>
        <span data-cart-shipping>{formatINR(cart.shipping)}</span>
      </div>
      {cart.taxInclusive || cart.tax === 0 ? null : (
        <div className="flex justify-between text-sm">
          <span>GST</span>
          <span data-cart-tax>{formatINR(cart.tax)}</span>
        </div>
      )}
      <div className="flex justify-between border-t border-line pt-3 text-sm font-medium">
        <span>Total</span>
        <span data-cart-total>{formatINR(cart.total)}</span>
      </div>
      {cart.taxInclusive && cart.tax > 0 ? (
        <p className="text-xs text-ink-2" data-cart-tax>
          Includes {formatINR(cart.tax)} GST.
        </p>
      ) : null}
      {cart.freeShippingRemaining ? (
        <p className="text-xs text-ink-2">Add {formatINR(cart.freeShippingRemaining)} more for free shipping.</p>
      ) : null}
    </div>
  );
}

const checkoutClass =
  "flex h-12 w-full items-center justify-center bg-olive text-micro uppercase tracking-[0.12em] text-paper hover:bg-ink";

export function CartSummary({ cart }: { cart: CartView }) {
  const noteId = `${useId()}-checkout-note`;
  return (
    <div className="space-y-3">
      <CartTotals cart={cart} />
      {cart.hasIssues ? (
        <>
          <p id={noteId} className="text-xs text-danger">
            Some items need attention before you can check out.
          </p>
          <button type="button" disabled aria-describedby={noteId} className={`${checkoutClass} cursor-not-allowed opacity-40`}>
            Checkout
          </button>
        </>
      ) : (
        <Link href="/checkout" onClick={cartActions.close} className={checkoutClass}>
          Checkout
        </Link>
      )}
    </div>
  );
}
