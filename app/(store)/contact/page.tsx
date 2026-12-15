import type { Metadata } from "next";
import { Container, Eyebrow } from "@/components/ui/container";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import { getContent } from "@/database/content";
import { siteConfig } from "@/features/content/site-content";

export const metadata: Metadata = { title: "Contact", description: "Get in touch with Indiekraft." };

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
          <div className="grid gap-1 py-5 sm:grid-cols-3">
            <dt className="text-micro uppercase tracking-[0.12em] text-ink-2">Email</dt>
            <dd className="sm:col-span-2">
              {supportEmail ? (
                <a href={`mailto:${supportEmail}`} className="underline underline-offset-4">
                  {supportEmail}
                </a>
              ) : (
                <span className="text-ink-2">To be added by Indiekraft</span>
              )}
            </dd>
          </div>
          <div className="grid gap-1 py-5 sm:grid-cols-3">
            <dt className="text-micro uppercase tracking-[0.12em] text-ink-2">WhatsApp</dt>
            <dd className="sm:col-span-2">
              {supportWhatsapp ? (
                <a
                  href={`https://wa.me/${supportWhatsapp.replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4"
                >
                  {supportWhatsapp}
                </a>
              ) : (
                <span className="text-ink-2">To be added by Indiekraft</span>
              )}
            </dd>
          </div>
          <div className="grid gap-1 py-5 sm:grid-cols-3">
            <dt className="text-micro uppercase tracking-[0.12em] text-ink-2">Instagram</dt>
            <dd className="sm:col-span-2">
              <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 underline underline-offset-4">
                <InstagramIcon /> {instagramHandle}
              </a>
            </dd>
          </div>
        </dl>
        <p className="mt-8 text-sm text-ink-2">
          A support assistant and ticket system for order questions are planned for a later build phase.
        </p>
      </div>
    </Container>
  );
}
