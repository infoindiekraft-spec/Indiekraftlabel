"use client";

import { ArrowUp, RotateCcw } from "lucide-react";
import { type FormEvent, type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef, useState, useTransition } from "react";
import { SampleBadge } from "@/components/ui/container";

/*
 * Shared pieces of the assistant chat windows (Stylist and Help): the conversation kept for
 * the browser tab, the message box, the reply text and the fallback notice.
 */

export const MAX_CHARS = 1000;

export type ChatReply<Card> =
  | { ok: true; conversationId: string; reply: string; cards: Card[]; mock: boolean }
  | { ok: false; message: string; fallback: boolean; retry?: boolean };

export type ChatMessage<Card> =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; text: string; cards: Card[]; mock: boolean }
  /** `retry` holds the question to send again when the problem may pass (outage, lost connection). */
  | { id: string; role: "notice"; text: string; fallback: boolean; retry?: string };

/** After this long without an answer the chat says it is still working. */
export const SLOW_AFTER_MS = 10_000;

type Saved<Card> = { conversationId: string | null; messages: ChatMessage<Card>[] };

const newId = () => Math.random().toString(36).slice(2);

/** Conversation state for one assistant, kept in sessionStorage under `storageKey`. */
export function useChat<Card>(storageKey: string, ask: (input: { message: string; conversationId: string | null }) => Promise<ChatReply<Card>>) {
  const [saved, setSaved] = useState<Saved<Card>>({ conversationId: null, messages: [] });
  const [pending, startTransition] = useTransition();
  const [slow, setSlow] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [pending]);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage once on mount
      if (raw) setSaved(JSON.parse(raw) as Saved<Card>);
    } catch {}
  }, [storageKey]);
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ ...saved, messages: saved.messages.slice(-40) }));
    } catch {}
  }, [saved, storageKey]);

  function request(message: string) {
    startTransition(async () => {
      let reply: ChatReply<Card>;
      try {
        reply = await ask({ message, conversationId: saved.conversationId });
      } catch {
        reply = { ok: false, message: "We couldn't reach the assistant. Check your connection and try again.", fallback: false, retry: true };
      }
      setSaved((s) =>
        reply.ok
          ? { conversationId: reply.conversationId, messages: [...s.messages, { id: newId(), role: "assistant", text: reply.reply, cards: reply.cards, mock: reply.mock }] }
          : { ...s, messages: [...s.messages, { id: newId(), role: "notice", text: reply.message, fallback: reply.fallback, ...(reply.retry ? { retry: message } : {}) }] },
      );
      input.current?.focus();
    });
  }

  function send(text: string) {
    const message = text.trim();
    if (!message || pending || message.length > MAX_CHARS) return false;
    setSaved((s) => ({ ...s, messages: [...s.messages, { id: newId(), role: "user", text: message }] }));
    request(message);
    return true;
  }

  /** Sends the question behind a notice again, replacing the notice (no second copy of the question). */
  function retry(noticeId: string) {
    const notice = saved.messages.find((m) => m.id === noticeId);
    if (pending || !notice || notice.role !== "notice" || !notice.retry) return;
    setSaved((s) => ({ ...s, messages: s.messages.filter((m) => m.id !== noticeId) }));
    request(notice.retry);
  }

  return {
    messages: saved.messages,
    pending,
    slow,
    send,
    retry,
    reset: () => setSaved({ conversationId: null, messages: [] }),
    input,
    mock: saved.messages.some((m) => m.role === "assistant" && m.mock),
  };
}

/** Message box with send button, Enter to send, and the length limit. */
export function ChatComposer({
  id,
  label,
  placeholder,
  hint,
  pending,
  send,
  inputRef,
}: {
  id: string;
  label: string;
  placeholder: string;
  hint: string;
  pending: boolean;
  send: (text: string) => boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const [draft, setDraft] = useState("");
  const tooLong = draft.trim().length > MAX_CHARS;
  function submit() {
    if (send(draft)) setDraft("");
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submit();
  }
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <textarea
          id={id}
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          maxLength={MAX_CHARS + 200}
          placeholder={placeholder}
          aria-invalid={tooLong || undefined}
          aria-describedby={tooLong ? `${id}-too-long` : undefined}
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
        <p id={`${id}-too-long`} className="text-xs text-olive">
          Please keep it under {MAX_CHARS.toLocaleString("en-IN")} characters ({draft.trim().length.toLocaleString("en-IN")} now).
        </p>
      ) : (
        <p className="text-[11px] text-ink-2">{hint}</p>
      )}
    </form>
  );
}

/** Intro line with "New chat", the TEST/MOCK marker and suggestions for an empty chat. */
export function ChatIntro({
  intro,
  empty,
  mock,
  onReset,
  suggestions,
  onSuggest,
  pending,
}: {
  intro: string;
  empty: boolean;
  mock: boolean;
  onReset: () => void;
  suggestions: string[];
  onSuggest: (s: string) => void;
  pending: boolean;
}) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-ink-2">{intro}</p>
        {!empty && (
          <button type="button" onClick={onReset} className="inline-flex shrink-0 items-center gap-1 text-xs text-ink-2 underline-offset-4 hover:underline">
            <RotateCcw size={12} aria-hidden /> New chat
          </button>
        )}
      </div>
      {mock && (
        <p className="flex items-center gap-2 text-xs text-olive">
          <SampleBadge label="TEST/MOCK" /> Test replies, not the real assistant.
        </p>
      )}
      {empty && (
        <ul className="flex flex-wrap gap-2" aria-label="Suggestions">
          {suggestions.map((s) => (
            <li key={s}>
              <button type="button" onClick={() => onSuggest(s)} disabled={pending} className="border border-line px-3 py-2 text-left text-xs hover:border-ink">
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The customer's message bubble. */
export function UserBubble({ text }: { text: string }) {
  return (
    <div className="ml-8 self-end bg-paper-2 px-4 py-3 text-sm [overflow-wrap:anywhere]">
      <span className="sr-only">You: </span>
      {text}
    </div>
  );
}

/** A problem notice; `fallback` adds the other ways to get what the customer wanted. */
export function ChatNotice({ text, fallback, children, onRetry, pending }: { text: string; fallback: boolean; children: ReactNode; onRetry?: () => void; pending?: boolean }) {
  return (
    <div className="border border-line p-4 text-sm" role="alert">
      <p>{text}</p>
      {fallback && <p className="mt-2 text-ink-2">{children}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} disabled={pending} className="mt-3 inline-flex items-center gap-1 text-sm underline underline-offset-4 disabled:opacity-40">
          <RotateCcw size={14} aria-hidden /> Try again
        </button>
      )}
    </div>
  );
}

/** "Looking…" while waiting, and a reassurance once it takes a while. */
export function ChatPending({ label, slow }: { label: string; slow: boolean }) {
  return (
    <p className="text-sm text-ink-2" role="status">
      <span className="animate-pulse">{label}</span>
      {slow && <span className="mt-1 block">Still working on it. This can take up to a minute.</span>}
    </p>
  );
}

/** Plain text with paragraphs and simple "- " lists; markdown emphasis markers are dropped. */
export function ChatText({ text }: { text: string }) {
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

/** Keeps the newest message in view. */
export function useScrollToEnd(open: boolean, deps: unknown[]) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) end.current?.scrollIntoView({ block: "end" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ...deps]);
  return end;
}
