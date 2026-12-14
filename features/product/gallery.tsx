"use client";

import { ZoomIn } from "lucide-react";
import Image from "next/image";
import { type MouseEvent, useRef, useState } from "react";
import { Modal } from "@/components/ui/modal";
import type { ProductImage } from "@/types/catalogue";

/**
 * Desktop: thumbnails + main image with hover zoom (transform-origin follows the
 * pointer). Mobile: swipeable scroll-snap strip with position dots.
 * Any image opens a full-screen viewer with 2x zoom on click.
 */
export function ProductGallery({ images, name }: { images: ProductImage[]; name: string }) {
  const [active, setActive] = useState(0);
  const [hoverZoom, setHoverZoom] = useState<{ x: number; y: number } | null>(null);
  const [viewer, setViewer] = useState<number | null>(null);
  const [viewerZoom, setViewerZoom] = useState(false);
  const strip = useRef<HTMLDivElement>(null);

  if (!images.length) {
    return <div className="aspect-[4/5] bg-paper-2" aria-label={`${name}: no images yet`} />;
  }
  const current = images[active];

  function onMove(e: MouseEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    setHoverZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  }

  function onStripScroll() {
    const el = strip.current;
    if (!el) return;
    setActive(Math.round(el.scrollLeft / el.clientWidth));
  }

  return (
    <div>
      {/* Mobile strip */}
      <div className="md:hidden">
        <div
          ref={strip}
          onScroll={onStripScroll}
          className="-mx-gutter flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
          aria-label={`${name} images`}
          role="region"
        >
          {images.map((img, i) => (
            <button
              key={img.src}
              type="button"
              onClick={() => setViewer(i)}
              className="relative aspect-[4/5] w-full shrink-0 snap-center bg-paper-2"
              aria-label={`Open image ${i + 1} of ${images.length} full screen`}
            >
              <Image src={img.src} alt={img.alt} fill sizes="100vw" preload={i === 0} className="object-cover" />
            </button>
          ))}
        </div>
        {images.length > 1 && (
          <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
            {images.map((img, i) => (
              <span key={img.src} className={`h-1.5 rounded-full transition-all ${i === active ? "w-6 bg-ink" : "w-1.5 bg-line"}`} />
            ))}
          </div>
        )}
      </div>

      {/* Desktop */}
      <div className="hidden gap-4 md:grid md:grid-cols-[72px_1fr]">
        <ul className="flex flex-col gap-3" aria-label="Choose image">
          {images.map((img, i) => (
            <li key={img.src}>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-current={i === active}
                aria-label={`Show image ${i + 1}`}
                className={`relative block aspect-[4/5] w-full bg-paper-2 outline-offset-2 ${
                  i === active ? "outline outline-1 outline-ink" : "opacity-70 hover:opacity-100"
                }`}
              >
                <Image src={img.src} alt="" fill sizes="72px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onMouseMove={onMove}
          onMouseLeave={() => setHoverZoom(null)}
          onClick={() => setViewer(active)}
          className="group relative aspect-[4/5] cursor-zoom-in overflow-hidden bg-paper-2"
          aria-label="Open image full screen"
        >
          <Image
            src={current.src}
            alt={current.alt}
            fill
            sizes="(min-width: 1024px) 50vw, 60vw"
            preload
            className="object-cover transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={
              hoverZoom
                ? { transform: "scale(1.8)", transformOrigin: `${hoverZoom.x}% ${hoverZoom.y}%` }
                : undefined
            }
          />
          <span className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-paper/90 px-2.5 py-1.5 text-micro uppercase tracking-[0.12em] opacity-0 transition-opacity group-hover:opacity-100">
            <ZoomIn size={14} aria-hidden /> Zoom
          </span>
        </button>
      </div>

      <Modal
        open={viewer !== null}
        onClose={() => {
          setViewer(null);
          setViewerZoom(false);
        }}
        title={`${name} image viewer`}
        wide
      >
        {viewer !== null && (
          <div className="flex flex-col">
            <button
              type="button"
              onClick={() => setViewerZoom((z) => !z)}
              className={`relative aspect-[4/5] max-h-[80vh] w-full overflow-auto bg-paper-2 ${viewerZoom ? "cursor-zoom-out" : "cursor-zoom-in"}`}
              aria-label={viewerZoom ? "Zoom out" : "Zoom in"}
            >
              <Image
                src={images[viewer].src}
                alt={images[viewer].alt}
                fill
                sizes="100vw"
                className={`object-contain transition-transform duration-300 ${viewerZoom ? "scale-200" : ""}`}
              />
            </button>
            {images.length > 1 && (
              <div className="flex justify-center gap-2 p-3">
                {images.map((img, i) => (
                  <button
                    key={img.src}
                    type="button"
                    onClick={() => {
                      setViewer(i);
                      setViewerZoom(false);
                    }}
                    aria-label={`Image ${i + 1}`}
                    aria-current={i === viewer}
                    className={`relative h-16 w-12 bg-paper-2 ${i === viewer ? "outline outline-1 outline-ink" : "opacity-60"}`}
                  >
                    <Image src={img.src} alt="" fill sizes="48px" className="object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
