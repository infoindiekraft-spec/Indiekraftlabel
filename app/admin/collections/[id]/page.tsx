import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SampleBadge } from "@/components/ui/container";
import { getAdminCollection } from "@/database/admin/collections";
import { BannerEditor } from "@/features/admin/collections/components/banner-editor";
import { CollectionForm, DeleteCollection } from "@/features/admin/collections/components/collection-form";
import { CollectionProducts } from "@/features/admin/collections/components/collection-products";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { idSchema } from "@/features/admin/products/schemas";

export const metadata = { title: "Edit collection" };

async function EditCollection({ params, searchParams }: { params: PageProps<"/admin/collections/[id]">["params"]; searchParams: PageProps<"/admin/collections/[id]">["searchParams"] }) {
  const { id } = await params;
  await requireStaff(`/admin/collections/${id}`);
  if (!idSchema.safeParse(id).success) notFound();
  const collection = await getAdminCollection(id);
  if (!collection) notFound();
  const created = Boolean((await searchParams).created);

  return (
    <>
      <AdminHeading
        title={collection.name}
        intro={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>{collection.is_visible ? "Visible in the store" : "Hidden from the store"}</span>
            {collection.is_sample ? <SampleBadge /> : null}
            {collection.is_visible ? (
              <Link href={`/collections/${collection.slug}`} className="text-ink underline underline-offset-4">View in store</Link>
            ) : null}
          </span>
        }
      />
      {created ? <p role="status" className="mb-8 border border-success px-4 py-3 text-sm text-success">Collection created. Add a banner and products below.</p> : null}
      <div className="max-w-4xl space-y-14">
        <section aria-labelledby="collection-products-heading">
          <h2 id="collection-products-heading" className="mb-2 font-display text-2xl">Products</h2>
          <p className="mb-6 text-sm text-ink-2">The order here is the collection page&apos;s &ldquo;Recommended&rdquo; order (sold-out products move to the end).</p>
          <CollectionProducts collectionId={collection.id} initialProducts={collection.products} />
        </section>
        <section aria-labelledby="banner-heading">
          <h2 id="banner-heading" className="mb-6 font-display text-2xl">Banner</h2>
          <BannerEditor collectionId={collection.id} name={collection.name} initialBanner={collection.banner_path} />
        </section>
        <section aria-labelledby="collection-details-heading">
          <h2 id="collection-details-heading" className="mb-6 font-display text-2xl">Details</h2>
          <CollectionForm collection={collection} />
        </section>
        <DeleteCollection id={collection.id} />
      </div>
    </>
  );
}

export default function EditCollectionPage({ params, searchParams }: PageProps<"/admin/collections/[id]">) {
  return (
    <>
      <Link href="/admin/collections" className="mb-6 inline-block text-sm underline underline-offset-4">← All collections</Link>
      <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
        <EditCollection params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
