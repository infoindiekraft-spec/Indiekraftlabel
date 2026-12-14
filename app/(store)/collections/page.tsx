import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Container, Eyebrow, SampleBadge } from "@/components/ui/container";
import { listCollections } from "@/database/catalogue";

export const metadata: Metadata = {
  title: "Collections",
  description: "Browse every Indiekraft collection.",
};

export default async function CollectionsPage() {
  const collections = await listCollections();
  return (
    <Container className="py-12 md:py-20">
      <Eyebrow>Shop</Eyebrow>
      <h1 className="mt-3 font-display text-display-l">Collections</h1>

      <ul className="mt-12 grid gap-x-6 gap-y-14 md:grid-cols-2">
        <li>
          <Link href="/collections/all" className="group block">
            <div className="flex aspect-[16/10] items-end bg-ink p-6 text-paper md:p-10">
              <span className="font-display text-display-m">All products</span>
            </div>
            <p className="mt-4 text-sm underline-offset-4 group-hover:underline">Shop everything</p>
          </Link>
        </li>
        {collections.map((c) => (
          <li key={c.slug}>
            <Link href={`/collections/${c.slug}`} className="group block">
              <div className="relative aspect-[16/10] overflow-hidden bg-paper-2">
                {c.banner && (
                  <Image
                    src={c.banner.src}
                    alt={c.banner.alt}
                    fill
                    sizes="(min-width: 768px) 50vw, 100vw"
                    className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                )}
              </div>
              <div className="mt-4 flex items-center gap-3">
                <h2 className="font-display text-2xl">{c.name}</h2>
                {c.isSample && <SampleBadge />}
              </div>
              <p className="mt-1 text-sm text-ink-2">{c.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}
