"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ElementType } from "react";

/**
 * Reveals text word by word (or letter by letter) from behind a mask on mount.
 * Only transform/opacity animate, and each mask has a fixed line box, so there
 * is no layout shift. Reduced motion: a short fade instead.
 */
export function SplitReveal({
  lines,
  as: Tag = "span",
  by = "word",
  delay = 0,
  stagger = 0.06,
  className = "",
}: {
  lines: string[];
  as?: ElementType;
  by?: "word" | "letter";
  delay?: number;
  stagger?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  let index = 0;

  return (
    <Tag className={className} aria-label={lines.join(" ")}>
      {lines.map((line, li) => (
        <span key={li} className="block" aria-hidden>
          {(by === "word" ? line.split(" ") : [...line]).map((part, pi, arr) => {
            const i = index++;
            const gap = by === "word" && pi < arr.length - 1 ? " " : "";
            return (
              <span key={pi} className="inline-block overflow-hidden -mb-[0.2em] pb-[0.28em] align-bottom">
                <motion.span
                  className="inline-block will-change-transform"
                  // The server always renders the masked start state; animate
                  // both properties so reduced motion still ends fully visible.
                  initial={{ y: "135%", opacity: 0 }}
                  animate={{ y: "0%", opacity: 1 }}
                  transition={
                    reduce
                      ? { y: { duration: 0 }, opacity: { duration: 0.2 } }
                      : {
                          y: { duration: 0.9, delay: delay + i * stagger, ease: [0.22, 1, 0.36, 1] },
                          opacity: { duration: 0.3, delay: delay + i * stagger },
                        }
                  }
                >
                  {part}
                  {gap}
                </motion.span>
              </span>
            );
          })}
        </span>
      ))}
    </Tag>
  );
}
