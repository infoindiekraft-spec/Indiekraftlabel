import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/ui/container";
import { unsubscribe } from "@/features/newsletter/link-actions";
import { LinkButton } from "@/features/newsletter/link-button";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

async function Unsubscribe({ searchParams }: { searchParams: PageProps<"/newsletter/unsubscribe">["searchParams"] }) {
  const { token } = await searchParams;
  return <LinkButton token={typeof token === "string" ? token : ""} label="Unsubscribe" action={unsubscribe} />;
}

export default function UnsubscribePage({ searchParams }: PageProps<"/newsletter/unsubscribe">) {
  return (
    <Container className="py-16 md:py-24">
      <div className="max-w-xl">
        <h1 className="font-display text-display-l">Unsubscribe from the newsletter</h1>
        <p className="mt-4 mb-8 text-ink-2">Press the button and we&apos;ll stop sending the newsletter to the address this link was sent to. Order and support emails are not affected.</p>
        <Suspense fallback={<div className="h-12 w-40 animate-pulse bg-paper-2" aria-busy="true" />}>
          <Unsubscribe searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}
