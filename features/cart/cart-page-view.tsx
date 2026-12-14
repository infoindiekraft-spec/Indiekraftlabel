"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { CartLines, CartSummary } from "./cart-lines";
import { cartSubtotal, useCart } from "./cart-store";

export function CartPageView() {
  const { lines } = useCart();
  if (!lines.length) {
    return (
      <div className="py-16">
        <p className="font-display text-3xl">Your cart is empty.</p>
        <Link href="/collections/all" className={buttonClass("primary", "mt-8")}>
          Shop all
        </Link>
      </div>
    );
  }
  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <CartLines lines={lines} />
      </div>
      <aside className="lg:col-span-4">
        <div className="border border-line p-6 lg:sticky lg:top-28">
          <h2 className="text-micro uppercase tracking-[0.12em]">Summary</h2>
          <div className="mt-6">
            <CartSummary subtotal={cartSubtotal(lines)} />
          </div>
        </div>
      </aside>
    </div>
  );
}
