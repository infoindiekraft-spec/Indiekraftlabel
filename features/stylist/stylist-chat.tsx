"use client";

import { ArrowUp, Check, RotateCcw, Sparkles } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState, useTransition } from "react";
import { Price } from "@/components/product/price";
import { SampleBadge } from "@/components/ui/container";
import { Drawer } from "@/components/ui/drawer";
import { cartActions } from "@/features/cart/cart-store";
import { formatINR } from "@/lib/money";
import { askStylist } from "./actions";
import type { StylistAddCard, StylistCard, StylistPage, StylistProductCard } from "./types";

type Message =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; text: string; cards: StylistCard[]; mock: boolean }
  | { id: string; role: "notice"; text: string; fallback: boolean };

type Saved = { conversationId: string | null; messages: Message[] };

const STORAGE = "ik-stylist";
const MAX_CHARS = 1000;
const SUGGESTIONS = ["An outfit for a casual dinner", "Shirts under ₹2,000", "What goes with navy trousers?", "Something for a wedding"];

/** Pages where the stylist is offered, and what the customer is looking at there. */
function pageFor(pathname: string): StylistPage | null {
  const [, first, second] = pathname.split("/");
  if (first === "products" && second) return { type: "product", slug: second };
  if (first === "collections") return { type: "collection", slug: second || "all" };
  if (first === "search") return { type: "search" };
  return null;
}

const newId = () => Math.random().toString(36).slice(2);

function load(): Saved {
  try {
    const raw = sessionStorage.getItem(STORAGE);
    if (raw) return JSON.parse(raw) as Saved;
  } catch {}
  return { conversationId: null, messages: [] };
}

