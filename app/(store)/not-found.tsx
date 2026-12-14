import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

export default function StoreNotFound() {
  return (
    <Container className="flex flex-1 flex-col items-start justify-center py-24">
      <p className="text-micro uppercase tracking-[0.12em] text-ink-2">404</p>
      <h1 className="mt-3 font-display text-display-l">This page could not be found.</h1>
      <p className="mt-4 text-ink-2">It may have moved, or the link may be wrong.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/collections/all" className={buttonClass("primary")}>
          Shop all
        </Link>
        <Link href="/" className={buttonClass("secondary")}>
          Home
        </Link>
      </div>
    </Container>
  );
}
