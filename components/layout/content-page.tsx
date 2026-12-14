import type { ReactNode } from "react";
import { Container, Eyebrow } from "@/components/ui/container";
import type { ContentPage } from "@/features/content/pages";

export function ContentPageView({ page, children }: { page: ContentPage; children?: ReactNode }) {
  return (
    <Container className="py-12 md:py-20">
      <div className="mx-auto max-w-3xl">
        <p
          role="note"
          className="border border-clay/60 bg-paper-2 px-4 py-3 text-xs uppercase tracking-[0.12em] text-clay"
        >
          {page.draftNotice === "policy"
            ? "Draft — owner/legal review required"
            : "Draft — placeholder content, to be written by Indiekraft"}
        </p>
        <Eyebrow className="mt-10">{page.draftNotice === "policy" ? "Policy" : "Indiekraft"}</Eyebrow>
        <h1 className="mt-3 font-display text-display-l">{page.title}</h1>
        {page.intro && <p className="mt-6 text-lg text-ink-2">{page.intro}</p>}
        <div className="mt-12 space-y-10">
          {page.sections.map((s) => (
            <section key={s.heading}>
              <h2 className="font-display text-2xl">{s.heading}</h2>
              {s.body.map((p) => (
                <p key={p} className="mt-3 text-ink-2">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>
        {children}
      </div>
    </Container>
  );
}
