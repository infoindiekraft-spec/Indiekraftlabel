import type { Metadata } from "next";
import { Suspense } from "react";
import { Container, Eyebrow } from "@/components/ui/container";
import { getFacets, listProducts } from "@/database/catalogue";
import { ProductResults } from "@/features/catalogue/product-results";
import { parseProductQuery } from "@/features/catalogue/search-params";
import { SearchBox } from "@/features/catalogue/search-box";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <Container className="py-10 md:py-16">
      <Eyebrow>Search</Eyebrow>
      <h1 className="mt-3 font-display text-display-l">Find something</h1>
      <Suspense fallback={<div className="mt-8 h-14 bg-paper-2" />}>
        <SearchResults searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function SearchResults({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const query = parseProductQuery(await searchParams);
  const [result, facets] = await Promise.all([
    query.search ? listProducts({ ...query, pageSize: 12 }) : null,
    getFacets(),
  ]);
  return (
    <>
      <div className="mb-10 mt-8 max-w-2xl">
        <SearchBox initial={query.search ?? ""} />
      </div>
      {result ? (
        <>
          <p className="mb-6 text-sm text-ink-2" aria-live="polite">
            {result.total} {result.total === 1 ? "result" : "results"} for “{query.search}”
          </p>
          <ProductResults result={result} query={query} facets={facets} basePath="/search" />
        </>
      ) : (
        <p className="text-ink-2">Search by product name, colour, fabric or occasion.</p>
      )}
    </>
  );
}
