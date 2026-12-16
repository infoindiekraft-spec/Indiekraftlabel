import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/ui/container";
import { confirmSubscription } from "@/features/newsletter/link-actions";
import { LinkButton } from "@/features/newsletter/link-button";

export const metadata: Metadata = { title: "Confirm your newsletter sign-up", robots: { index: false } };

/** A button, not an automatic confirm: mail scanners open links, people press buttons. */
async function Confirm({ searchParams }: { searchParams: PageProps<"/newsletter/confirm">["searchParams"] }) {
  const { token } = await searchParams;
  return <LinkButton token={typeof token === "string" ? token : ""} label="Confirm my sign-up" action={confirmSubscription} />;
}

export default function ConfirmNewsletterPage({ searchParams }: PageProps<"/newsletter/confirm">) {
  return (
    <Container className="py-16 md:py-24">
      <div className="max-w-xl">
        <h1 className="font-display text-display-l">Confirm your sign-up</h1>
        <p className="mt-4 mb-8 text-ink-2">Press the button to start getting the Indiekraft newsletter at the address this link was sent to.</p>
        <Suspense fallback={<div className="h-12 w-56 animate-pulse bg-paper-2" aria-busy="true" />}>
          <Confirm searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}
