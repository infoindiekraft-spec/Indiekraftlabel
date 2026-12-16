"use server";

import { z } from "zod";
import { chat, type ChatFailure } from "@/features/ai/chat";
import { getAiOwner } from "@/features/ai/session";
import { getCurrentUser } from "@/features/auth/session";
import { canAccessOrder } from "@/features/orders/access";
import { supportMockPlanner } from "./mock-planner";
import { supportSystemPrompt } from "./prompt";
import { SUPPORT_TOOLS, type SupportCtx } from "./tools";
import type { HelpCard, HelpReply } from "./types";

const input = z.object({
  message: z.string().max(5000),
  conversationId: z.string().uuid().nullable().optional(),
});

const FAILURES: Record<ChatFailure, { message: string; fallback: boolean; retry?: boolean }> = {
  empty: { message: "Type a question first.", fallback: false },
  too_long: { message: "Please keep your message under 1,000 characters.", fallback: false },
  slow_down: { message: "You're sending messages quickly. Please wait a minute and try again.", fallback: false },
  daily_limit: { message: "You've reached today's limit for the Help chat.", fallback: true },
  unavailable: { message: "The Help chat isn't available right now.", fallback: true, retry: true },
};

/** Each order and ticket once (latest wins); one contact card. */
function tidy(cards: HelpCard[]): HelpCard[] {
  const byKey = new Map<string, HelpCard>();
  for (const c of cards) {
    const key = c.kind === "order" ? `o:${c.orderNumber}` : c.kind === "ticket" ? `t:${c.ticketNumber}` : "contact";
    byKey.delete(key);
    byKey.set(key, c);
  }
  return [...byKey.values()].slice(-6);
}

/** One message to the Help assistant. Identity comes from the session, never from the message. */
export async function askHelp(raw: unknown): Promise<HelpReply> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, ...FAILURES.empty };
  try {
    const [{ owner, limitKey }, user] = await Promise.all([getAiOwner(), getCurrentUser()]);
    const outcome = await chat<SupportCtx, HelpCard>({
      kind: "support",
      message: parsed.data.message,
      conversationId: parsed.data.conversationId,
      owner,
      limitKey,
      system: supportSystemPrompt(!!user),
      tools: SUPPORT_TOOLS,
      ctx: (conversationId) => ({
        userId: user?.id ?? null,
        userEmail: user?.email ?? null,
        conversationId,
        limitKey,
        browserOwns: canAccessOrder,
      }),
      planner: supportMockPlanner,
    });
    if (!outcome.ok) return { ok: false, ...FAILURES[outcome.reason] };
    return { ok: true, conversationId: outcome.conversationId, reply: outcome.reply, cards: tidy(outcome.ui), mock: outcome.mock };
  } catch (error) {
    console.error("[help] failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, ...FAILURES.unavailable };
  }
}
