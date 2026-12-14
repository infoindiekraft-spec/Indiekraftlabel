"use client";

import Link from "next/link";
import { Drawer } from "@/components/ui/drawer";
import { buttonClass } from "@/components/ui/button";
import { CartLines, CartSummary } from "./cart-lines";
import { cartActions, cartCount, cartSubtotal, useCart, useCartDrawerOpen } from "./cart-store";

export function CartDrawer() {
  const open = useCartDrawerOpen();
  const { lines } = useCart();
  const count = cartCount(lines);

  return (
    <Drawer
      open={open}
      onClose={cartActions.close}
      title={`Cart (${count})`}
      footer={
        lines.length > 0 ? (
          <div className="space-y-3">
            <CartSummary subtotal={cartSubtotal(lines)} />
            <Link href="/cart" onClick={cartActions.close} className="block text-center text-xs underline underline-offset-4">
              View full cart
            </Link>
          </div>
        ) : undefined
      }
    >
      {lines.length === 0 ? (
        <div className="flex flex-col items-start gap-6 p-5">
          <p className="font-display text-2xl">Your cart is empty.</p>
          <Link href="/collections/all" onClick={cartActions.close} className={buttonClass("secondary")}>
            Shop all
          </Link>
        </div>
      ) : (
        <div className="px-5">
          <CartLines lines={lines} onNavigate={cartActions.close} />
        </div>
      )}
    </Drawer>
  );
}
