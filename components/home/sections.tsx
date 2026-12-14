import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ScrollReveal } from "@/components/motion/scroll-reveal";
import { ProductCard } from "@/components/product/product-card";
import { buttonClass } from "@/components/ui/button";
import { Container, Eyebrow, SampleBadge } from "@/components/ui/container";
import { InstagramIcon } from "@/components/ui/instagram-icon";
import type {
  brandStory as BrandStoryContent,
  editorial as EditorialContent,
  socialGallery as SocialContent,
} from "@/features/content/site-content";
import { NewsletterForm } from "@/features/newsletter/newsletter-form";
import type { Category, Collection, Product } from "@/types/catalogue";

function SectionHeading({
  eyebrow,
  title,
  href,
  linkLabel = "View all",
}: {
  eyebrow?: string;
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div data-reveal className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:mb-12">
      <div className="min-w-0">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h2 className="mt-3 font-display text-display-m [overflow-wrap:anywhere]">{title}</h2>
      </div>
      {href && (
        <Link
          href={href}
          className="group inline-flex shrink-0 items-center gap-2 text-micro uppercase tracking-[0.12em]"
        >
          {linkLabel}
          <ArrowRight size={14} className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
        </Link>
      )}
    </div>
  );
}

export function FeaturedCollection({ collection }: { collection: Collection }) {
  return (
    <ScrollReveal as="section" className="py-24 md:py-40">
      <Container className="grid grid-cols-1 gap-10 md:grid-cols-12 md:items-end">
        <Link
          href={`/collections/${collection.slug}`}
          data-reveal
          className="group relative block aspect-[4/3] overflow-hidden bg-paper-2 md:col-span-7 md:aspect-[16/11]"
        >
          {collection.banner && (
            <div data-parallax="10" className="absolute -inset-y-[6%] inset-x-0">
              <Image
                src={collection.banner.src}
                alt={collection.banner.alt}
                fill
                sizes="(min-width: 768px) 58vw, 100vw"
                className="object-cover transition-transform duration-1000 ease-out group-hover:scale-[1.03]"
              />
            </div>
          )}
        </Link>
        <div className="min-w-0 md:col-span-4 md:col-start-9 md:pb-6">
          <div data-reveal>
            <Eyebrow>Featured collection</Eyebrow>
            <h2 className="mt-4 font-display text-display-m [overflow-wrap:anywhere]">{collection.name}</h2>
            {collection.isSample && (
              <div className="mt-3">
                <SampleBadge />
              </div>
            )}
          </div>
          <p data-reveal className="mt-6 max-w-sm text-ink-2">
            {collection.description}
          </p>
          <div data-reveal className="mt-8">
            <Link href={`/collections/${collection.slug}`} className={buttonClass("secondary")}>
              Explore the collection
            </Link>
          </div>
        </div>
      </Container>
    </ScrollReveal>
  );
}

/** Horizontal, swipeable product row using native scroll snapping (no scroll-jacking). */
export function ProductRail({
  eyebrow,
  title,
  href,
  products,
}: {
  eyebrow: string;
  title: string;
  href: string;
  products: Product[];
}) {
  if (!products.length) return null;
  return (
    <ScrollReveal as="section" className="py-16 md:py-24">
      <Container>
        <SectionHeading eyebrow={eyebrow} title={title} href={href} />
      </Container>
      <div
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-[var(--gutter)] px-gutter pb-4 md:gap-6 [scrollbar-width:thin]"
        role="list"
        aria-label={title}
      >
        {products.map((p) => (
          <div key={p.id} role="listitem" data-reveal className="w-[68vw] shrink-0 snap-start sm:w-[40vw] lg:w-[23vw]">
            <ProductCard product={p} sizes="(min-width: 1024px) 23vw, (min-width: 640px) 40vw, 68vw" />
          </div>
        ))}
      </div>
    </ScrollReveal>
  );
}

