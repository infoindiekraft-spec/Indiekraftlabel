import Link from "next/link";
import { Suspense } from "react";
import { CollectionForm } from "@/features/admin/collections/components/collection-form";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";

export const metadata = { title: "New collection" };

async function NewCollection() {
  await requireStaff("/admin/collections/new");
  return <CollectionForm />;
}

export default function NewCollectionPage() {
  return (
    <>
      <Link href="/admin/collections" className="mb-6 inline-block text-sm underline underline-offset-4">← All collections</Link>
      <AdminHeading title="New collection" intro="Name it first. The banner and products come next." />
      <Suspense fallback={<AdminSkeleton className="h-96" />}>
        <NewCollection />
      </Suspense>
    </>
  );
}
