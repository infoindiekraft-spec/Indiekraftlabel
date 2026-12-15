import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { Suspense } from "react";
import { AccountNav, AccountNavList } from "@/features/account/components/account-nav";
import { AdminLink } from "@/features/admin/components/admin-link";

export const metadata: Metadata = { title: { template: "%s · Account · Indiekraft", default: "Account" }, robots: { index: false } };

export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <Container className="py-10 md:py-16">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-16">
        <aside>
          <Suspense fallback={<AccountNavList />}>
            <AccountNav />
          </Suspense>
          <Suspense fallback={null}>
            <AdminLink />
          </Suspense>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}
