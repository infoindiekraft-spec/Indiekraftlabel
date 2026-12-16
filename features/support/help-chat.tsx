"use client";

import { LifeBuoy, MessageCircle, Ticket } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SampleBadge } from "@/components/ui/container";
import { Drawer } from "@/components/ui/drawer";
import { ChatComposer, ChatIntro, ChatNotice, ChatPending, ChatText, UserBubble, useChat, useScrollToEnd, type ChatMessage } from "@/features/ai/chat-ui";
import { stylistPage } from "@/features/stylist/stylist-chat";
import { formatINR } from "@/lib/money";
import { askHelp } from "./actions";
import type { HelpCard } from "./types";

export const OPEN_HELP_EVENT = "ik:open-help";
const SUGGESTIONS = ["Where is my order?", "How do returns work?", "I want to cancel my order", "Talk to a person"];

/** Site-wide Help chat (orders, delivery, returns, refunds, tickets). Hidden during checkout. */
export function HelpChat({ withStylist }: { withStylist: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const chat = useChat<HelpCard>("ik-help", askHelp);
  const end = useScrollToEnd(open, [chat.messages.length, chat.pending]);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_HELP_EVENT, show);
    return () => window.removeEventListener(OPEN_HELP_EVENT, show);
  }, []);

  if (pathname.startsWith("/checkout")) return null;
  // On shopping pages the Stylist button takes the corner; Help sits just above it as an icon.
  const stacked = withStylist && stylistPage(pathname) !== null;
  const close = () => setOpen(false);

  return (
    <>
      {!open &&
        (stacked ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Get help"
            className="fixed bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.5rem)] right-4 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-paper text-ink shadow-lg md:bottom-[5.5rem] md:right-6 md:h-12 md:w-12"
          >
            <LifeBuoy size={18} strokeWidth={1.5} aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Get help"
            className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-11 items-center gap-2 rounded-full border border-line bg-paper px-4 text-micro uppercase tracking-[0.12em] text-ink shadow-lg md:bottom-6 md:right-6 md:h-12 md:px-5"
          >
            <LifeBuoy size={16} strokeWidth={1.5} aria-hidden />
            Help
          </button>
        ))}
      <Drawer
        open={open}
        onClose={close}
        title="Indiekraft Help"
        footer={
          <ChatComposer
            id="help-message"
            label="Message Indiekraft Help"
            placeholder="Ask about an order, delivery or returns"
            hint="Never share passwords, card numbers, OTPs or UPI PINs. The assistant can make mistakes; it can open a ticket for our team."
            pending={chat.pending}
            send={chat.send}
            inputRef={chat.input}
          />
        }
      >
        <div className="flex flex-col gap-4 p-5" aria-live="polite" aria-busy={chat.pending}>
          <ChatIntro
            intro="Ask about an order, delivery, payment, returns or refunds. Not signed in? Have your order number and the email or phone you used ready."
            empty={chat.messages.length === 0}
            mock={chat.mock}
            onReset={chat.reset}
            suggestions={SUGGESTIONS}
            onSuggest={chat.send}
            pending={chat.pending}
          />
          {chat.messages.map((m) => (
            <HelpMessage key={m.id} message={m} onNavigate={close} onRetry={m.role === "notice" && m.retry ? () => chat.retry(m.id) : undefined} pending={chat.pending} />
          ))}
          {chat.pending && <ChatPending label="Checking…" slow={chat.slow} />}
          <div ref={end} />
        </div>
      </Drawer>
    </>
  );
}

function HelpMessage({ message, onNavigate, onRetry, pending }: { onRetry?: () => void; pending: boolean; message: ChatMessage<HelpCard>; onNavigate: () => void }) {
  if (message.role === "user") return <UserBubble text={message.text} />;
  if (message.role === "notice") {
    return (
      <ChatNotice text={message.text} fallback={message.fallback} onRetry={onRetry} pending={pending}>
        You can reach the team on the{" "}
        <Link href="/contact" onClick={onNavigate} className="underline underline-offset-4">
          contact page
        </Link>
        , and signed-in customers can see every order under{" "}
        <Link href="/account/orders" onClick={onNavigate} className="underline underline-offset-4">
          My orders
        </Link>
        .
      </ChatNotice>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <span className="sr-only">Help: </span>
      {message.text && <ChatText text={message.text} />}
      {message.cards.map((c) => (
        <HelpCardView key={c.kind === "order" ? c.orderNumber : c.kind === "ticket" ? c.ticketNumber : "contact"} card={c} onNavigate={onNavigate} />
      ))}
    </div>
  );
}

const placed = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function HelpCardView({ card, onNavigate }: { card: HelpCard; onNavigate: () => void }) {
  if (card.kind === "order") {
    return (
      <div className="flex flex-col gap-1 border border-line p-4 text-sm" aria-label={`Order ${card.orderNumber}`} role="group">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium">{card.orderNumber}</p>
          <span className="text-micro uppercase tracking-[0.12em]">{card.status}</span>
        </div>
        <p className="text-xs text-ink-2">
          Placed {placed(card.placedAt)} · {formatINR(card.total)}
        </p>
        {card.testMock && (
          <span className="self-start">
            <SampleBadge label="TEST/MOCK" />
          </span>
        )}
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {card.href && (
            <Link href={card.href} onClick={onNavigate} className="underline underline-offset-4">
              View order
            </Link>
          )}
          {card.trackingUrl && /^https:\/\//.test(card.trackingUrl) && (
            <a href={card.trackingUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
              Track shipment
            </a>
          )}
        </div>
      </div>
    );
  }
  if (card.kind === "ticket") {
    return (
      <div className="flex items-start gap-3 border border-line p-4 text-sm" role="group" aria-label={`Ticket ${card.ticketNumber}`}>
        <Ticket size={18} strokeWidth={1.5} aria-hidden className="mt-0.5 shrink-0" />
        <p>
          Ticket <strong className="font-medium">{card.ticketNumber}</strong> is open. Our team will reply by email.
          {card.href ? (
            <>
              {" "}
              <Link href={card.href} onClick={onNavigate} className="underline underline-offset-4">
                Follow it in your account
              </Link>
              .
            </>
          ) : null}
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1 border border-line p-4 text-sm" role="group" aria-label="Contact the team">
      {card.email && (
        <a href={`mailto:${card.email}`} className="underline underline-offset-4">
          {card.email}
        </a>
      )}
      {card.whatsapp && (
        <a href={`https://wa.me/${card.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">
          <MessageCircle size={14} aria-hidden /> WhatsApp {card.whatsapp}
        </a>
      )}
      <Link href="/contact" onClick={onNavigate} className="underline underline-offset-4">
        Contact page
      </Link>
    </div>
  );
}

/** Opens the Help chat from anywhere (e.g. the contact page). */
export function OpenHelpButton({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN_HELP_EVENT))}>
      {children}
    </button>
  );
}
