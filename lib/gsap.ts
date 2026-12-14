"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/** Media queries shared by all GSAP animations (see docs/DESIGN_SYSTEM.md, Motion). */
export const MOTION_QUERIES = {
  full: "(min-width: 768px) and (prefers-reduced-motion: no-preference)",
  lite: "(max-width: 767px) and (prefers-reduced-motion: no-preference)",
  reduced: "(prefers-reduced-motion: reduce)",
} as const;

export { gsap, ScrollTrigger, useGSAP };
