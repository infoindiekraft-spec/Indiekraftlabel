"use client";

import { Check, Sparkles } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Price } from "@/components/product/price";
import { SampleBadge } from "@/components/ui/container";
import { Drawer } from "@/components/ui/drawer";
import { ChatComposer, ChatIntro, ChatNotice, ChatPending, ChatText, UserBubble, useChat, useScrollToEnd, type ChatMessage } from "@/features/ai/chat-ui";
import { cartActions } from "@/features/cart/cart-store";
import { formatINR } from "@/lib/money";
import { askStylist } from "./actions";
import type { StylistAddCard, StylistCard, StylistPage, StylistProductCard } from "./types";

const SUGGESTIONS = ["An outfit for a casual dinner", "Shirts under ₹2,000", "What goes with navy trousers?", "Something for a wedding"];

/** Pages where the stylist is offered, and what the customer is looking at there. */
export function stylistPage(pathname: string): StylistPage | null {
  const [, first, second] = pathname.split("/");
  if (first === "products" && second) return { type: "product", slug: second };
  if (first === "collections") return { type: "collection", slug: second || "all" };
  if (first === "search") return { type: "search" };
  return null;
}

/** Floating "Ask the stylist" button and chat panel on collection, product and search pages. */
export function StylistChat() {
  const pathname = usePathname();
  const page = stylistPage(pathname);
  const [open, setOpen] = useState(false);
  const chat = useChat<StylistCard>("ik-stylist", (input) => askStylist({ ...input, page: page ?? { type: "other" } }));
  const end = useScrollToEnd(open, [chat.messages.length, chat.pending]);

  if (!page) return null;
  const close = () => setOpen(false);

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask the stylist"
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-11 items-center gap-2 rounded-full bg-olive px-4 text-micro uppercase tracking-[0.12em] text-paper hover:bg-ink shadow-lg transition-transform hover:-translate-y-0.5 md:bottom-6 md:right-6 md:h-12 md:px-5"
        >
          <Sparkles size={16} strokeWidth={1.5} aria-hidden />
          <span className="md:hidden">Stylist</span>
          <span className="hidden md:inline">Ask the stylist</span>
        </button>
      )}
      <Drawer
        open={open}
        onClose={close}
        title="Indiekraft Stylist"
        footer={
          <ChatComposer
            id="stylist-message"
            label="Message the stylist"
            placeholder="Ask about outfits, sizes or budgets"
            hint="The stylist uses live stock and prices. It can make mistakes; check the product page before you buy."
            pending={chat.pending}
            send={chat.send}
            inputRef={chat.input}
          />
        }
      >
        <div className="flex flex-col gap-4 p-5" aria-live="polite" aria-busy={chat.pending}>
          <ChatIntro
            intro="Tell me the occasion, your budget or a piece you already own, and I'll suggest what to wear from the collection."
            empty={chat.messages.length === 0}
            mock={chat.mock}
            onReset={chat.reset}
            suggestions={SUGGESTIONS}
            onSuggest={chat.send}
            pending={chat.pending}
          />
          {chat.messages.map((m) => (
            <StylistMessage key={m.id} message={m} onNavigate={close} onRetry={m.role === "notice" && m.retry ? () => chat.retry(m.id) : undefined} pending={chat.pending} />
          ))}
          {chat.pending && <ChatPending label="The stylist is looking…" slow={chat.slow} />}
          <div ref={end} />
        </div>
      </Drawer>
    </>
  );
}

function StylistMessage({ message, onNavigate, onRetry, pending }: { onRetry?: () => void; pending: boolean; message: ChatMessage<StylistCard>; onNavigate: () => void }) {
  if (message.role === "user") return <UserBubble text={message.text} />;
  if (message.role === "notice") {
    return (
      <ChatNotice text={message.text} fallback={message.fallback} onRetry={onRetry} pending={pending}>
        You can still{" "}
        <Link href="/collections/all" onClick={onNavigate} className="underline underline-offset-4">
          browse everything
        </Link>{" "}
        and filter by size, colour and price, or{" "}
        <Link href="/search" onClick={onNavigate} className="underline underline-offset-4">
          search
        </Link>
        .
      </ChatNotice>
    );
  }
  const products = message.cards.filter((c): c is StylistProductCard => c.kind === "product");
  const adds = message.cards.filter((c): c is StylistAddCard => c.kind === "add");
  return (
    <div className="flex flex-col gap-3">
      <span className="sr-only">Stylist: </span>
      {message.text && <ChatText text={message.text} />}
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
              className="mt-1 inline-flex h-10 items-center justify-center self-start bg-olive px-4 text-micro uppercase tracking-[0.12em] text-paper hover:bg-ink disabled:opacity-40"
            >
              {state.status === "adding" ? "Adding…" : "Add to cart"}
            </button>
            {state.status === "failed" && (
              <p className="text-xs text-olive" role="alert">
                {state.message}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
