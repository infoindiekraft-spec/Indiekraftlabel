"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cartActions } from "@/features/cart/cart-store";
import { syncWishlistState } from "@/features/wishlist/wishlist-store";
import { signedInHint } from "@/lib/session-hint";

/**
 * Keeps the cart and wishlist in step with the session: loads them when the page becomes
 * interactive, refreshes the cart when the tab regains focus, and reloads both whenever the
 * signed-in state flips after a navigation (sign-in merges guest data; sign-out shows guest
 * data). The cookie check is free, so ordinary navigations make no request.
 */
export function SessionSync() {
  const pathname = usePathname();
  const lastHint = useRef<boolean | null>(null);

  useEffect(() => {
    const onFocus = () => void cartActions.refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  useEffect(() => {
    const hint = signedInHint();
    if (lastHint.current !== hint) {
      lastHint.current = hint;
      void cartActions.refresh();
      void syncWishlistState();
    }
  }, [pathname]);

  return null;
}
