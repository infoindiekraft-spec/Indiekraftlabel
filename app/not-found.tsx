import type { Metadata } from "next";
import StoreNotFound from "./(store)/not-found";
import { StoreChrome } from "@/components/layout/store-chrome";

export const metadata: Metadata = { title: "Page not found" };

/** Unmatched URLs render outside the (store) group, so add the storefront frame here. */
export default function NotFound() {
  return (
    <StoreChrome>
      <StoreNotFound />
    </StoreChrome>
  );
}
