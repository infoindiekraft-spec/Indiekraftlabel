import type { Metadata } from "next";
import StoreNotFound from "./(store)/not-found";
import { StoreChrome } from "@/components/layout/store-chrome";
import { catalogueHasSamples } from "@/database/catalogue";

export const metadata: Metadata = { title: "Page not found" };

/** Unmatched URLs render outside the (store) group, so add the storefront frame here. */
export default async function NotFound() {
  return (
    <StoreChrome sampleNotice={await catalogueHasSamples()}>
      <StoreNotFound />
    </StoreChrome>
  );
}
