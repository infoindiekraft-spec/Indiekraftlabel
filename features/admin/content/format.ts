/*
 * Pure helpers for the content editors (unit-tested). Long text is edited as one box with
 * an empty line between paragraphs, headlines with one line per line.
 */

export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}

export function joinParagraphs(paragraphs: readonly string[]): string {
  return paragraphs.join("\n\n");
}

export function splitLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

/** A button left completely empty means "no button"; anything typed is checked as a button. */
export function optionalCta(cta: { label: string; href: string }): { label: string; href: string } | null {
  return cta.label.trim() || cta.href.trim() ? { label: cta.label.trim(), href: cta.href.trim() } : null;
}
