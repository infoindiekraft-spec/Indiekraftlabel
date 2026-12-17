"use client";

import { Ruler } from "lucide-react";
import { useState } from "react";
import { Modal } from "@/components/ui/modal";

/**
 * Size guide. Indiekraft's real measurements are not known yet, so the table
 * shows the structure with empty cells instead of invented numbers.
 * Owner to supply measurements per category (Owner input needed in PROGRESS.md).
 */
export function SizeGuide({ sizes, category }: { sizes: string[]; category: string }) {
  const [open, setOpen] = useState(false);
  const isBottoms = category === "trousers";
  const columns = isBottoms ? ["Waist", "Hip", "Inseam"] : ["Chest", "Length", "Shoulder"];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-xs underline underline-offset-4"
      >
        <Ruler size={14} aria-hidden /> Size guide
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Size guide">
        <div className="p-6 md:p-8">
          <h2 className="font-display text-2xl">Size guide</h2>
          <p className="mt-2 border border-olive/50 bg-paper-2 p-3 text-xs text-olive">
            Measurements not yet provided. Indiekraft will publish exact garment measurements here.
          </p>
          <table className="mt-6 w-full text-left text-sm">
            <caption className="sr-only">Garment measurements in centimetres</caption>
            <thead>
              <tr className="border-b border-line text-micro uppercase tracking-[0.12em] text-ink-2">
                <th scope="col" className="py-2">
                  Size
                </th>
                {columns.map((c) => (
                  <th key={c} scope="col" className="py-2">
                    {c} (cm)
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sizes.map((s) => (
                <tr key={s} className="border-b border-line">
                  <th scope="row" className="py-2 font-normal">
                    {s}
                  </th>
                  {columns.map((c) => (
                    <td key={c} className="py-2 text-ink-2">
                      <span aria-label="not yet provided">—</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="mt-8 text-micro uppercase tracking-[0.12em]">How to measure</h3>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-2">
            {isBottoms ? (
              <>
                <li>Waist: measure around your natural waistline.</li>
                <li>Inseam: from the crotch seam to the bottom of the leg.</li>
              </>
            ) : (
              <>
                <li>Chest: measure around the fullest part of your chest, under the arms.</li>
                <li>Length: from the highest point of the shoulder to the hem.</li>
              </>
            )}
          </ul>
        </div>
      </Modal>
    </>
  );
}
