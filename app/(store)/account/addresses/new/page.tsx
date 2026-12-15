import { Suspense } from "react";
import { AddressForm } from "@/features/account/components/address-form";
import { requireUser } from "@/features/auth/session";
import { AccountHeading, Skeleton } from "../../ui";

export const metadata = { title: "Add address" };

async function Guard() {
  await requireUser("/account/addresses/new");
  return <AddressForm />;
}

export default function NewAddressPage() {
  return (
    <div className="max-w-2xl">
      <AccountHeading title="Add address" />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Guard />
      </Suspense>
    </div>
  );
}
