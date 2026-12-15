import { Suspense, type ReactNode } from "react";
import { CartDrawer } from "@/features/cart/cart-drawer";
import { SessionSync } from "@/features/session/session-sync";
import { navLinks } from "@/features/content/site-content";
import type { ContentOf } from "@/features/content/schema";
import { AnnouncementBar, SampleDataNotice } from "./announcement-bar";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** Storefront frame: announcement, header, footer and cart drawer. */
export function StoreChrome({
  children,
  sampleNotice,
  announcement,
  instagram,
}: {
  children: ReactNode;
  sampleNotice: boolean;
  announcement: ContentOf<"announcement">;
  instagram: { url: string; handle: string };
}) {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      {announcement.enabled && <AnnouncementBar text={announcement.text} href={announcement.href || undefined} />}
      {sampleNotice && <SampleDataNotice />}
      <SiteHeader links={navLinks} />
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <SiteFooter instagram={instagram} />
      <CartDrawer />
      <Suspense fallback={null}>
        <SessionSync />
      </Suspense>
    </>
  );
}
