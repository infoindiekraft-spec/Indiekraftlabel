"use client";

import Image from "next/image";
import { type DragEvent, useId, useRef, useState, useTransition } from "react";
import type { CollectionProduct } from "@/database/admin/collections";
import { formatINR } from "@/lib/money";
import { mediaUrl } from "@/lib/media";
import { findProducts, setCollectionProducts } from "../actions";

/*
 * Which products a collection holds, in display order. Search to add; drag (desktop) or use
 * the move buttons (keyboard and touch) to reorder. Every change saves at once.
 */

type Found = Awaited<ReturnType<typeof findProducts>>[number];

const small =
  "inline-flex h-9 items-center px-2 text-micro uppercase tracking-[0.12em] underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-40";
const STATUS: Record<string, string> = { draft: "Draft: hidden in store", archived: "Archived: hidden in store" };

function Thumb({ path }: { path: string | null }) {
  return (
    <span className="relative block aspect-[4/5] w-12 shrink-0 bg-paper-2">
      {path ? <Image src={mediaUrl(path)} alt="" fill sizes="48px" className="object-cover" /> : null}
    </span>
  );
}

export function CollectionProducts({ collectionId, initialProducts }: { collectionId: string; initialProducts: CollectionProduct[] }) {
  const [products, setProducts] = useState(initialProducts);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [searching, setSearching] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const searchId = useId();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);

  function search(value: string) {
    setQuery(value);
    if (timer.current) clearTimeout(timer.current);
    const term = value.trim();
    const ticket = ++latest.current;
    if (term.length < 2) {
      setFound([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    timer.current = setTimeout(async () => {
      const results = await findProducts(term);
      // Only the newest search may update the list.
      if (ticket === latest.current) {
        setFound(results);
        setSearching(false);
      }
    }, 250);
  }

  function save(next: CollectionProduct[], message: string) {
    const before = products;
    setProducts(next);
    startTransition(async () => {
      const result = await setCollectionProducts(collectionId, next.map((p) => p.id), message);
      if (result.ok) setProducts(result.products);
      else setProducts(before);
      setNotice({ ok: result.ok, message: result.message });
    });
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= products.length || from === to) return;
    const next = [...products];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    save(next, "Order saved.");
  }

  const inCollection = new Set(products.map((p) => p.id));

  return (
    <div className="space-y-6">
      <div aria-live="polite">
        {notice ? <p role="status" className={`border px-4 py-3 text-sm ${notice.ok ? "border-success text-success" : "border-danger text-danger"}`}>{notice.message}</p> : null}
      </div>

      <div>
        <label htmlFor={searchId} className="text-micro uppercase tracking-[0.12em]">Add products</label>
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Search by name or SKU"
          autoComplete="off"
          className="mt-2 block h-11 w-full max-w-md border border-line bg-paper px-3 outline-none focus:border-ink"
        />
        {query.trim().length >= 2 ? (
          <div className="mt-2 max-w-md border border-line">
            {searching ? <p className="px-3 py-2 text-sm text-ink-2">Searching…</p> : null}
            {!searching && !found.length ? <p className="px-3 py-2 text-sm text-ink-2">No products match.</p> : null}
            {found.length ? (
              <ul aria-label="Search results" className="divide-y divide-line">
                {found.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                    <Thumb path={p.image} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{p.name}</span>
                      <span className="block text-xs text-ink-2">{p.sku}{STATUS[p.status] ? ` · ${STATUS[p.status]}` : ""}</span>
                    </span>
                    {inCollection.has(p.id) ? (
                      <span className="text-xs text-ink-2">Added</span>
                    ) : (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => save([...products, { ...p }], `Added ${p.name}.`)}
                        className={small}
                        aria-label={`Add ${p.name}`}
                      >
                        Add
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      {products.length ? (
        <ol aria-label="Products in this collection" className="divide-y divide-line border border-line">
          {products.map((p, i) => (
            <li
              key={p.id}
              aria-label={p.name}
              draggable={!pending}
              onDragStart={(e: DragEvent<HTMLLIElement>) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", p.id);
                setDragging(p.id);
              }}
              onDragEnd={() => setDragging(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const from = products.findIndex((x) => x.id === dragging);
                setDragging(null);
                if (from >= 0) move(from, i);
              }}
              className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 sm:cursor-grab ${dragging === p.id ? "opacity-40" : ""}`}
            >
              <span className="w-6 text-right text-sm tabular-nums text-ink-2">{i + 1}</span>
              <Thumb path={p.image} />
              <span className="min-w-0 flex-1 basis-40">
                <span className="block truncate text-sm">{p.name}</span>
                <span className="block text-xs text-ink-2">
                  {p.sku}
                  {p.price_paise != null ? ` · ${formatINR(p.price_paise)}` : ""}
                  {STATUS[p.status] ? ` · ${STATUS[p.status]}` : ""}
                </span>
              </span>
              <span className="flex">
                <button type="button" disabled={pending || i === 0} onClick={() => move(i, i - 1)} className={small} aria-label={`Move ${p.name} up`}>↑</button>
                <button type="button" disabled={pending || i === products.length - 1} onClick={() => move(i, i + 1)} className={small} aria-label={`Move ${p.name} down`}>↓</button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => save(products.filter((x) => x.id !== p.id), `Removed ${p.name}.`)}
                  className={small}
                  aria-label={`Remove ${p.name} from this collection`}
                >
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-ink-2">No products yet. Search above to add some.</p>
      )}
      <p className="text-xs text-ink-2">Only products on sale appear on the collection page. Drafts and archived products stay in the list but are hidden.</p>
    </div>
  );
}
