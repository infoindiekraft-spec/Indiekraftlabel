import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { SampleBadge } from "@/components/ui/container";
import { listAdminCollections } from "@/database/admin/collections";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { mediaUrl } from "@/lib/media";

export const metadata = { title: "Collections" };

async function Collections({ searchParams }: { searchParams: PageProps<"/admin/collections">["searchParams"] }) {
  await requireStaff("/admin/collections");
  const [collections, sp] = await Promise.all([listAdminCollections(), searchParams]);
  return (
    <>
      <AdminHeading
        title="Collections"
        intro={`${collections.length} ${collections.length === 1 ? "collection" : "collections"}, in store order.`}
        action={<Link href="/admin/collections/new" className={buttonClass("primary")}>New collection</Link>}
      />
      {sp.deleted ? <p role="status" className="mb-6 border border-success px-4 py-3 text-sm text-success">Collection deleted.</p> : null}
      {collections.length ? (
        <ul className="divide-y divide-line border-y border-line">
          {collections.map((c) => (
            <li key={c.id} className="flex items-center gap-4 py-3">
              <span className="relative block aspect-[16/10] w-24 shrink-0 bg-paper-2">
                {c.banner_path ? <Image src={mediaUrl(c.banner_path)} alt="" fill sizes="96px" className="object-cover" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <Link href={`/admin/collections/${c.id}`} className="block truncate font-medium underline-offset-4 hover:underline">{c.name}</Link>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                  <span>/collections/{c.slug}</span>
                  <span>{c.products} {c.products === 1 ? "product" : "products"}</span>
                  <span>Position {c.sort_order}</span>
                  {c.is_sample ? <SampleBadge /> : null}
                </span>
              </span>
              <span className={`shrink-0 text-xs ${c.is_visible ? "text-success" : "text-ink-2"}`}>{c.is_visible ? "Visible" : "Hidden"}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-2">No collections yet.</p>
      )}
    </>
  );
}

export default function CollectionsPage({ searchParams }: PageProps<"/admin/collections">) {
  return (
    <Suspense fallback={<AdminSkeleton className="h-96" />}>
      <Collections searchParams={searchParams} />
    </Suspense>
  );
}
