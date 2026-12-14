"use client";

import { type ReactNode, useRef } from "react";
import { gsap, MOTION_QUERIES, ScrollTrigger, useGSAP } from "@/lib/gsap";

/**
 * Staggers in every `[data-reveal]` descendant as the block scrolls into view.
 * Elements marked `[data-parallax]` drift slightly while scrolling (desktop).
 * Only transform/opacity change, so layout never shifts. Reduced motion: no animation.
 */
export function ScrollReveal({
  children,
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section";
}) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      const reveal = (distance: number, stagger: number) => {
        const items = gsap.utils.toArray<HTMLElement>("[data-reveal]");
        if (!items.length) return;
        gsap.set(items, { opacity: 0, y: distance });
        ScrollTrigger.batch(items, {
          start: "top 88%",
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, { opacity: 1, y: 0, duration: 0.9, ease: "power3.out", stagger }),
        });
      };
      mm.add(MOTION_QUERIES.full, () => {
        reveal(40, 0.08);
        gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
          const amount = Number(el.dataset.parallax) || 8;
          gsap.fromTo(
            el,
            { yPercent: -amount / 2 },
            {
              yPercent: amount / 2,
              ease: "none",
              scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true },
            },
          );
        });
      });
      mm.add(MOTION_QUERIES.lite, () => reveal(20, 0.05));
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <Tag ref={root} className={className}>
      {children}
    </Tag>
  );
}
