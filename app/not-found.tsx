import type { Metadata } from "next";
import StoreNotFound from "./(store)/not-found";
import { StoreFrame } from "@/components/layout/store-frame";

export const metadata: Metadata = { title: "Page not found" };

/** Unmatched URLs render outside the (store) group, so add the storefront frame here. */
export default function NotFound() {
  return (
    <StoreFrame>
      <StoreNotFound />
    </StoreFrame>
  );
}
