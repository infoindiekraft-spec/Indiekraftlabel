import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getAddress } from "@/database/account";
import { AddressForm } from "@/features/account/components/address-form";
import { idSchema } from "@/features/account/schemas";
import { requireUser } from "@/features/auth/session";
import { AccountHeading, Skeleton } from "../../ui";

export const metadata = { title: "Edit address" };

async function Edit({ params }: { params: PageProps<"/account/addresses/[id]">["params"] }) {
  const { id } = await params;
  const user = await requireUser(`/account/addresses/${encodeURIComponent(id)}`);
  const parsed = idSchema.safeParse(id);
  const address = parsed.success ? await getAddress(user.id, parsed.data) : null;
  if (!address) notFound();
  return <AddressForm address={address} />;
}

export default function EditAddressPage({ params }: PageProps<"/account/addresses/[id]">) {
  return (
    <div className="max-w-2xl">
      <AccountHeading title="Edit address" />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Edit params={params} />
      </Suspense>
    </div>
  );
}
