import Link from "next/link";
import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { listAddresses, MAX_ADDRESSES } from "@/database/account";
import { makeDefaultAddress, removeAddress } from "@/features/account/actions";
import { FormMessage } from "@/features/auth/components/form-parts";
import { requireUser } from "@/features/auth/session";
import { AccountHeading, EmptyState, Skeleton } from "../ui";

export const metadata = { title: "Addresses" };

async function Addresses({ searchParams }: { searchParams: PageProps<"/account/addresses">["searchParams"] }) {
  const user = await requireUser("/account/addresses");
  const [addresses, params] = await Promise.all([listAddresses(user.id), searchParams]);
  return (
    <>
      {params.saved ? <div className="mb-6"><FormMessage tone="success">Address saved.</FormMessage></div> : null}
      {params.error ? <div className="mb-6"><FormMessage tone="error">That change could not be made. Please try again.</FormMessage></div> : null}
      {addresses.length ? (
        <ul aria-label="Saved addresses" className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className="flex flex-col border border-line p-5">
              {a.is_default ? <p className="mb-2 text-micro uppercase tracking-[0.12em] text-olive">Default</p> : null}
              <address className="not-italic">
                <span className="font-medium">{a.name}</span>
                <br />
                {a.line1}
                {a.line2 ? <><br />{a.line2}</> : null}
                {a.landmark ? <><br />Near {a.landmark}</> : null}
                <br />
                {a.city}, {a.state} {a.pincode}
                <br />
                <span className="text-ink-2">{a.phone}</span>
              </address>
              <div className="mt-auto flex flex-wrap gap-x-5 gap-y-2 pt-5 text-sm">
                <Link href={`/account/addresses/${a.id}`} className="underline underline-offset-4" aria-label={`Edit address for ${a.name}, ${a.line1}`}>Edit</Link>
                {!a.is_default ? (
                  <form action={makeDefaultAddress}>
                    <input type="hidden" name="id" value={a.id} />
                    <button type="submit" className="underline underline-offset-4">Set as default</button>
                  </form>
                ) : null}
                <form action={removeAddress}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className="text-danger underline underline-offset-4" aria-label={`Remove address for ${a.name}, ${a.line1}`}>Remove</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState>No saved addresses yet.</EmptyState>
      )}
      {addresses.length < MAX_ADDRESSES ? (
        <LinkButton href="/account/addresses/new" className="mt-8">Add address</LinkButton>
      ) : (
        <p className="mt-8 text-sm text-ink-2">You have saved the maximum of {MAX_ADDRESSES} addresses.</p>
      )}
    </>
  );
}

export default function AddressesPage({ searchParams }: PageProps<"/account/addresses">) {
  return (
    <>
      <AccountHeading title="Addresses" intro="Saved delivery addresses for faster checkout." />
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Addresses searchParams={searchParams} />
      </Suspense>
    </>
  );
}
