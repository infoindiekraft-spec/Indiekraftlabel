import Link from "next/link";
import { Suspense } from "react";
import { getProfile, listAddresses, listOrders } from "@/database/account";
import { FormMessage } from "@/features/auth/components/form-parts";
import { requireUser } from "@/features/auth/session";
import { formatINR } from "@/lib/money";
import { AccountHeading, dateFormat, EmptyState, Skeleton, StatusPill } from "./ui";

export const metadata = { title: "Overview" };

async function Notice({ searchParams }: { searchParams: PageProps<"/account">["searchParams"] }) {
  const params = await searchParams;
  const message = params.verified
    ? "Your email is confirmed. Welcome to Indiekraft."
    : params.password === "updated"
      ? "Your password has been updated."
      : null;
  return message ? <div className="mb-8"><FormMessage tone="success">{message}</FormMessage></div> : null;
}

async function Overview() {
  const user = await requireUser("/account");
  const [profile, orders, addresses] = await Promise.all([
    getProfile(user.id),
    listOrders(user.id, 3),
    listAddresses(user.id),
  ]);
  const defaultAddress = addresses.find((a) => a.is_default);
  return (
    <>
      <AccountHeading title={profile?.full_name ? `Hello, ${profile.full_name.split(" ")[0]}` : "Your account"} intro={user.email} />
      <section aria-labelledby="recent-orders" className="border-t border-line pt-8">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="recent-orders" className="text-micro uppercase tracking-[0.12em]">Recent orders</h2>
          <Link href="/account/orders" className="text-sm underline underline-offset-4">View all</Link>
        </div>
        {orders.length ? (
          <ul className="mt-4 divide-y divide-line">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <Link href={`/account/orders/${o.order_number}`} className="font-medium underline-offset-4 hover:underline">
                  {o.order_number}
                </Link>
                <span className="text-sm text-ink-2">{dateFormat.format(new Date(o.created_at))}</span>
                <StatusPill status={o.status} />
                <span>{formatINR(o.total_paise)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4"><EmptyState>No orders yet.</EmptyState></div>
        )}
      </section>
      <section aria-labelledby="default-address" className="mt-12 border-t border-line pt-8">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="default-address" className="text-micro uppercase tracking-[0.12em]">Default address</h2>
          <Link href="/account/addresses" className="text-sm underline underline-offset-4">Manage</Link>
        </div>
        {defaultAddress ? (
          <address className="mt-4 not-italic text-ink-2">
            {defaultAddress.name}, {defaultAddress.line1}, {defaultAddress.city}, {defaultAddress.state} {defaultAddress.pincode}
          </address>
        ) : (
          <p className="mt-4 text-ink-2">No saved address yet.</p>
        )}
      </section>
    </>
  );
}

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <>
      <Suspense>
        <Notice searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Overview />
      </Suspense>
    </>
  );
}
