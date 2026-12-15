"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cartActions } from "./cart-store";

/** True while a Supabase session cookie is present (they are readable by the browser client). */
function signedInHint(): boolean {
  return /(?:^|;\s*)sb-[^=]+-auth-token(?:\.\d+)?=/.test(document.cookie);
}

/**
 * Loads the cart once the page is interactive, again when the tab regains focus, and
 * whenever the signed-in state flips after a navigation (sign-in merges the guest cart;
 * sign-out shows the guest cart). Checking the cookie costs nothing, so no request is
 * made on ordinary navigations.
 */
export function CartSync() {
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
    }
  }, [pathname]);

  return null;
}
