"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AdminSection } from "../roles";

/** Admin navigation with the current section marked. Reads the URL: render inside Suspense. */
export function AdminNav({ sections }: { sections: AdminSection[] }) {
  return <AdminNavList sections={sections} pathname={usePathname()} />;
}

/** Same links without the active state: the Suspense fallback. */
export function AdminNavList({ sections, pathname = "" }: { sections: AdminSection[]; pathname?: string }) {
  return (
    <nav aria-label="Admin" className="-mx-gutter overflow-x-auto px-gutter lg:mx-0 lg:px-0">
      <ul className="flex gap-6 border-b border-line lg:flex-col lg:gap-0 lg:border-b-0">
        {sections.map((s) => {
          const active = s.href === "/admin" ? pathname === s.href : pathname === s.href || pathname.startsWith(`${s.href}/`);
          return (
            <li key={s.href}>
              <Link
                href={s.href}
                aria-current={active ? "page" : undefined}
                className={`block whitespace-nowrap border-b-2 py-3 text-micro uppercase tracking-[0.12em] lg:border-b-0 lg:border-l-2 lg:py-2.5 lg:pl-4 ${
                  active ? "border-ink text-ink" : "border-transparent text-ink-2 hover:text-ink"
                }`}
              >
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
