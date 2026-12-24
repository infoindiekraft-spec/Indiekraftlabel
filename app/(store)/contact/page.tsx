import type { Metadata } from "next";
import { Suspense } from "react";
import { Container, Eyebrow } from "@/components/ui/container";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import { getContent } from "@/database/content";
import { siteConfig } from "@/features/content/site-content";
import { getCurrentUser } from "@/features/auth/session";
import { OpenHelpButton } from "@/features/support/help-chat";
import { TicketForm } from "@/features/support/ticket-form";
import { buttonClass } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env.public";
import { getAiProvider } from "@/services/ai";

export const metadata: Metadata = { title: "Contact", description: "Get in touch with Indiekraft." };

/** Reads the session, so it streams in after the static page. */
async function SignedInTicketForm() {
  const user = await getCurrentUser();
  return <TicketForm email={user?.email ?? null} />;
}

export default async function ContactPage() {
  const { supportEmail, supportWhatsapp } = siteConfig;
  const { instagramUrl, instagramHandle } = await getContent("social");
  return (
    <Container className="py-12 md:py-20">
      <div className="mx-auto max-w-3xl">
        <Eyebrow>Help</Eyebrow>
        <h1 className="mt-3 font-display text-display-l">Contact</h1>
        <p className="mt-6 text-lg text-ink-2">Questions about an order, sizing or a product? Reach us here.</p>
        <dl className="mt-12 divide-y divide-line border-y border-line">
          {supportEmail ? (
            <div className="grid gap-1 py-5 sm:grid-cols-3">
              <dt className="text-micro uppercase tracking-[0.12em] text-ink-2">Email</dt>
              <dd className="sm:col-span-2">
                  <a href={`mailto:${supportEmail}`} className="underline underline-offset-4">
                    {supportEmail}
                  </a>
              </dd>
            </div>
          ) : null}
          {supportWhatsapp ? (
            <div className="grid gap-1 py-5 sm:grid-cols-3">
              <dt className="text-micro uppercase tracking-[0.12em] text-ink-2">WhatsApp</dt>
              <dd className="sm:col-span-2">
                  <a
                    href={`https://wa.me/${supportWhatsapp.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-4"
                  >
                    {supportWhatsapp}
                  </a>
              </dd>
            </div>
          ) : null}
          <div className="grid gap-1 py-5 sm:grid-cols-3">
            <dt className="text-micro uppercase tracking-[0.12em] text-ink-2">Instagram</dt>
            <dd className="sm:col-span-2">
              <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 underline underline-offset-4">
                <InstagramIcon /> {instagramHandle}
              </a>
            </dd>
          </div>
          <div className="grid gap-1 py-5 sm:grid-cols-3">
            <dt className="text-micro uppercase tracking-[0.12em] text-ink-2">Business address</dt>
            <dd className="sm:col-span-2">Bangalore</dd>
          </div>
        </dl>
        {isSupabaseConfigured() && getAiProvider() !== null && (
          <div className="mt-10 flex flex-col items-start gap-3">
            <p className="text-ink-2">Questions about an order, delivery or a return? Our Help chat can check your order and open a ticket for the team.</p>
            <OpenHelpButton className={buttonClass("primary")}>Chat with Indiekraft Help</OpenHelpButton>
          </div>
        )}
        <div className="mt-16 border-t border-line pt-12">
          {isSupabaseConfigured() ? (
            <Suspense fallback={<div className="h-[36rem] animate-pulse bg-paper-2" aria-hidden />}>
              <SignedInTicketForm />
            </Suspense>
          ) : (
            <p className="text-ink-2">The message form isn&apos;t available in this preview. Please message us on Instagram.</p>
          )}
        </div>
      </div>
    </Container>
  );
}
