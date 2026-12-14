import Link from "next/link";

/**
 * Typographic placeholder for the Indiekraft logo.
 * REPLACE WITH INDIEKRAFT LOGO (SVG) once supplied — see docs/BRAND.md.
 */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="Indiekraft home"
      className={`font-display text-xl tracking-[0.18em] md:text-2xl ${className}`}
    >
      INDIEKRAFT
    </Link>
  );
}