/** Floating "Ask the stylist" button and chat panel on collection, product and search pages. */
export function StylistChat() {
  const pathname = usePathname();
  const page = pageFor(pathname);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<Saved>({ conversationId: null, messages: [] });
  const [draft, setDraft] = useState("");
  const [pending, startTransition] = useTransition();
  const listEnd = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  // Restore the conversation for this browser tab (after hydration, so the server markup matches).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage once on mount
    setSaved(load());
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE, JSON.stringify({ ...saved, messages: saved.messages.slice(-40) }));
    } catch {}
  }, [saved]);
  useEffect(() => {
    if (open) listEnd.current?.scrollIntoView({ block: "end" });
  }, [open, saved.messages.length, pending]);

  if (!page) return null;

  function send(text: string) {
    const message = text.trim();
    if (!message || pending) return;
    if (message.length > MAX_CHARS) return;
    setDraft("");
    setSaved((s) => ({ ...s, messages: [...s.messages, { id: newId(), role: "user", text: message }] }));
    startTransition(async () => {
      let reply: Awaited<ReturnType<typeof askStylist>>;
      try {
        reply = await askStylist({ message, conversationId: saved.conversationId, page });
      } catch {
        reply = { ok: false, message: "We couldn't reach the stylist. Check your connection and try again.", fallback: false };
      }
      setSaved((s) =>
        reply.ok
          ? {
              conversationId: reply.conversationId,
              messages: [...s.messages, { id: newId(), role: "assistant", text: reply.reply, cards: reply.cards, mock: reply.mock }],
            }
          : { ...s, messages: [...s.messages, { id: newId(), role: "notice", text: reply.message, fallback: reply.fallback }] },
      );
      input.current?.focus();
    });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(draft);
  }
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  }

  const empty = saved.messages.length === 0;
  const mock = saved.messages.some((m) => m.role === "assistant" && m.mock);
  const tooLong = draft.trim().length > MAX_CHARS;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask the stylist"
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-11 items-center gap-2 rounded-full bg-ink px-4 text-micro uppercase tracking-[0.12em] text-paper shadow-lg transition-transform hover:-translate-y-0.5 md:bottom-6 md:right-6 md:h-12 md:px-5"
        >
          <Sparkles size={16} strokeWidth={1.5} aria-hidden />
          <span className="md:hidden">Stylist</span>
          <span className="hidden md:inline">Ask the stylist</span>
        </button>
      )}
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Indiekraft Stylist"
        footer={
          <form onSubmit={onSubmit} className="flex flex-col gap-2">
            <div className="flex items-end gap-2">
              <label htmlFor="stylist-message" className="sr-only">
                Message the stylist
              </label>
              <textarea
                id="stylist-message"
                ref={input}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKeyDown}
                rows={1}
                maxLength={MAX_CHARS + 200}
                placeholder="Ask about outfits, sizes or budgets"
                aria-invalid={tooLong || undefined}
                aria-describedby={tooLong ? "stylist-too-long" : undefined}
                className="max-h-32 min-h-12 flex-1 resize-none border border-line bg-paper px-3 py-3 text-sm outline-none focus:border-ink [field-sizing:content]"
              />
              <button
                type="submit"
                disabled={pending || !draft.trim() || tooLong}
                aria-label="Send"
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center bg-ink text-paper disabled:opacity-40"
              >
                <ArrowUp size={18} strokeWidth={1.5} />
              </button>
            </div>
            {tooLong ? (
              <p id="stylist-too-long" className="text-xs text-clay">
                Please keep it under {MAX_CHARS.toLocaleString("en-IN")} characters ({draft.trim().length.toLocaleString("en-IN")} now).
              </p>
            ) : (
              <p className="text-[11px] text-ink-2">
                The stylist uses live stock and prices. It can make mistakes; check the product page before you buy.
              </p>
            )}
          </form>
        }
      >
        <div className="flex flex-col gap-4 p-5" aria-live="polite" aria-busy={pending}>
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-ink-2">
              Tell me the occasion, your budget or a piece you already own, and I&apos;ll suggest what to wear from the collection.
            </p>
            {!empty && (
              <button
                type="button"
                onClick={() => setSaved({ conversationId: null, messages: [] })}
                className="inline-flex shrink-0 items-center gap-1 text-xs text-ink-2 underline-offset-4 hover:underline"
              >
                <RotateCcw size={12} aria-hidden /> New chat
              </button>
            )}
          </div>
          {mock && (
            <p className="flex items-center gap-2 text-xs text-clay">
              <SampleBadge label="TEST/MOCK" /> Test replies, not the real stylist.
            </p>
          )}
          {empty && (
            <ul className="flex flex-wrap gap-2" aria-label="Suggestions">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => send(s)}
                    disabled={pending}
                    className="border border-line px-3 py-2 text-left text-xs hover:border-ink"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {saved.messages.map((m) => (
            <ChatMessage key={m.id} message={m} onNavigate={() => setOpen(false)} />
          ))}
          {pending && (
            <p className="text-sm text-ink-2" role="status">
              <span className="animate-pulse">The stylist is looking…</span>
            </p>
          )}
          <div ref={listEnd} />
        </div>
      </Drawer>
    </>
  );
}

