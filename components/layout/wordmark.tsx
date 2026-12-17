import Link from "next/link";
import { LogoMark } from "./logo";

/** Header logo: the owner's signature logo, linking home. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <Link href="/" aria-label="Indiekraft home" className={`block text-ink ${className}`}>
      <LogoMark className="h-14 md:h-16" />
    </Link>
  );
}
