"use client";

import Link from "next/link";
import { Drawer } from "@/components/ui/drawer";
import { buttonClass } from "@/components/ui/button";
import { CartLines, CartMessage, CartSummary } from "./cart-lines";
import { cartActions, useCart } from "./cart-store";

export function CartDrawer() {
  const { cart, drawerOpen } = useCart();

  return (
    <Drawer
      open={drawerOpen}
      onClose={cartActions.close}
      title={`Cart (${cart.itemCount})`}
      footer={
        cart.lines.length > 0 ? (
          <div className="space-y-3">
            <CartSummary cart={cart} />
            <Link href="/cart" onClick={cartActions.close} className="block text-center text-xs underline underline-offset-4">
              View full cart
            </Link>
          </div>
        ) : undefined
      }
    >
      <div className="px-5 pt-4">
        <CartMessage />
      </div>
      {cart.lines.length === 0 ? (
        <div className="flex flex-col items-start gap-6 p-5">
          <p className="font-display text-2xl">Your cart is empty.</p>
          <Link href="/collections/all" onClick={cartActions.close} className={buttonClass("secondary")}>
            Shop all
          </Link>
        </div>
      ) : (
        <div className="px-5">
          <CartLines lines={cart.lines} onNavigate={cartActions.close} />
        </div>
      )}
    </Drawer>
  );
}
