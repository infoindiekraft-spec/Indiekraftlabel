"use server";

import { z } from "zod";
import { chat, type ChatFailure } from "@/features/ai/chat";
import { getAiOwner } from "@/features/ai/session";
import { stylistMockPlanner } from "./mock-planner";
import { stylistSystemPrompt } from "./prompt";
import { STYLIST_TOOLS, type StylistCtx } from "./tools";
import { tidyCards } from "./cards";
import type { StylistCard, StylistPage, StylistReply } from "./types";

const input = z.object({
  // Length is checked (with a friendly message) by chat(); this only bounds the request.
  message: z.string().max(5000),
  conversationId: z.string().uuid().nullable().optional(),
  page: z
    .object({
      type: z.enum(["product", "collection", "search", "other"]),
      slug: z.string().regex(/^[a-z0-9-]{1,100}$/).optional(),
    })
    .optional(),
});

const FAILURES: Record<ChatFailure, { message: string; fallback: boolean; retry?: boolean }> = {
  empty: { message: "Type a question first.", fallback: false },
  too_long: { message: "Please keep your message under 1,000 characters.", fallback: false },
  slow_down: { message: "You're sending messages quickly. Please wait a minute and try again.", fallback: false },
  daily_limit: { message: "You've reached today's limit for the stylist.", fallback: true },
  unavailable: { message: "The stylist isn't available right now.", fallback: true, retry: true },
};

/** One message to the stylist. Server Actions check the request's origin (CSRF). */
export async function askStylist(raw: unknown): Promise<StylistReply> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, ...FAILURES.empty };
  const page: StylistPage = parsed.data.page ?? { type: "other" };
  try {
    const { owner, limitKey } = await getAiOwner();
    const outcome = await chat<StylistCtx, StylistCard>({
      kind: "stylist",
      message: parsed.data.message,
      conversationId: parsed.data.conversationId,
      owner,
      limitKey,
      system: stylistSystemPrompt(page),
      tools: STYLIST_TOOLS,
      ctx: {},
      planner: stylistMockPlanner,
    });
    if (!outcome.ok) return { ok: false, ...FAILURES[outcome.reason] };
    return { ok: true, conversationId: outcome.conversationId, reply: outcome.reply, cards: tidyCards(outcome.ui), mock: outcome.mock };
  } catch (error) {
    console.error("[stylist] failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, ...FAILURES.unavailable };
  }
}
