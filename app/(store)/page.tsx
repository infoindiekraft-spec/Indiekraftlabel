// Temporary Phase 1 page: proves the design tokens and fonts load.
// Replaced by the real homepage in Phase 2 (P2.1–P2.3).
export default function Home() {
  return (
    <section className="flex flex-1 flex-col justify-end px-gutter pb-16 pt-32">
      <p className="text-micro uppercase tracking-[0.12em] text-ink-2">
        Build in progress
      </p>
      <h1 className="font-display text-display-xl tracking-tight">
        INDIEKRAFT
      </h1>
      <p className="mt-6 max-w-md text-ink-2">
        The storefront is being built. This page is a temporary placeholder.
      </p>
    </section>
  );
}
