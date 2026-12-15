import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SampleBadge } from "@/components/ui/container";
import { listProductImages } from "@/database/admin/media";
import { getAdminProduct, listCategoriesForAdmin } from "@/database/admin/products";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { PhotoManager } from "@/features/admin/products/components/photo-manager";
import { ProductForm } from "@/features/admin/products/components/product-form";
import { StatusPanel } from "@/features/admin/products/components/status-panel";
import { VariantsEditor } from "@/features/admin/products/components/variants-editor";
import { idSchema } from "@/features/admin/products/schemas";

export const metadata = { title: "Edit product" };

async function EditProduct({ params, searchParams }: { params: PageProps<"/admin/products/[id]">["params"]; searchParams: PageProps<"/admin/products/[id]">["searchParams"] }) {
  const { id } = await params;
  await requireStaff(`/admin/products/${id}`);
  if (!idSchema.safeParse(id).success) notFound();
  const [product, categories, images] = await Promise.all([getAdminProduct(id), listCategoriesForAdmin(), listProductImages(id)]);
  if (!product) notFound();
  const created = Boolean((await searchParams).created);
  const activeSizes = product.product_variants.filter((v) => v.is_active);
  const stock = activeSizes.reduce((n, v) => n + Math.max((v.inventory?.on_hand ?? 0) - (v.inventory?.reserved ?? 0), 0), 0);

  return (
    <>
      <AdminHeading
        title={product.name}
        intro={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>{product.sku}</span>
            {product.is_sample ? <SampleBadge /> : null}
            {product.status === "active" ? (
              <Link href={`/products/${product.slug}`} className="text-ink underline underline-offset-4">View in store</Link>
            ) : null}
          </span>
        }
      />
      {created ? <p role="status" className="mb-8 border border-success px-4 py-3 text-sm text-success">Draft created. Add photos and sizes below, then publish when it&apos;s ready.</p> : null}
      <div className="grid grid-cols-1 gap-12 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-14">
          <section aria-labelledby="details-heading">
            <h2 id="details-heading" className="mb-6 font-display text-2xl">Details and price</h2>
            <ProductForm product={product} categories={categories} />
          </section>
          <section aria-labelledby="photos-heading">
            <h2 id="photos-heading" className="mb-2 font-display text-2xl">Photos</h2>
            <p className="mb-6 text-sm text-ink-2">The first photo is the main photo, shown on product cards and first on the product page.</p>
            <PhotoManager productId={product.id} productName={product.name} initialImages={images} />
          </section>
          <section aria-labelledby="sizes-heading">
            <h2 id="sizes-heading" className="mb-2 font-display text-2xl">Sizes and stock</h2>
            <p className="mb-6 text-sm text-ink-2">Each size in each colour has its own SKU and stock. Leave the price empty to use the product price.</p>
            <VariantsEditor product={product} />
          </section>
        </div>
        <aside className="order-first xl:order-none xl:sticky xl:top-8 xl:self-start">
          <StatusPanel
            id={product.id}
            status={product.status}
            readiness={{ hasPrice: product.price_paise != null, activeSizes: activeSizes.length, photos: images.length, stock }}
          />
        </aside>
      </div>
    </>
  );
}

export default function EditProductPage({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  return (
    <>
      <Link href="/admin/products" className="mb-6 inline-block text-sm underline underline-offset-4">← All products</Link>
      <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
        <EditProduct params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
