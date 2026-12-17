import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { SampleBadge } from "@/components/ui/container";
import { isInStock } from "@/lib/catalogue";
import { WishlistButton } from "@/features/wishlist/wishlist-button";
import { discountPercent } from "@/lib/money";
import type { Product } from "@/types/catalogue";
import { Price } from "./price";

export function ProductCard({
  product,
  sizes = "(min-width: 1024px) 25vw, 50vw",
  preload = false,
  actions,
}: {
  product: Product;
  sizes?: string;
  preload?: boolean;
  /** Optional interactive controls (quick add / quick view) rendered over the image. */
  actions?: ReactNode;
}) {
  const [primary, secondary] = product.images;
  const inStock = isInStock(product);
  const onSale =
    product.price !== null && product.mrp !== null && discountPercent(product.mrp, product.price) > 0;
  const colours = [...new Map(product.variants.map((v) => [v.colour, v.colourHex])).entries()];

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[4/5] overflow-hidden bg-paper-2">
        <Link href={`/products/${product.slug}`} aria-label={product.name} className="absolute inset-0">
          {primary && (
            <Image
              src={primary.src}
              alt={primary.alt}
              fill
              sizes={sizes}
              preload={preload}
              className={`object-cover transition-[opacity,transform] duration-700 ease-out group-hover:scale-[1.03] ${
                secondary ? "group-hover:opacity-0" : ""
              }`}
            />
          )}
          {secondary && (
            <Image
              src={secondary.src}
              alt=""
              fill
              sizes={sizes}
              className="object-cover opacity-0 transition-opacity duration-700 ease-out group-hover:opacity-100"
            />
          )}
        </Link>
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
          {!inStock && <Badge>Sold out</Badge>}
          {inStock && product.isNewArrival && <Badge>New</Badge>}
          {inStock && onSale && <Badge tone="olive">Sale</Badge>}
          {product.isSample && <SampleBadge />}
        </div>
        <WishlistButton
          slug={product.slug}
          name={product.name}
          className="absolute right-2 top-2 p-2"
        />
        {actions}
      </div>
      <div className="mt-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm">
            <Link href={`/products/${product.slug}`} className="hover:underline">
              {product.name}
            </Link>
          </h3>
          <Price price={product.price} mrp={product.mrp} className="mt-1" />
        </div>
      </div>
      {colours.length > 1 && (
        <ul className="mt-2 flex gap-1.5" aria-label={`${colours.length} colours`}>
          {colours.map(([name, hex]) => (
            <li key={name} title={name} className="h-3 w-3 rounded-full border border-line" style={{ background: hex }}>
              <span className="sr-only">{name}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

function Badge({ children, tone = "ink" }: { children: ReactNode; tone?: "ink" | "olive" }) {
  return (
    <span
      className={`px-2 py-1 text-[10px] uppercase tracking-[0.12em] ${
        tone === "olive" ? "bg-olive text-paper" : "bg-paper text-ink"
      }`}
    >
      {children}
    </span>
  );
}