/** Plain text with paragraphs and simple "- " lists; markdown emphasis markers are dropped. */
function Text({ text }: { text: string }) {
  const clean = text.replace(/\*\*|__/g, "").replace(/^#+\s*/gm, "");
  return (
    <div className="flex flex-col gap-2 text-sm leading-relaxed [overflow-wrap:anywhere]">
      {clean.split(/\n{2,}/).map((para, i) => {
        const lines = para.split("\n");
        if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
          return (
            <ul key={i} className="list-disc pl-5">
              {lines.map((l, j) => (
                <li key={j}>{l.replace(/^\s*[-•*]\s+/, "")}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className="whitespace-pre-line">
            {para}
          </p>
        );
      })}
    </div>
  );
}

function ChatMessage({ message, onNavigate }: { message: Message; onNavigate: () => void }) {
  if (message.role === "user") {
    return (
      <div className="ml-8 self-end bg-paper-2 px-4 py-3 text-sm [overflow-wrap:anywhere]">
        <span className="sr-only">You: </span>
        {message.text}
      </div>
    );
  }
  if (message.role === "notice") {
    return (
      <div className="border border-line p-4 text-sm" role="alert">
        <p>{message.text}</p>
        {message.fallback && (
          <p className="mt-2 text-ink-2">
            You can still{" "}
            <Link href="/collections/all" onClick={onNavigate} className="underline underline-offset-4">
              browse everything
            </Link>{" "}
            and filter by size, colour and price, or{" "}
            <Link href="/search" onClick={onNavigate} className="underline underline-offset-4">
              search
            </Link>
            .
          </p>
        )}
      </div>
    );
  }
  const products = message.cards.filter((c): c is StylistProductCard => c.kind === "product");
  const adds = message.cards.filter((c): c is StylistAddCard => c.kind === "add");
  return (
    <div className="flex flex-col gap-3">
      <span className="sr-only">Stylist: </span>
      {message.text && <Text text={message.text} />}
      {products.length > 0 && (
        <ul className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1" aria-label="Suggested products">
          {products.map((p) => (
            <li key={p.slug} className="w-36 shrink-0 snap-start">
              <ProductTile product={p} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      )}
      {adds.map((a) => (
        <AddToCartCard key={a.variantId} card={a} onViewCart={onNavigate} />
      ))}
    </div>
  );
}

function ProductTile({ product, onNavigate }: { product: StylistProductCard; onNavigate: () => void }) {
  return (
    <Link href={`/products/${product.slug}`} onClick={onNavigate} className="group flex flex-col gap-2">
      <div className="relative aspect-[4/5] overflow-hidden bg-paper-2">
        {product.image && (
          <Image src={product.image.src} alt={product.image.alt} fill sizes="144px" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
        )}
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {product.isSample && <SampleBadge />}
          {!product.inStock && <span className="bg-paper px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em]">Sold out</span>}
        </div>
      </div>
      <p className="text-xs leading-snug [overflow-wrap:anywhere] group-hover:underline">{product.name}</p>
      <Price price={product.price} mrp={product.mrp} className="text-xs!" />
    </Link>
  );
}

function AddToCartCard({ card, onViewCart }: { card: StylistAddCard; onViewCart: () => void }) {
  const [state, setState] = useState<{ status: "idle" | "adding" | "added" | "failed"; message?: string }>({ status: "idle" });
  async function add() {
    setState({ status: "adding" });
    const result = await cartActions.add(card.variantId, card.quantity, { openDrawer: false });
    setState(result.ok ? { status: "added" } : { status: "failed", message: result.message ?? "This item could not be added." });
  }
  return (
    <div className="flex gap-3 border border-line p-3">
      <div className="relative h-20 w-16 shrink-0 overflow-hidden bg-paper-2">
        {card.image && <Image src={card.image.src} alt={card.image.alt} fill sizes="64px" className="object-cover" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-sm [overflow-wrap:anywhere]">{card.name}</p>
        <p className="text-xs text-ink-2">
          {card.colour} · Size {card.size} · Qty {card.quantity} · {formatINR(card.price * card.quantity)}
        </p>
        {card.isSample && (
          <span className="self-start">
            <SampleBadge />
          </span>
        )}
        {state.status === "added" ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1">
              <Check size={14} aria-hidden /> Added to your cart
            </span>
            <button
              type="button"
              onClick={() => {
                onViewCart();
                cartActions.open();
              }}
              className="underline underline-offset-4"
            >
              View cart
            </button>
          </p>
        ) : (
          <>
            <button
              type="button"
              onClick={add}
              disabled={state.status === "adding"}
              className="mt-1 inline-flex h-10 items-center justify-center self-start bg-ink px-4 text-micro uppercase tracking-[0.12em] text-paper disabled:opacity-40"
            >
              {state.status === "adding" ? "Adding…" : "Add to cart"}
            </button>
            {state.status === "failed" && (
              <p className="text-xs text-clay" role="alert">
                {state.message}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
