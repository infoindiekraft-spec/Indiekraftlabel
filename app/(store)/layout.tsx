import { AnnouncementBar, SampleDataNotice } from "@/components/layout/announcement-bar";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { usingSampleCatalogue } from "@/database/catalogue";
import { CartDrawer } from "@/features/cart/cart-drawer";
import { announcement, navLinks } from "@/features/content/site-content";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      {announcement.enabled && <AnnouncementBar text={announcement.text} href={announcement.href} />}
      {usingSampleCatalogue && <SampleDataNotice />}
      <SiteHeader links={navLinks} />
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <SiteFooter />
      <CartDrawer />
    </>
  );
}
