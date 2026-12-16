import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ProductCard } from "@/components/product/product-card";
import { Price } from "@/components/product/price";
import { Container, Eyebrow, SampleBadge } from "@/components/ui/container";
import { getProductBySlug, getRelatedProducts, listCategories, listProductSlugs } from "@/database/catalogue";
import { ProductGallery } from "@/features/product/gallery";
import { PurchasePanel } from "@/features/product/purchase-panel";
import { RecentlyViewed } from "@/features/product/recently-viewed";
import { SizeGuide } from "@/features/product/size-guide";
import { PincodeChecker } from "@/features/shipping/pincode-checker";
import { WishlistButton } from "@/features/wishlist/wishlist-button";
import { isInStock, sortSizes } from "@/lib/catalogue";
import type { Product } from "@/types/catalogue";

/**
 * Products and collections are added in the admin at any time, so most slugs are unknown at
 * build. Let those render on request (from the cached catalogue) instead of failing the
 * runtime prerender; slugs from generateStaticParams are still built ahead of time.
 */
export const instant = false;

/** Next.js needs at least one entry; before the first product exists this one shows not found. */
const NO_PRODUCTS_YET = "no-products-yet";

export async function generateStaticParams() {
  const slugs = await listProductSlugs();
  return (slugs.length ? slugs : [NO_PRODUCTS_YET]).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return {};
  const image = product.images[0];
  return {
    title: product.name,
    description: product.description.slice(0, 160),
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      title: product.name,
      description: product.description.slice(0, 160),
      images: image ? [{ url: image.src, width: image.width, height: image.height, alt: image.alt }] : [],
    },
  };
}

function productJsonLd(product: Product) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description,
    image: product.images.map((i) => i.src),
    brand: { "@type": "Brand", name: "Indiekraft" },
    ...(product.price !== null && {
      offers: {
        "@type": "Offer",
        priceCurrency: "INR",
        price: (product.price / 100).toFixed(2),
        availability: isInStock(product) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        url: `/products/${product.slug}`,
      },
    }),
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const [related, categories] = await Promise.all([getRelatedProducts(product), listCategories()]);
  const category = categories.find((c) => c.slug === product.categorySlug);
  const sizes = sortSizes(product.variants.map((v) => v.size));

  return (
    <>
      <script
        type="application/ld+json"
        // JSON.stringify output; "<" escaped so product text cannot close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd(product)).replace(/</g, "\\u003c") }}
      />
      <Container className="py-6 md:py-10">
        <nav aria-label="Breadcrumb" className="text-xs text-ink-2">
          <ol className="flex flex-wrap gap-2">
            <li>
              <Link href="/collections/all" className="hover:underline">
                Shop
              </Link>
            </li>
            {category && (
              <>
                <li aria-hidden>/</li>
                <li>
                  <Link href={`/collections/all?category=${category.slug}`} className="hover:underline">
                    {category.name}
                  </Link>
                </li>
              </>
            )}
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">
              {product.name}
            </li>
          </ol>
        </nav>

        <div className="mt-6 grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-12">
          <div className="md:col-span-7">
            <ProductGallery images={product.images} name={product.name} />
          </div>

          <div className="md:col-span-5">
            <div className="md:sticky md:top-28">
              {product.isSample && <SampleBadge label="Sample product" />}
              <div className="mt-3 flex items-start justify-between gap-4">
                <h1 className="font-display text-display-m">{product.name}</h1>
                <WishlistButton slug={product.slug} name={product.name} className="mt-2 shrink-0 p-1" />
              </div>
              <Price price={product.price} mrp={product.mrp} className="mt-3 text-base" />
              {product.price !== null && (
                <p className="mt-1 text-xs text-ink-2">Taxes and shipping are shown at checkout.</p>
              )}

              <div className="mt-8">
                <PurchasePanel product={product} sizeGuide={<SizeGuide sizes={sizes} category={product.categorySlug} />} />
              </div>

              <div className="mt-6">
                <PincodeChecker price={product.price} />
              </div>

              <div className="mt-8 divide-y divide-line border-y border-line">
                <Details title="Description" open>
                  <p>{product.description}</p>
                  <p className="mt-2 text-xs">SKU: {product.sku}</p>
                </Details>
                {(product.material || product.care) && (
                  <Details title="Material and care">
                    {product.material && <p>Material: {product.material}</p>}
                    {product.care && <p className="mt-1">Care: {product.care}</p>}
                  </Details>
                )}
                <Details title="Shipping and returns">
                  <p>
                    See our{" "}
                    <Link href="/shipping-policy" className="underline underline-offset-4">
                      shipping policy
                    </Link>{" "}
                    and{" "}
                    <Link href="/return-policy" className="underline underline-offset-4">
                      return policy
                    </Link>
                    .
                  </p>
                </Details>
              </div>
            </div>
          </div>
        </div>
      </Container>

      {related.length > 0 && (
        <section className="py-16 md:py-24" aria-labelledby="related-heading">
          <Container>
            <Eyebrow>You may also like</Eyebrow>
            <h2 id="related-heading" className="mt-3 font-display text-display-m">
              Related pieces
            </h2>
            <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-4">
              {related.map((p) => (
                <li key={p.id}>
                  <ProductCard product={p} />
                </li>
              ))}
            </ul>
          </Container>
        </section>
      )}

      <RecentlyViewed currentSlug={product.slug} />
    </>
  );
}

function Details({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="group py-4" open={open}>
      <summary className="flex cursor-pointer list-none items-center justify-between text-micro uppercase tracking-[0.12em] [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden className="text-lg leading-none transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="mt-3 text-sm text-ink-2">{children}</div>
    </details>
  );
}
