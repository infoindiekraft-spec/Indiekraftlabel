"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { AddressFields } from "@/features/account/components/address-fields";
import { Field, FormMessage } from "@/features/auth/components/form-parts";
import { CartTotals } from "@/features/cart/cart-lines";
import { cartActions, useCart } from "@/features/cart/cart-store";
import { formatINR } from "@/lib/money";
import { placeOrder, type PlaceOrderResult } from "./actions";
import { DeliveryEstimate } from "./delivery-estimate";
import { MockGateway } from "./mock-gateway";
import { usePayment } from "./use-payment";

export type SavedAddress = {
  id: string;
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
};

const NEW = "new";

function text(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}

export function CheckoutForm({ signedInEmail, addresses }: { signedInEmail: string | null; addresses: SavedAddress[] }) {
  const { cart, loaded, pending: cartPending } = useCart();
  const [choice, setChoice] = useState<string>(() => (addresses.find((a) => a.isDefault) ?? addresses[0])?.id ?? NEW);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<PlaceOrderResult | null>(null);
  const [typedPincode, setTypedPincode] = useState("");
  // The PIN code the courier cannot reach, while it is the one chosen.
  const [blockedPincode, setBlockedPincode] = useState<string | null>(null);
  // One token per checkout attempt: a double submit or retry returns the same order.
  const token = useRef<string | null>(null);
  const id = useId();
  const payment = usePayment();

  if (!loaded) return <div className="mt-8 h-64 animate-pulse bg-paper-2" aria-busy="true" aria-label="Loading checkout" />;
  if (result?.ok) {
    return (
      <>
        <OrderPlaced
          orderNumber={result.orderNumber}
          total={result.total}
          busy={payment.busy}
          error={payment.error}
          onPay={() => void payment.pay(result.orderNumber)}
        />
        {payment.mock ? <MockGateway prompt={payment.mock} onPay={payment.mockPay} onCancel={payment.mockCancel} /> : null}
      </>
    );
  }
  if (!cart.lines.length) {
    return (
      <div className="py-12">
        <p className="font-display text-3xl">Your cart is empty.</p>
        <Link href="/collections/all" className="mt-6 inline-block underline underline-offset-4">
          Continue shopping
        </Link>
      </div>
    );
  }

  const fields = result && !result.ok ? (result.fields ?? {}) : {};
  const pincode = choice === NEW ? typedPincode : (addresses.find((a) => a.id === choice)?.pincode ?? "");
  const units = cart.lines.reduce((n, l) => n + l.quantity, 0);
  const blocked = blockedPincode !== null && blockedPincode === pincode;
  const err = (k: string) => fields[k];

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const form = new FormData(e.currentTarget);
    token.current ??= crypto.randomUUID();
    setSubmitting(true);
    try {
      const res = await placeOrder({
        checkoutToken: token.current,
        email: signedInEmail ? undefined : text(form, "email"),
        addressId: choice === NEW ? undefined : choice,
        address:
          choice === NEW
            ? {
                name: text(form, "name"),
                phone: text(form, "phone"),
                line1: text(form, "line1"),
                line2: text(form, "line2"),
                landmark: text(form, "landmark"),
                city: text(form, "city"),
                state: text(form, "state"),
                pincode: text(form, "pincode"),
              }
            : undefined,
        saveAddress: form.get("saveAddress") === "on",
      });
      setResult(res);
      if (res.ok) {
        token.current = null;
        void payment.pay(res.orderNumber);
      }
      if (!res.ok && res.cartChanged) await cartActions.refresh();
    } catch {
      setResult({ ok: false, message: "We couldn't reach the store. Check your connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
      <form
        onSubmit={submit}
        onChange={(e) => {
          const t = e.target;
          if (t instanceof HTMLInputElement && t.name === "pincode") setTypedPincode(t.value.trim());
        }}
        noValidate className="space-y-10 lg:col-span-7" aria-describedby={`${id}-status`}>
        <div id={`${id}-status`}>{result && !result.ok ? <FormMessage tone="error">{result.message}</FormMessage> : null}</div>

        <section aria-labelledby={`${id}-contact`} className="space-y-4">
          <h2 id={`${id}-contact`} className="text-micro uppercase tracking-[0.12em]">
            1. Contact
          </h2>
          {signedInEmail ? (
            <p className="text-sm">
              Signed in as <span className="font-medium">{signedInEmail}</span>
            </p>
          ) : (
            <>
              <Field label="Email" name="email" type="email" autoComplete="email" required error={err("email")} hint="For your order confirmation and updates." />
              <p className="text-sm text-ink-2">
                Have an account?{" "}
                <Link href="/login?next=%2Fcheckout" className="underline underline-offset-4">
                  Sign in
                </Link>{" "}
                to use saved addresses. Or continue as a guest.
              </p>
            </>
          )}
        </section>

        <section aria-labelledby={`${id}-address`} className="space-y-5">
          <h2 id={`${id}-address`} className="text-micro uppercase tracking-[0.12em]">
            2. Delivery address
          </h2>
          {addresses.length ? (
            <fieldset className="space-y-3">
              <legend className="sr-only">Choose a delivery address</legend>
              {addresses.map((a) => (
                <label key={a.id} className="flex cursor-pointer gap-3 border border-line p-4 has-checked:border-ink">
                  <input type="radio" name="addressChoice" value={a.id} checked={choice === a.id} onChange={() => setChoice(a.id)} className="mt-1 accent-ink" />
                  <span className="text-sm">
                    <span className="font-medium">{a.name}</span>
                    <br />
                    {a.line1}
                    {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.pincode}
                    <br />
                    <span className="text-ink-2">{a.phone}</span>
                  </span>
                </label>
              ))}
              <label className="flex cursor-pointer items-center gap-3 border border-line p-4 text-sm has-checked:border-ink">
                <input type="radio" name="addressChoice" value={NEW} checked={choice === NEW} onChange={() => setChoice(NEW)} className="accent-ink" />
                Use a new address
              </label>
            </fieldset>
          ) : null}
          {choice === NEW ? (
            <div className="space-y-5">
              <AddressFields err={err} />
              {signedInEmail ? (
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" name="saveAddress" defaultChecked className="size-4 accent-ink" />
                  Save this address to my account
                </label>
              ) : null}
              <p className="text-xs text-ink-2">We deliver within India only.</p>
            </div>
          ) : null}
          <DeliveryEstimate pincode={pincode} units={units} onUnserviceable={setBlockedPincode} />
        </section>

        <section aria-labelledby={`${id}-pay`} className="space-y-4">
          <h2 id={`${id}-pay`} className="text-micro uppercase tracking-[0.12em]">
            3. Payment
          </h2>
          <p className="text-sm text-ink-2">
            Placing the order holds your items for 30 minutes while you pay. Totals are checked again against current prices and stock.
          </p>
          <button
            type="submit"
            disabled={submitting || cartPending || cart.hasIssues || blocked}
            className="flex h-12 w-full items-center justify-center bg-olive text-micro uppercase tracking-[0.12em] text-paper hover:bg-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitting ? "Placing order…" : `Place order · ${formatINR(cart.total)}`}
          </button>
          {cart.hasIssues ? (
            <p className="text-xs text-danger">
              Some items need attention.{" "}
              <Link href="/cart" className="underline underline-offset-4">
                Review your cart
              </Link>
              .
            </p>
          ) : null}
        </section>
      </form>

      <aside className="lg:col-span-5" aria-labelledby={`${id}-summary`}>
        <div className="border border-line p-6 lg:sticky lg:top-28">
          <h2 id={`${id}-summary`} className="text-micro uppercase tracking-[0.12em]">
            Order summary
          </h2>
          <ul className="mt-6 space-y-3 border-b border-line pb-6 text-sm">
            {cart.lines.map((l) => (
              <li key={l.variantId} className="flex justify-between gap-4">
                <span>
                  {l.name}
                  <span className="block text-xs text-ink-2">
                    {l.colour} / {l.size} · Qty {l.quantity}
                  </span>
                </span>
                <span>{formatINR(l.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <CartTotals cart={cart} />
          </div>
          <Link href="/cart" className="mt-6 block text-center text-xs underline underline-offset-4">
            Edit cart
          </Link>
        </div>
      </aside>
    </div>
  );
}

function OrderPlaced({
  orderNumber,
  total,
  busy,
  error,
  onPay,
}: {
  orderNumber: string;
  total: number;
  busy: boolean;
  error: string | null;
  onPay: () => void;
}) {
  return (
    <div className="mt-8 max-w-xl space-y-4">
      <p className="font-display text-3xl" role="status">
        Order {orderNumber} is placed.
      </p>
      <p className="text-ink-2">
        Your items are held for 30 minutes while you pay <span className="text-ink">{formatINR(total)}</span>.
      </p>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <button
        type="button"
        onClick={onPay}
        disabled={busy}
        className="flex h-12 w-full items-center justify-center bg-olive text-micro uppercase tracking-[0.12em] text-paper hover:bg-ink disabled:opacity-40"
      >
        {busy ? "Opening payment…" : `Pay ${formatINR(total)}`}
      </button>
    </div>
  );
}
