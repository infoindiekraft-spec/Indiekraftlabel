import "server-only";
import { appendMessages, ensureConversation, loadHistory, type AiKind, type AiMessageRow, type AiOwner } from "@/database/ai";
import { isSupabaseConfigured } from "@/lib/env.public";
import { getAiProvider, AiUnavailableError, type MockPlanner } from "@/services/ai";
import { tidyHistory } from "./history";
import { AI_LIMITS, allowAiMessage, checkMessage } from "./limits";
import { runAssistant } from "./runner";
import type { AiTool } from "./tools";

export type ChatFailure = "empty" | "too_long" | "slow_down" | "daily_limit" | "unavailable";

export type ChatOutcome<Ui> =
  | { ok: true; conversationId: string; reply: string; ui: Ui[]; mock: boolean }
  | { ok: false; reason: ChatFailure };

/** Shown when the provider declined or the answer was cut off; the assistants add their own fallbacks. */
export const REFUSED_REPLY = "I can't help with that here. I can help with Indiekraft products, sizes, orders and returns.";
export const INCOMPLETE_REPLY = "Sorry, I couldn't finish that answer. Could you ask again in fewer words?";

/**
 * One customer message to an assistant, end to end: check the text, apply limits, load the
 * conversation (only the owner's), run the model with the assistant's tools, store the
 * exchange and return the reply. Any provider problem returns `unavailable`, never an error
 * page and never the provider's own message.
 */
export async function chat<Ctx, Ui>(options: {
  kind: AiKind;
  message: unknown;
  conversationId?: string | null;
  owner: AiOwner;
  limitKey: string;
  system: string;
  tools: AiTool<Ctx, Ui>[];
  /** The tools' context, or a function that builds it for the conversation (e.g. to tie proofs to it). */
  ctx: Ctx | ((conversationId: string) => Ctx);
  planner?: MockPlanner;
}): Promise<ChatOutcome<Ui>> {
  const message = checkMessage(options.message);
  if (!message.ok) return { ok: false, reason: message.reason };

  // The assistants answer only from real store data, so they need the database.
  const provider = getAiProvider(options.planner);
  if (!provider || !isSupabaseConfigured()) return { ok: false, reason: "unavailable" };

  const limit = await allowAiMessage(options.kind, options.limitKey);
  if (limit === "slow_down") return { ok: false, reason: "slow_down" };
  if (limit !== "ok") return { ok: false, reason: limit === "daily_limit" ? "daily_limit" : "unavailable" };

  try {
    const conversationId = await ensureConversation(options.kind, options.owner, options.conversationId);
    const history = await loadHistory(conversationId, AI_LIMITS.historyTurns);
    await appendMessages(conversationId, [{ role: "user", content: message.text }]);

    const result = await runAssistant({
      provider,
      system: options.system,
      history: tidyHistory([...history, { role: "user", text: message.text }]),
      tools: options.tools,
      ctx: typeof options.ctx === "function" ? (options.ctx as (id: string) => Ctx)(conversationId) : options.ctx,
      maxSteps: AI_LIMITS.maxSteps,
      signal: AbortSignal.timeout(90_000),
    });

    // An empty answer with no product cards (or a cut-off one) gets a short apology instead.
    const reply = result.status === "refused" ? REFUSED_REPLY : result.reply || (result.ui.length ? "" : INCOMPLETE_REPLY);
    const rows: AiMessageRow[] = result.calls.map((c) => ({ role: "tool", toolName: c.name, ok: c.ok }));
    if (reply) {
      rows.push({ role: "assistant", content: reply.slice(0, 20_000), provider: provider.name, ...result.usage });
    }
    await appendMessages(conversationId, rows);
    return { ok: true, conversationId, reply, ui: result.ui, mock: provider.name === "mock" };
  } catch (error) {
    // Log the reason only: never message text, keys or provider responses.
    console.error("[ai] chat failed", options.kind, error instanceof AiUnavailableError ? error.reason : error instanceof Error ? error.name : "unknown");
    return { ok: false, reason: "unavailable" };
  }
}
