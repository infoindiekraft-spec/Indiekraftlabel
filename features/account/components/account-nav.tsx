"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/features/auth/actions";

const LINKS = [
  { href: "/account", label: "Overview" },
  { href: "/account/orders", label: "Orders" },
  { href: "/account/addresses", label: "Addresses" },
  { href: "/account/profile", label: "Profile" },
  { href: "/account/wishlist", label: "Wishlist" },
  { href: "/account/returns", label: "Returns" },
  { href: "/account/support", label: "Support" },
];

/** Highlights the current section. Reads the URL, so render it inside Suspense. */
export function AccountNav() {
  return <AccountNavList pathname={usePathname()} />;
}

/** Same links without the active state: the Suspense fallback. */
export function AccountNavList({ pathname = "" }: { pathname?: string }) {
  return (
    <nav aria-label="Account" className="-mx-gutter overflow-x-auto px-gutter lg:mx-0 lg:px-0">
      <ul className="flex gap-6 border-b border-line lg:flex-col lg:gap-0 lg:border-b-0">
        {LINKS.map((l) => {
          const active = l.href === "/account" ? pathname === l.href : pathname.startsWith(l.href);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`block whitespace-nowrap border-b-2 py-3 text-micro uppercase tracking-[0.12em] lg:border-b-0 lg:border-l-2 lg:py-2.5 lg:pl-4 ${
                  active ? "border-ink text-ink" : "border-transparent text-ink-2 hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
        <li>
          <form action={signOut}>
            <button
              type="submit"
              className="block whitespace-nowrap border-b-2 border-transparent py-3 text-micro uppercase tracking-[0.12em] text-ink-2 hover:text-ink lg:border-b-0 lg:border-l-2 lg:py-2.5 lg:pl-4"
            >
              Sign out
            </button>
          </form>
        </li>
      </ul>
    </nav>
  );
}
