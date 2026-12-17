import { InstagramIcon } from "@/components/ui/instagram-icon";
import Link from "next/link";
import { footerLinks } from "@/features/content/site-content";

export function SiteFooter({ instagram }: { instagram: { url: string; handle: string } }) {
  return (
    <footer className="mt-auto border-t border-line bg-paper">
      <div className="mx-auto grid grid-cols-1 max-w-[1600px] gap-12 px-gutter py-16 md:grid-cols-12 md:py-24">
        {/* The wordmark is sized by its own column (container units), so it never runs into the links. */}
        <div className="@container min-w-0 md:col-span-5">
          <p aria-hidden className="font-display text-[clamp(1.75rem,14cqi,3.5rem)] leading-none">
            INDIEKRAFT
          </p>
          <p className="mt-6 max-w-sm text-sm text-ink-2">
            Follow{" "}
            <a href={instagram.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-ink">
              {instagram.handle}
            </a>{" "}
            for new collections and editorials.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
          {footerLinks.map((group) => (
            <div key={group.title}>
              <h2 className="text-micro uppercase tracking-[0.12em] text-ink-2">{group.title}</h2>
              <ul className="mt-4 space-y-3 text-sm">
                {group.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="hover:underline">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      {/* Extra space at the bottom keeps the floating Help button off these links. */}
      <div className="mx-auto flex max-w-[1600px] flex-col gap-4 border-t border-line px-gutter pt-6 pb-24 text-xs text-ink-2 sm:flex-row sm:items-center sm:justify-between">
        <p>© Indiekraft</p>
        <a
          href={instagram.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 hover:text-ink"
        >
          <InstagramIcon size={16} />
          {instagram.handle}
        </a>
      </div>
    </footer>
  );
}
