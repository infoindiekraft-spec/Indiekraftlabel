"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { CartLines, CartMessage, CartSummary } from "./cart-lines";
import { useCart } from "./cart-store";

export function CartPageView() {
  const { cart, loaded } = useCart();
  if (!loaded) return <div className="mt-8 h-64 animate-pulse bg-paper-2" aria-busy="true" aria-label="Loading cart" />;
  if (!cart.lines.length) {
    return (
      <div className="py-16">
        <CartMessage />
        <p className="font-display text-3xl">Your cart is empty.</p>
        <Link href="/collections/all" className={buttonClass("primary", "mt-8")}>
          Shop all
        </Link>
      </div>
    );
  }
  return (
    <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <CartMessage />
        <CartLines lines={cart.lines} />
      </div>
      <aside className="lg:col-span-4">
        <div className="border border-line p-6 lg:sticky lg:top-28">
          <h2 className="text-micro uppercase tracking-[0.12em]">Summary</h2>
          <div className="mt-6">
            <CartSummary cart={cart} />
          </div>
        </div>
      </aside>
    </div>
  );
}
