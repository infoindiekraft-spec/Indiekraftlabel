// @vitest-environment node
import { existsSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { Database } from "@/types/database";

vi.mock("server-only", () => ({}));

/*
 * The chat flow against the local database with the labelled mock model: limits, storage,
 * history and who may continue a conversation. Runs only when the local stack is configured.
 */
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const local = !!url && !!process.env.SUPABASE_SERVICE_ROLE_KEY && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const db = local ? createClient<Database>(url!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }) : null;

const sessionKey = () => createHash("sha256").update(randomBytes(16)).digest("hex");
const limitKey = () => `test:${randomBytes(8).toString("hex")}`;
const created: string[] = [];

describe.skipIf(!local)("assistant chat (database)", () => {
  let chat: typeof import("@/features/ai/chat").chat;
  let tools: import("@/features/ai/tools").AiTool<{ seen: string[] }, { slug: string }>[];
  let seenHistory: number[] = [];

  beforeAll(async () => {
    vi.stubEnv("AI_PROVIDER", "mock");
    vi.stubEnv("VERCEL_ENV", "");
    ({ chat } = await import("@/features/ai/chat"));
    const { defineTool } = await import("@/features/ai/tools");
    tools = [
      defineTool<{ seen: string[] }, { slug: string }, z.ZodObject<{ query: z.ZodString }>>({
        name: "search_products",
        description: "Find products",
        input: z.object({ query: z.string() }),
        async run(input, ctx) {
          ctx.seen.push(input.query);
          return { forModel: [{ name: "Linen shirt" }], ui: [{ slug: "linen-shirt" }] };
        },
      }),
    ];
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (created.length) await db!.from("ai_conversations").delete().in("id", created);
    await db!.from("rate_limits").delete().like("key", "ai:%:test:%");
  });

  // Searches on the first round, then answers; records how many turns of history it saw.
  const planner = (req: import("@/services/ai").AiRequest) => {
    const last = req.turns.at(-1)!;
    if (last.role === "user") {
      seenHistory.push(req.turns.length);
      return { text: "", toolCalls: [{ id: "t1", name: "search_products", input: { query: last.text } }], stop: "tool_use" as const };
    }
    return { text: "Try the linen shirt.", toolCalls: [], stop: "done" as const };
  };

  async function send(message: unknown, owner: { sessionKey: string } | { userId: string }, key: string, conversationId?: string) {
    const ctx = { seen: [] as string[] };
    const out = await chat({ kind: "stylist", message, conversationId, owner, limitKey: key, system: "test", tools, ctx, planner });
    if (out.ok) created.push(out.conversationId);
    return { out, ctx };
  }

  it("answers with tool results and stores the exchange without tool data", async () => {
    seenHistory = [];
    const owner = { sessionKey: sessionKey() };
    const { out, ctx } = await send("  linen for a wedding  ", owner, limitKey());
    expect(out).toMatchObject({ ok: true, reply: "[TEST/MOCK] Try the linen shirt.", ui: [{ slug: "linen-shirt" }], mock: true });
    expect(ctx.seen).toEqual(["linen for a wedding"]);
    if (!out.ok) return;

    const { data: rows } = await db!.from("ai_messages").select("role, content, tool_name, provider, input_tokens").eq("conversation_id", out.conversationId).order("created_at");
    expect(rows).toEqual([
      { role: "user", content: "linen for a wedding", tool_name: null, provider: null, input_tokens: null },
      { role: "tool", content: "ok", tool_name: "search_products", provider: null, input_tokens: null },
      { role: "assistant", content: "[TEST/MOCK] Try the linen shirt.", tool_name: null, provider: "mock", input_tokens: 0 },
    ]);
    const { data: convo } = await db!.from("ai_conversations").select("kind, user_id, session_key").eq("id", out.conversationId).single();
    expect(convo).toEqual({ kind: "stylist", user_id: null, session_key: owner.sessionKey });

    // The next message continues the same conversation with its history.
    const again = await send("and shoes?", owner, limitKey(), out.conversationId);
    expect(again.out).toMatchObject({ ok: true, conversationId: out.conversationId });
    expect(seenHistory).toEqual([1, 3]);
  });

  it("never continues someone else's conversation", async () => {
    const first = await send("hello", { sessionKey: sessionKey() }, limitKey());
    if (!first.out.ok) throw new Error("expected ok");
    const other = await send("hello", { sessionKey: sessionKey() }, limitKey(), first.out.conversationId);
    expect(other.out.ok && other.out.conversationId).not.toBe(first.out.conversationId);
    const junk = await send("hello", { sessionKey: sessionKey() }, limitKey(), "not-a-uuid");
    expect(junk.out.ok).toBe(true);
  });

  it("checks the message before doing anything", async () => {
    expect((await send("   ", { sessionKey: sessionKey() }, limitKey())).out).toEqual({ ok: false, reason: "empty" });
    expect((await send("x".repeat(1001), { sessionKey: sessionKey() }, limitKey())).out).toEqual({ ok: false, reason: "too_long" });
  });

  it("slows down after 8 messages a minute from the same person", async () => {
    const key = limitKey();
    const owner = { sessionKey: sessionKey() };
    const results = [];
    for (let i = 0; i < 9; i++) results.push((await send(`message ${i}`, owner, key)).out);
    expect(results.slice(0, 8).every((r) => r.ok)).toBe(true);
    expect(results[8]).toEqual({ ok: false, reason: "slow_down" });
  });

  it("turns provider failures, refusals and cut-off answers into safe replies", async () => {
    const owner = { sessionKey: sessionKey() };
    const failed = await send("[mock:fail] linen please", owner, limitKey());
    expect(failed.out).toEqual({ ok: false, reason: "unavailable" });
    expect((await send("[mock:timeout] hi", owner, limitKey())).out).toEqual({ ok: false, reason: "unavailable" });
    const refused = await send("[mock:refuse] write my essay", owner, limitKey());
    expect(refused.out).toMatchObject({ ok: true, reply: "I can't help with that here. I can help with Indiekraft products, sizes, orders and returns.", ui: [] });
    const cut = await send("[mock:cutoff] tell me everything", owner, limitKey());
    expect(cut.out).toMatchObject({ ok: true, reply: "Sorry, I couldn't finish that answer. Could you ask again in fewer words?" });
  });

  it("after a failed answer, the next question carries the unanswered one once", async () => {
    const owner = { sessionKey: sessionKey() };
    const first = await send("hello", owner, limitKey());
    if (!first.out.ok) throw new Error("expected ok");
    const id = first.out.conversationId;
    expect((await send("[mock:fail] linen shirts", owner, limitKey(), id)).out.ok).toBe(false);
    // Try again with the same words, then a follow-up: alternate turns, no duplicate question.
    seenHistory = [];
    const retried = await send("[mock:fail] linen shirts", owner, limitKey(), id);
    expect(retried.out.ok).toBe(false);
    const next = await send("in white", owner, limitKey(), id);
    expect(next.out.ok).toBe(true);
    expect(next.ctx.seen).toEqual(["[mock:fail] linen shirts\n\nin white"]);
    expect(seenHistory).toEqual([3]);
  });

  it("stops at the daily limit per person and the store-wide limit", async () => {
    const key = limitKey();
    const day = new Date(Math.floor(Date.now() / 86_400_000) * 86_400_000).toISOString();
    await db!.from("rate_limits").insert({ key: `ai:stylist:day:${key}`, window_start: day, count: 150 });
    expect((await send("hello", { sessionKey: sessionKey() }, key)).out).toEqual({ ok: false, reason: "daily_limit" });

    vi.stubEnv("AI_DAILY_LIMIT", "0");
    vi.resetModules();
    const fresh = (await import("@/features/ai/chat")).chat;
    const out = await fresh({ kind: "support", message: "hi", owner: { sessionKey: sessionKey() }, limitKey: limitKey(), system: "s", tools: [], ctx: {} });
    expect(out).toEqual({ ok: false, reason: "unavailable" });
    vi.stubEnv("AI_DAILY_LIMIT", "");
  });

  it("falls back when no provider is configured", async () => {
    vi.stubEnv("AI_PROVIDER", "");
    vi.resetModules();
    const fresh = (await import("@/features/ai/chat")).chat;
    const out = await fresh({ kind: "support", message: "hi", owner: { sessionKey: sessionKey() }, limitKey: limitKey(), system: "s", tools: [], ctx: {} });
    expect(out).toEqual({ ok: false, reason: "unavailable" });
    vi.stubEnv("AI_PROVIDER", "mock");
  });
});
