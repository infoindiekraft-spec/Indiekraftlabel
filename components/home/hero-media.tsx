"use client";

import { type ReactNode, useRef } from "react";
import { gsap, MOTION_QUERIES, useGSAP } from "@/lib/gsap";

/**
 * Hero image motion: a slow settle-in zoom on load and a gentle parallax while
 * scrolling past. Desktop only for parallax; nothing at all with reduced motion.
 */
export function HeroMedia({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.full, () => {
        gsap.fromTo("[data-hero-img]", { scale: 1.08 }, { scale: 1, duration: 1.8, ease: "power3.out" });
        gsap.to("[data-hero-layer]", {
          yPercent: 12,
          ease: "none",
          scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true },
        });
      });
      mm.add(MOTION_QUERIES.lite, () => {
        gsap.fromTo("[data-hero-img]", { scale: 1.04 }, { scale: 1, duration: 1.4, ease: "power3.out" });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <div ref={root} className="absolute inset-0 overflow-hidden">
      <div data-hero-layer className="absolute inset-0 will-change-transform">
        <div data-hero-img className="absolute inset-0 will-change-transform">
          {children}
        </div>
      </div>
    </div>
  );
}
