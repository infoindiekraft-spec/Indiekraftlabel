import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Container } from "@/components/ui/container";
import { AdminNav, AdminNavList } from "@/features/admin/components/admin-nav";
import { requireStaff } from "@/features/admin/guard";
import { sectionsFor } from "@/features/admin/roles";
import { signOut } from "@/features/auth/actions";

export const metadata: Metadata = {
  title: { template: "%s · Admin · Indiekraft", default: "Admin · Indiekraft" },
  robots: { index: false, follow: false },
};

const ROLE_LABEL = { admin: "Admin", staff: "Staff" } as const;

/** Checks the role before anything of the admin area, including the page, is rendered. */
async function AdminShell({ children }: { children: ReactNode }) {
  const staff = await requireStaff("/admin");
  const sections = sectionsFor(staff.roles);
  const role = staff.roles.includes("admin") ? "admin" : "staff";
  return (
    <>
      <header className="border-b border-line">
        <Container className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
          <p className="font-display text-xl">
            Indiekraft <span className="text-ink-2">Admin</span>
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <span className="text-ink-2">
              {staff.email} · {ROLE_LABEL[role]}
            </span>
            <Link href="/" className="underline underline-offset-4">
              View store
            </Link>
            <form action={signOut}>
              <button type="submit" className="underline underline-offset-4">
                Sign out
              </button>
            </form>
          </div>
        </Container>
      </header>
      <Container className="py-8 md:py-12">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-12">
          <aside>
            <Suspense fallback={<AdminNavList sections={sections} />}>
              <AdminNav sections={sections} />
            </Suspense>
          </aside>
          <main id="admin-main" className="min-w-0">
            {children}
          </main>
        </div>
      </Container>
    </>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <a href="#admin-main" className="sr-only z-50 bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <Suspense fallback={<div className="h-screen animate-pulse bg-paper-2" aria-busy="true" />}>
        <AdminShell>{children}</AdminShell>
      </Suspense>
    </>
  );
}
