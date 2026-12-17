import type { ReactNode } from "react";
import { Container, Eyebrow } from "@/components/ui/container";
import type { PageContent } from "@/features/content/schema";

export function ContentPageView({ page, policy, children }: { page: PageContent; policy: boolean; children?: ReactNode }) {
  return (
    <Container className="py-12 md:py-20">
      <div className="mx-auto max-w-3xl">
        {page.reviewed ? null : (
          <p
            role="note"
            className="mb-10 border border-olive/60 bg-paper-2 px-4 py-3 text-xs uppercase tracking-[0.12em] text-olive"
          >
            {policy ? "Draft — owner/legal review required" : "Draft — placeholder content, to be written by Indiekraft"}
          </p>
        )}
        <Eyebrow>{policy ? "Policy" : "Indiekraft"}</Eyebrow>
        <h1 className="mt-3 font-display text-display-l">{page.title}</h1>
        {page.intro && <p className="mt-6 text-lg text-ink-2">{page.intro}</p>}
        <div className="mt-12 space-y-10">
          {page.sections.map((s, i) => (
            <section key={`${s.heading}-${i}`}>
              <h2 className="font-display text-2xl">{s.heading}</h2>
              {s.body.map((p, i) => (
                <p key={i} className="mt-3 text-ink-2">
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
