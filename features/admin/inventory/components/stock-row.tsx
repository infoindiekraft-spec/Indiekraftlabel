"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { InventoryRow } from "@/database/admin/inventory";
import { buttonClass } from "@/components/ui/button";
import { fieldError, useAdminForm } from "../../components/form";
import { saveStockLevels } from "../actions";

const input =
  "mt-1 block h-10 w-full border border-line bg-paper px-2 text-sm tabular-nums outline-none focus:border-ink aria-invalid:border-danger";
const label = "text-micro uppercase tracking-[0.12em] text-ink-2";

/** One size's stock: on hand and alert level are editable; held and available are worked out. */
export function StockRow({ row }: { row: InventoryRow }) {
  const { state, pending, onSubmit } = useAdminForm(saveStockLevels);
  const [onHand, setOnHand] = useState(String(row.on_hand));
  const [threshold, setThreshold] = useState(String(row.low_stock_threshold));
  const id = useId();
  const dirty = onHand !== String(row.on_hand) || threshold !== String(row.low_stock_threshold);
  const typed = Number(onHand);
  const available = /^\d+$/.test(onHand) ? Math.max(typed - row.reserved, 0) : row.available;
  const tone = !row.is_active ? "text-ink-2" : available === 0 ? "text-danger" : "";
  const low = row.is_active && available > 0 && available <= Number(threshold || row.low_stock_threshold);
  const name = `${row.product_name}, ${row.size} · ${row.colour}`;

  return (
    <li aria-label={name} className="@container border-b border-line py-3">
      <form onSubmit={onSubmit} noValidate className="grid grid-cols-2 items-end gap-x-3 gap-y-2 @2xl:grid-cols-[minmax(0,1fr)_6rem_4rem_5.5rem_6rem_6.5rem]">
        <input type="hidden" name="variant_id" value={row.variant_id} />
        <div className="col-span-2 min-w-0 @2xl:col-span-1 @2xl:self-center">
          <Link href={`/admin/products/${row.product_id}`} className="block truncate text-sm font-medium underline-offset-4 hover:underline">{row.product_name}</Link>
          <p className="text-xs text-ink-2">
            {row.size} · {row.colour} · {row.sku}
            {!row.is_active ? " · switched off" : ""}
            {row.product_status === "draft" ? " · draft" : ""}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-on`} className={label}>On hand</label>
          <input id={`${id}-on`} name="on_hand" inputMode="numeric" value={onHand} onChange={(e) => setOnHand(e.target.value)} aria-invalid={fieldError(state, "on_hand") ? true : undefined} className={input} />
        </div>
        <div>
          <p className={label}>Held</p>
          <p className="mt-1 flex h-10 items-center text-sm tabular-nums" title="Held for orders waiting for payment">{row.reserved}</p>
        </div>
        <div>
          <p className={label}>Available</p>
          <p className={`mt-1 flex h-10 items-center text-sm font-medium tabular-nums ${tone}`}>
            {available}
            {row.is_active && available === 0 ? <span className="ml-1.5 text-xs font-normal">Sold out</span> : null}
            {low ? <span className="ml-1.5 text-xs font-normal">Low</span> : null}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-low`} className={label}>Alert at</label>
          <input id={`${id}-low`} name="low_stock_threshold" inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} aria-invalid={fieldError(state, "low_stock_threshold") ? true : undefined} className={input} />
        </div>
        <div className="col-span-2 flex h-10 items-center empty:hidden @2xl:col-span-1 @2xl:empty:flex">
          {dirty || state.status === "error" ? (
            <button type="submit" disabled={pending} className={buttonClass("secondary", "h-10! px-4!")} aria-label={`Save stock for ${name}`}>
              {pending ? "Saving…" : "Save"}
            </button>
          ) : state.status === "saved" ? (
            <span role="status" className="text-sm text-success">Saved</span>
          ) : null}
        </div>
        {state.status === "error" ? <p role="alert" className="col-span-full text-xs text-danger">{state.message}</p> : null}
      </form>
    </li>
  );
}
