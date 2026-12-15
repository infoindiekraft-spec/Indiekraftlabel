"use client";

import { Heart } from "lucide-react";
import { toggleWishlist, useWishlist } from "./wishlist-store";

export function WishlistButton({
  slug,
  name,
  className = "",
  withLabel = false,
}: {
  slug: string;
  name: string;
  className?: string;
  withLabel?: boolean;
}) {
  const { slugs } = useWishlist();
  const saved = slugs.includes(slug);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void toggleWishlist(slug);
      }}
      aria-pressed={saved}
      aria-label={withLabel ? undefined : saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      className={`inline-flex items-center gap-2 ${className}`}
    >
      <Heart
        size={18}
        strokeWidth={1.5}
        className={saved ? "fill-ink" : "fill-transparent"}
        aria-hidden
      />
      {withLabel && <span className="text-micro uppercase tracking-[0.12em]">{saved ? "Saved" : "Save"}</span>}
    </button>
  );
}