export function ProductGrid({
  eyebrow,
  title,
  href,
  products,
}: {
  eyebrow: string;
  title: string;
  href: string;
  products: Product[];
}) {
  if (!products.length) return null;
  return (
    <ScrollReveal as="section" className="py-16 md:py-24">
      <Container>
        <SectionHeading eyebrow={eyebrow} title={title} href={href} />
        <ul className="grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-4">
          {products.map((p) => (
            <li key={p.id} data-reveal>
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      </Container>
    </ScrollReveal>
  );
}

export function BrandStory({ content }: { content: typeof BrandStoryContent }) {
  return (
    <ScrollReveal as="section" className="bg-paper-2 py-24 md:py-40">
      <Container className="grid grid-cols-1 gap-12 md:grid-cols-12 md:items-center">
        <div className="relative aspect-[4/5] overflow-hidden md:col-span-5" data-reveal>
          <div data-parallax="12" className="absolute -inset-y-[8%] inset-x-0">
            <Image src={content.image.src} alt={content.image.alt} fill sizes="(min-width: 768px) 42vw, 100vw" className="object-cover" />
          </div>
        </div>
        <div className="md:col-span-6 md:col-start-7">
          <div data-reveal>
            <Eyebrow>{content.eyebrow}</Eyebrow>
            <h2 className="mt-4 font-display text-display-l">{content.title}</h2>
          </div>
          {content.body.map((para) => (
            <p key={para} data-reveal className="mt-6 max-w-lg text-lg text-ink-2">
              {para}
            </p>
          ))}
          <div data-reveal className="mt-10">
            <Link href={content.cta.href} className={buttonClass("ghost")}>
              {content.cta.label} <ArrowRight size={14} aria-hidden />
            </Link>
          </div>
        </div>
      </Container>
    </ScrollReveal>
  );
}

export function EditorialCampaign({ content }: { content: typeof EditorialContent }) {
  const [tall, wide] = content.images;
  return (
    <ScrollReveal as="section" className="py-24 md:py-40">
      <Container className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <div className="md:col-span-5 md:row-span-2">
          <div data-reveal className="relative aspect-[4/5] overflow-hidden bg-paper-2">
            <div data-parallax="14" className="absolute -inset-y-[8%] inset-x-0">
              <Image src={tall.src} alt={tall.alt} fill sizes="(min-width: 768px) 42vw, 100vw" className="object-cover" />
            </div>
          </div>
        </div>
        <div className="md:col-span-6 md:col-start-7 md:pt-16">
          <div data-reveal>
            <Eyebrow>{content.eyebrow}</Eyebrow>
            <h2 className="mt-4 font-display text-display-l">{content.title}</h2>
          </div>
          <p data-reveal className="mt-6 max-w-md text-ink-2">
            {content.body}
          </p>
          <div data-reveal className="mt-8">
            <Link href={content.cta.href} className={buttonClass("primary")}>
              {content.cta.label}
            </Link>
          </div>
        </div>
        <div className="md:col-span-6 md:col-start-7 md:self-end">
          <div data-reveal className="relative aspect-[16/11] overflow-hidden bg-paper-2">
            <div data-parallax="8" className="absolute -inset-y-[6%] inset-x-0">
              <Image src={wide.src} alt={wide.alt} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
            </div>
          </div>
        </div>
      </Container>
    </ScrollReveal>
  );
}

export function ShopByCategory({ categories }: { categories: Category[] }) {
  if (!categories.length) return null;
  return (
    <ScrollReveal as="section" className="py-16 md:py-24">
      <Container>
        <SectionHeading eyebrow="Shop by category" title="Find your piece" href="/collections/all" linkLabel="Shop all" />
        <ul className="grid grid-cols-2 gap-4 md:gap-6 lg:grid-cols-4">
          {categories.map((c) => (
            <li key={c.slug} data-reveal>
              <Link href={`/collections/all?category=${c.slug}`} className="group block">
                <div className="relative aspect-[4/5] overflow-hidden bg-paper-2">
                  {c.image && (
                    <Image
                      src={c.image.src}
                      alt={c.image.alt}
                      fill
                      sizes="(min-width: 1024px) 25vw, 50vw"
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                  )}
                </div>
                <p className="mt-3 flex items-center justify-between font-display text-xl md:text-2xl">
                  {c.name}
                  <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </ScrollReveal>
  );
}

export function SocialGallery({
  images,
  handle,
  url,
}: {
  images: typeof SocialContent;
  handle: string;
  url: string;
}) {
  return (
    <ScrollReveal as="section" className="py-16 md:py-24">
      <Container>
        <SectionHeading eyebrow="Follow along" title={handle} href={url} linkLabel="Instagram" />
        <ul className="grid grid-cols-3 gap-2 md:grid-cols-6 md:gap-3">
          {images.map((img) => (
            <li key={img.src} data-reveal>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative block aspect-square overflow-hidden bg-paper-2"
                aria-label={`${img.alt}, opens Instagram`}
              >
                <Image src={img.src} alt="" fill sizes="(min-width: 768px) 16vw, 33vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                <span className="absolute inset-0 flex items-center justify-center bg-ink/0 text-paper opacity-0 transition-all duration-300 group-hover:bg-ink/30 group-hover:opacity-100">
                  <InstagramIcon size={22} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Container>
    </ScrollReveal>
  );
}

export function NewsletterSection() {
  return (
    <ScrollReveal as="section" className="border-t border-line py-24 md:py-32">
      <Container className="grid grid-cols-1 gap-10 md:grid-cols-12 md:items-end">
        <div data-reveal className="md:col-span-6">
          <Eyebrow>Newsletter</Eyebrow>
          <h2 className="mt-4 font-display text-display-l">First to know.</h2>
          <p className="mt-4 max-w-md text-ink-2">New collections, editorials and restocks, by email.</p>
        </div>
        <div data-reveal className="md:col-span-5 md:col-start-8">
          <NewsletterForm />
        </div>
      </Container>
    </ScrollReveal>
  );
}
