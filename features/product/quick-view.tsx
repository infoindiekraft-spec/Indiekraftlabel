"use client";

import { Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Price } from "@/components/product/price";
import { SampleBadge } from "@/components/ui/container";
import { Modal } from "@/components/ui/modal";
import type { Product } from "@/types/catalogue";
import { PurchasePanel } from "./purchase-panel";

/** Quick view / quick add, shown over a product card's image. */
export function QuickViewButton({ product }: { product: Product }) {
  const [open, setOpen] = useState(false);
  const image = product.images[0];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center bg-paper text-ink transition-opacity duration-300 md:inset-x-2 md:bottom-2 md:h-10 md:w-auto md:translate-y-1 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100 md:focus-visible:translate-y-0 md:focus-visible:opacity-100"
        aria-label={`Quick view ${product.name}`}
      >
        <Plus size={18} strokeWidth={1.5} className="md:hidden" aria-hidden />
        <span className="hidden text-micro uppercase tracking-[0.12em] md:inline">Quick view</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={product.name} wide>
        <div className="grid md:grid-cols-2">
          <div className="relative hidden aspect-[4/5] bg-paper-2 md:block">
            {image && <Image src={image.src} alt={image.alt} fill sizes="448px" className="object-cover" />}
          </div>
          <div className="p-5 md:p-8">
            {product.isSample && <SampleBadge />}
            <h2 className="mt-2 pr-8 font-display text-2xl">{product.name}</h2>
            <Price price={product.price} mrp={product.mrp} className="mt-2 text-base" />
            <div className="mt-6">
              <PurchasePanel
                product={product}
                showQuantity={false}
                showBuyNow={false}
                onAdded={() => setOpen(false)}
              />
            </div>
            <Link
              href={`/products/${product.slug}`}
              className="mt-4 inline-block text-xs underline underline-offset-4"
            >
              View full details
            </Link>
          </div>
        </div>
      </Modal>
    </>
  );
}
