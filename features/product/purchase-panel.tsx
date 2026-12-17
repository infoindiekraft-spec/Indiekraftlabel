"use client";

import { Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useId, useState } from "react";
import { cartActions, MAX_LINE_QUANTITY } from "@/features/cart/cart-store";
import {
  colourOptions,
  defaultColour,
  type Selection,
  selectionStatus,
  sizeOptions,
} from "@/lib/variants";
import type { Product } from "@/types/catalogue";

const MESSAGES = {
  "need-colour": "Select a colour.",
  "need-size": "Select a size.",
  unavailable: "This size is sold out in this colour. Choose another size or colour.",
  unpriced: "This product is not available to buy yet.",
} as const;

export function PurchasePanel({
  product,
  showQuantity = true,
  showBuyNow = true,
  sizeGuide,
  onAdded,
}: {
  product: Product;
  showQuantity?: boolean;
  showBuyNow?: boolean;
  sizeGuide?: ReactNode;
  onAdded?: () => void;
}) {
  const router = useRouter();
  const id = useId();
  const [sel, setSel] = useState<Selection>({ colour: defaultColour(product), size: null });
  const [qty, setQty] = useState(1);
  const [attempted, setAttempted] = useState(false);

  const colours = colourOptions(product);
  const sizes = sizeOptions(product, sel.colour);
  const status = selectionStatus(product, sel);
  const maxQty = status.kind === "ok" ? Math.min(MAX_LINE_QUANTITY, status.variant.available) : MAX_LINE_QUANTITY;
  const quantity = Math.min(qty, maxQty);

  const [pending, setPending] = useState(false);
  const [serverMessage, setServerMessage] = useState<string | null>(null);

  async function add(goToCart: boolean) {
    setAttempted(true);
    setServerMessage(null);
    if (status.kind !== "ok" || product.price === null || pending) return;
    setPending(true);
    // The server re-checks price and stock; only the variant and quantity are sent.
    const result = await cartActions.add(status.variant.id, quantity);
    setPending(false);
    if (!result.ok) {
      setServerMessage(result.message);
      return;
    }
    onAdded?.();
    if (goToCart) {
      cartActions.close();
      router.push("/cart");
    }
  }

  // Before a click, only show problems the customer cannot fix by choosing.
  const message =
    serverMessage ??
    (status.kind === "ok"
      ? null
      : status.kind === "unpriced" || status.kind === "unavailable" || attempted
        ? MESSAGES[status.kind]
        : null);

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="text-micro uppercase tracking-[0.12em]">
          Colour: <span className="normal-case tracking-normal text-ink-2">{sel.colour ?? "—"}</span>
        </legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {colours.map((c) => (
            <label key={c.name} className="cursor-pointer" title={c.inStock ? c.name : `${c.name} (sold out)`}>
              <input
                type="radio"
                name={`${id}-colour`}
                value={c.name}
                checked={sel.colour === c.name}
                onChange={() => setSel({ colour: c.name, size: null })}
                className="peer sr-only"
              />
              <span
                className={`block h-9 w-9 rounded-full border-2 border-paper outline outline-1 outline-line peer-checked:outline-2 peer-checked:outline-ink peer-focus-visible:outline-olive ${
                  c.inStock ? "" : "opacity-40"
                }`}
                style={{ background: c.hex }}
              />
              <span className="sr-only">
                {c.name}
                {c.inStock ? "" : ", sold out"}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <div className="flex items-center justify-between">
          <legend className="text-micro uppercase tracking-[0.12em]">
            Size: <span className="normal-case tracking-normal text-ink-2">{sel.size ?? "—"}</span>
          </legend>
          {sizeGuide}
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
          {sizes.map((s) => {
            const soldOut = s.available <= 0;
            return (
              <label key={s.size} className={soldOut ? "cursor-not-allowed" : "cursor-pointer"}>
                <input
                  type="radio"
                  name={`${id}-size`}
                  value={s.size}
                  checked={sel.size === s.size}
                  disabled={soldOut}
                  onChange={() => setSel((prev) => ({ ...prev, size: s.size }))}
                  className="peer sr-only"
                />
                <span
                  className={`flex h-11 items-center justify-center border text-sm transition-colors peer-checked:border-ink peer-checked:bg-ink peer-checked:text-paper peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-olive ${
                    soldOut ? "border-line text-ink-2/60 line-through" : "border-line hover:border-ink"
                  }`}
                >
                  {s.size}
                </span>
                <span className="sr-only">{soldOut ? ", sold out" : ""}</span>
              </label>
            );
          })}
        </div>
        {status.kind === "ok" && status.lowStock && (
          <p className="mt-2 text-xs text-olive">Only {status.variant.available} left in this size.</p>
        )}
        {status.kind === "ok" && !status.lowStock && <p className="mt-2 text-xs text-success">In stock</p>}
      </fieldset>

      {showQuantity && (
        <div>
          <p id={`${id}-qty`} className="text-micro uppercase tracking-[0.12em]">
            Quantity
          </p>
          <div className="mt-3 inline-flex items-center border border-line" role="group" aria-labelledby={`${id}-qty`}>
            <button
              type="button"
              className="p-3 disabled:opacity-30"
              onClick={() => setQty(Math.max(1, quantity - 1))}
              disabled={quantity <= 1}
              aria-label="Decrease quantity"
            >
              <Minus size={14} />
            </button>
            <span className="w-10 text-center" aria-live="polite">
              {quantity}
            </span>
            <button
              type="button"
              className="p-3 disabled:opacity-30"
              onClick={() => setQty(Math.min(maxQty, quantity + 1))}
              disabled={quantity >= maxQty}
              aria-label="Increase quantity"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <p role="alert" className="min-h-5 text-sm text-danger">
          {message}
        </p>
        <button
          type="button"
          onClick={() => add(false)}
          disabled={status.kind === "unpriced" || pending}
          aria-busy={pending}
          className="h-12 w-full bg-olive text-micro uppercase tracking-[0.12em] text-paper hover:bg-ink transition-colors hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pending ? "Adding…" : "Add to cart"}
        </button>
        {showBuyNow && (
          <button
            type="button"
            onClick={() => add(true)}
            disabled={status.kind === "unpriced" || pending}
            className="h-12 w-full border border-ink text-micro uppercase tracking-[0.12em] transition-colors hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:opacity-40"
          >
            Buy now
          </button>
        )}
      </div>
    </div>
  );
}
