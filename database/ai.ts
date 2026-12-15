import "server-only";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { AiTurn } from "@/services/ai/types";

/*
 * AI conversation storage. Service role only, after the server has worked out who the
 * customer is: a conversation is found only together with its owner, so one customer can
 * never continue (or read) another's.
 */

export type AiKind = "stylist" | "support";
export type AiOwner = { userId: string } | { sessionKey: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The owner's conversation with that id and kind, or a new one when it is missing or not theirs. */
export async function ensureConversation(kind: AiKind, owner: AiOwner, conversationId?: string | null): Promise<string> {
  const db = getAdminSupabase();
  if (conversationId && UUID.test(conversationId)) {
    let q = db.from("ai_conversations").select("id").eq("id", conversationId).eq("kind", kind);
    q = "userId" in owner ? q.eq("user_id", owner.userId) : q.eq("session_key", owner.sessionKey).is("user_id", null);
    const { data, error } = await q.maybeSingle();
    if (error) throw error;
    if (data) return data.id;
  }
  const { data, error } = await db
    .from("ai_conversations")
    .insert("userId" in owner ? { kind, user_id: owner.userId } : { kind, session_key: owner.sessionKey })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

/** The last `limit` customer and assistant messages, oldest first, as plain text turns. */
export async function loadHistory(conversationId: string, limit: number): Promise<AiTurn[]> {
  const { data, error } = await getAdminSupabase()
    .from("ai_messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .in("role", ["user", "assistant"])
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const turns: AiTurn[] = data
    .reverse()
    .map((m) => (m.role === "user" ? { role: "user", text: m.content } : { role: "assistant", text: m.content, toolCalls: [] }));
  // The provider expects the conversation to start with the customer.
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns;
}

export type AiMessageRow =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; provider: string; inputTokens: number; outputTokens: number }
  | { role: "tool"; toolName: string; ok: boolean };

export async function appendMessages(conversationId: string, rows: AiMessageRow[]): Promise<void> {
  if (!rows.length) return;
  const { error } = await getAdminSupabase()
    .from("ai_messages")
    .insert(
      rows.map((r) =>
        r.role === "tool"
          ? // Only which tool ran and whether it worked: no inputs or results (they may hold personal data).
            { conversation_id: conversationId, role: "tool", tool_name: r.toolName, content: r.ok ? "ok" : "failed" }
          : r.role === "assistant"
            ? {
                conversation_id: conversationId,
                role: "assistant",
                content: r.content,
                provider: r.provider,
                input_tokens: r.inputTokens,
                output_tokens: r.outputTokens,
              }
            : { conversation_id: conversationId, role: "user", content: r.content },
      ),
    );
  if (error) throw error;
}
