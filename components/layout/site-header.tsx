"use client";

import { Menu, Search, ShoppingBag, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Drawer } from "@/components/ui/drawer";
import { cartActions, cartCount, useCart } from "@/features/cart/cart-store";
import { Wordmark } from "./wordmark";

type NavLink = { label: string; href: string };

export function SiteHeader({ links }: { links: NavLink[] }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { lines } = useCart();
  const count = cartCount(lines);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header
        className={`sticky top-0 z-40 transition-colors duration-300 ${
          scrolled ? "border-b border-line bg-paper/95 backdrop-blur-sm" : "border-b border-transparent bg-paper"
        }`}
      >
        <div className="mx-auto grid h-16 max-w-[1600px] grid-cols-[1fr_auto_1fr] items-center px-gutter md:h-20">
          <div className="flex items-center">
            <button
              type="button"
              className="-ml-2 p-2 lg:hidden"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={22} strokeWidth={1.5} />
            </button>
            <nav aria-label="Main" className="hidden lg:block">
              <ul className="flex gap-7">
                {links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className="group relative text-micro uppercase tracking-[0.12em]"
                    >
                      {l.label}
                      <span className="absolute -bottom-1 left-0 h-px w-full origin-left scale-x-0 bg-ink transition-transform duration-300 ease-out group-hover:scale-x-100" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <Wordmark />

          <div className="flex items-center justify-end gap-1 md:gap-3">
            <Link href="/search" className="p-2" aria-label="Search">
              <Search size={20} strokeWidth={1.5} />
            </Link>
            <Link href="/account" className="p-2" aria-label="Account">
              <User size={20} strokeWidth={1.5} />
            </Link>
            <button
              type="button"
              className="relative -mr-2 p-2"
              onClick={cartActions.open}
              aria-label={`Open cart, ${count} ${count === 1 ? "item" : "items"}`}
            >
              <ShoppingBag size={20} strokeWidth={1.5} />
              {count > 0 && (
                <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[10px] text-paper">
                  {count}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} side="left" title="Menu">
        <nav aria-label="Mobile">
          <ul className="divide-y divide-line">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  onClick={() => setMenuOpen(false)}
                  className="block px-5 py-5 font-display text-3xl"
                >
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/search"
                onClick={() => setMenuOpen(false)}
                className="block px-5 py-5 font-display text-3xl"
              >
                Search
              </Link>
            </li>
          </ul>
        </nav>
      </Drawer>
    </>
  );
}
