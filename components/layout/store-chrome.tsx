import { Suspense, type ReactNode } from "react";
import { CartDrawer } from "@/features/cart/cart-drawer";
import { SessionSync } from "@/features/session/session-sync";
import { StylistChat } from "@/features/stylist/stylist-chat";
import { HelpChat } from "@/features/support/help-chat";
import { navLinks } from "@/features/content/site-content";
import type { ContentOf } from "@/features/content/schema";
import { AnnouncementBar, SampleDataNotice } from "./announcement-bar";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** Storefront frame: announcement, header, footer, cart drawer and (when configured) the stylist. */
export function StoreChrome({
  children,
  sampleNotice,
  announcement,
  instagram,
  stylist,
}: {
  children: ReactNode;
  /** True when an AI provider and the database are configured (Stylist and Help chats). */
  stylist: boolean;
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
      {stylist && (
        <Suspense fallback={null}>
          <StylistChat />
          <HelpChat withStylist />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <SessionSync />
      </Suspense>
    </>
  );
}
