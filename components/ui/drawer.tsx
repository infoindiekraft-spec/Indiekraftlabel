"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactNode, useRef } from "react";
import { useDialogBehaviour } from "@/hooks/use-dialog-behaviour";

type Side = "left" | "right" | "bottom";

const panelPosition: Record<Side, string> = {
  left: "inset-y-0 left-0 w-[min(88vw,420px)]",
  right: "inset-y-0 right-0 w-[min(92vw,460px)]",
  bottom: "inset-x-0 bottom-0 max-h-[85vh] w-full",
};

const offscreen: Record<Side, { x?: string; y?: string }> = {
  left: { x: "-100%" },
  right: { x: "100%" },
  bottom: { y: "100%" },
};

export function Drawer({
  open,
  onClose,
  side = "right",
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  side?: Side;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useDialogBehaviour(open, ref, onClose);

  const from = reduce ? { opacity: 0 } : { ...offscreen[side] };
  const to = reduce ? { opacity: 1 } : { x: 0, y: 0 };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-ink/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            aria-hidden
          />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            className={`absolute flex flex-col bg-paper shadow-xl outline-none ${panelPosition[side]}`}
            initial={from}
            animate={to}
            exit={from}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="text-micro uppercase tracking-[0.12em]">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                className="-mr-2 p-2"
                aria-label={`Close ${title.toLowerCase()}`}
              >
                <X size={20} strokeWidth={1.5} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{children}</div>
            {footer && <div className="border-t border-line p-5">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
