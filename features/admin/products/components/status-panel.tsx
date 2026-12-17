"use client";

import { useState } from "react";
import type { ProductStatus } from "@/database/admin/products";
import { changeProductStatus, removeProduct } from "../actions";
import { FormStatus, Submit, useAdminForm } from "../../components/form";

const STATUS_TEXT: Record<ProductStatus, { label: string; detail: string }> = {
  draft: { label: "Draft", detail: "Hidden from the store." },
  active: { label: "On sale", detail: "Visible in the store and can be bought." },
  archived: { label: "Archived", detail: "Hidden from the store and from new orders; past orders keep it." },
};

type Readiness = { hasPrice: boolean; activeSizes: number; photos: number; stock: number };

/** Publishing controls with a checklist of what the product still needs. */
export function StatusPanel({ id, status, readiness }: { id: string; status: ProductStatus; readiness: Readiness }) {
  const statusForm = useAdminForm(changeProductStatus);
  const deleteForm = useAdminForm(removeProduct);
  const [confirming, setConfirming] = useState(false);
  const ready = readiness.hasPrice && readiness.activeSizes > 0;
  const checks = [
    { ok: readiness.hasPrice, text: readiness.hasPrice ? "Selling price set" : "Selling price missing", required: true },
    { ok: readiness.activeSizes > 0, text: readiness.activeSizes ? `${readiness.activeSizes} ${readiness.activeSizes === 1 ? "size" : "sizes"} on sale` : "No sizes on sale yet", required: true },
    { ok: readiness.stock > 0, text: readiness.stock ? `${readiness.stock} in stock` : "No stock: it will show as sold out", required: false },
    { ok: readiness.photos > 0, text: readiness.photos ? `${readiness.photos} ${readiness.photos === 1 ? "photo" : "photos"}` : "No photos: the store shows a placeholder", required: false },
  ];

  return (
    <section aria-labelledby="status-heading" className="border border-line p-5">
      <h2 id="status-heading" className="text-micro uppercase tracking-[0.12em] text-ink-2">Status</h2>
      <p className="mt-2 text-xl font-semibold">{STATUS_TEXT[status].label}</p>
      <p className="text-sm text-ink-2">{STATUS_TEXT[status].detail}</p>

      <ul className="mt-5 space-y-1.5 text-sm">
        {checks.map((c) => (
          <li key={c.text} className="flex gap-2">
            <span aria-hidden="true" className={c.ok ? "text-success" : c.required ? "text-danger" : "text-olive"}>
              {c.ok ? "✓" : c.required ? "✕" : "!"}
            </span>
            <span>
              {c.text}
              <span className="sr-only">{c.ok ? " (done)" : c.required ? " (needed to publish)" : " (recommended)"}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-5 space-y-3">
        <FormStatus state={statusForm.state} />
        <form onSubmit={statusForm.onSubmit} className="flex flex-wrap gap-3">
          <input type="hidden" name="id" value={id} />
          {status !== "active" ? (
            <Submit pending={statusForm.pending} name="status" value="active" disabled={!ready} pendingLabel="Publishing…">
              Publish
            </Submit>
          ) : (
            <Submit pending={statusForm.pending} name="status" value="draft" variant="secondary" pendingLabel="Saving…">
              Unpublish
            </Submit>
          )}
          {status === "archived" ? (
            <Submit pending={statusForm.pending} name="status" value="draft" variant="secondary">
              Restore as draft
            </Submit>
          ) : (
            <Submit pending={statusForm.pending} name="status" value="archived" variant="ghost">
              Archive
            </Submit>
          )}
        </form>
        {!ready && status !== "active" ? <p className="text-xs text-ink-2">Publishing needs a selling price and at least one size on sale.</p> : null}
      </div>

      <div className="mt-6 border-t border-line pt-4">
        <FormStatus state={deleteForm.state} />
        {confirming ? (
          <form onSubmit={deleteForm.onSubmit} className="mt-2 space-y-3">
            <input type="hidden" name="id" value={id} />
            <p className="text-sm">Delete this product and its sizes for good? Products that have been ordered can only be archived.</p>
            <div className="flex gap-3">
              <Submit pending={deleteForm.pending} pendingLabel="Deleting…" className="bg-danger hover:bg-danger/85">
                Delete for good
              </Submit>
              <button type="button" onClick={() => setConfirming(false)} className="text-sm underline underline-offset-4">
                Keep it
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="text-sm text-danger underline underline-offset-4">
            Delete product…
          </button>
        )}
      </div>
    </section>
  );
}
