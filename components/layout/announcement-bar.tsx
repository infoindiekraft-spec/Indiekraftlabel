import Link from "next/link";

export function AnnouncementBar({ text, href }: { text: string; href?: string }) {
  const content = <span className="text-micro uppercase tracking-[0.12em]">{text}</span>;
  return (
    <div className="bg-ink py-2.5 text-center text-paper">
      {href ? (
        <Link href={href} className="hover:underline">
          {content}
        </Link>
      ) : (
        content
      )}
    </div>
  );
}

/** Shown on every page while the storefront runs on development sample data. */
export function SampleDataNotice() {
  return (
    <div role="note" className="border-b border-clay/40 bg-paper-2 px-gutter py-2 text-center text-xs text-clay">
      Development preview: products, prices and images are samples and placeholders, not Indiekraft
      stock.
    </div>
  );
}
