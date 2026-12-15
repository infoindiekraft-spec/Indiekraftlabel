import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/ui/container";
import { listAddresses } from "@/database/account";
import { getCurrentUser } from "@/features/auth/session";
import { CheckoutForm } from "@/features/checkout/checkout-form";
import { isSupabaseConfigured } from "@/lib/env.public";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

async function Checkout() {
  const user = await getCurrentUser();
  const addresses = user ? await listAddresses(user.id) : [];
  return (
    <CheckoutForm
      signedInEmail={user?.email ?? null}
      addresses={addresses.map((a) => ({
        id: a.id,
        name: a.name,
        phone: a.phone,
        line1: a.line1,
        line2: a.line2,
        landmark: a.landmark,
        city: a.city,
        state: a.state,
        pincode: a.pincode,
        isDefault: a.is_default,
      }))}
    />
  );
}

export default function CheckoutPage() {
  return (
    <Container className="py-10 md:py-16">
      <h1 className="font-display text-display-l">Checkout</h1>
      {isSupabaseConfigured() ? (
        <Suspense fallback={<div className="mt-8 h-64 animate-pulse bg-paper-2" aria-busy="true" aria-label="Loading checkout" />}>
          <Checkout />
        </Suspense>
      ) : (
        <p className="mt-8 max-w-xl text-ink-2">
          Checkout needs the store database. This preview runs on sample data, so orders cannot be placed here.
        </p>
      )}
    </Container>
  );
}
