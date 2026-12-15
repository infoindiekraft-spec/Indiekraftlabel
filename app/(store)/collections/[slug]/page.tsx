import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Container, Eyebrow, SampleBadge } from "@/components/ui/container";
import { getCollectionBySlug, getFacets, listCollections, listProducts } from "@/database/catalogue";
import { ProductResults } from "@/features/catalogue/product-results";
import { parseProductQuery } from "@/features/catalogue/search-params";

/** "all" is a virtual collection covering the whole catalogue. */
const ALL = { slug: "all", name: "All products", description: "", isSample: false };

async function resolveCollection(slug: string) {
  if (slug === ALL.slug) return ALL;
  return getCollectionBySlug(slug);
}

/**
 * Products and collections are added in the admin at any time, so most slugs are unknown at
 * build. Let those render on request (from the cached catalogue) instead of failing the
 * runtime prerender; slugs from generateStaticParams are still built ahead of time.
 */
export const instant = false;

export async function generateStaticParams() {
  const collections = await listCollections();
  return [{ slug: ALL.slug }, ...collections.map((c) => ({ slug: c.slug }))];
}

export async function generateMetadata({ params }: PageProps<"/collections/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const collection = await resolveCollection(slug);
  if (!collection) return {};
  return {
    title: collection.name,
    description: collection.description || `Shop ${collection.name} at Indiekraft.`,
    alternates: { canonical: `/collections/${slug}` },
  };
}

export default async function CollectionPage({ params, searchParams }: PageProps<"/collections/[slug]">) {
  const { slug } = await params;
  const collection = await resolveCollection(slug);
  if (!collection) notFound();

  return (
    <Container className="py-10 md:py-16">
      <nav aria-label="Breadcrumb" className="text-xs text-ink-2">
        <ol className="flex gap-2">
          <li>
            <Link href="/collections" className="hover:underline">
              Collections
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page">{collection.name}</li>
        </ol>
      </nav>
      <header className="mb-10 mt-6 md:mb-14">
        <Eyebrow>Collection</Eyebrow>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <h1 className="font-display text-display-l">{collection.name}</h1>
          {collection.isSample && <SampleBadge />}
        </div>
        {collection.description && <p className="mt-4 max-w-xl text-ink-2">{collection.description}</p>}
      </header>

      <Suspense fallback={<ResultsSkeleton />}>
        <Results slug={slug} searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function Results({
  slug,
  searchParams,
}: {
  slug: string;
  searchParams: PageProps<"/collections/[slug]">["searchParams"];
}) {
  const query = parseProductQuery(await searchParams);
  const collection = slug === ALL.slug ? undefined : slug;
  const [result, facets] = await Promise.all([
    listProducts({ ...query, collection, pageSize: 12 }),
    getFacets(collection),
  ]);
  return <ProductResults result={result} query={query} facets={facets} basePath={`/collections/${slug}`} />;
}

function ResultsSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[240px_1fr] lg:gap-12" aria-busy="true" aria-label="Loading products">
      <div className="hidden h-96 bg-paper-2 lg:block" />
      <ul className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="aspect-[4/5] animate-pulse bg-paper-2" />
        ))}
      </ul>
    </div>
  );
}
