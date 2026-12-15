// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { AnthropicProvider } from "@/services/ai/anthropic";
import { AiUnavailableError, type AiRequest } from "@/services/ai/types";

const request: AiRequest = {
  system: "You are the stylist.",
  turns: [
    { role: "user", text: "Something for a dinner?" },
    { role: "assistant", text: "Let me look.", toolCalls: [{ id: "t1", name: "search_products", input: { query: "dinner" } }] },
    { role: "tool", results: [{ id: "t1", name: "search_products", content: "[]", isError: false }] },
  ],
  tools: [{ name: "search_products", description: "Find products", inputSchema: { type: "object", properties: {} } }],
  maxTokens: 1000,
};

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit; headers: Map<string, string> }[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    // The SDK passes its own Headers object; read it by iterating.
    const headers = new Map<string, string>();
    for (const [k, v] of init?.headers as Iterable<[string, string]>) headers.set(k.toLowerCase(), v);
    calls.push({ url: String(url), init: init ?? {}, headers });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { fn, calls };
}

const message = (over: Record<string, unknown>) => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-opus-5-5",
  content: [],
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: { input_tokens: 12, output_tokens: 7 },
  ...over,
});

describe("AnthropicProvider", () => {
  it("sends the conversation, tools and safety fallbacks, and reads tool calls back", async () => {
    const thinking = { type: "thinking", thinking: "", signature: "sig" };
    const { fn, calls } = fakeFetch(
      200,
      message({
        stop_reason: "tool_use",
        content: [thinking, { type: "text", text: "Checking sizes." }, { type: "tool_use", id: "t2", name: "get_sizes", input: { slug: "a" } }],
      }),
    );
    const provider = new AnthropicProvider("test-key", "claude-opus-5-5", "low", { fetch: fn, maxRetries: 0 });
    const res = await provider.complete(request);

    expect(res).toMatchObject({
      text: "Checking sizes.",
      toolCalls: [{ id: "t2", name: "get_sizes", input: { slug: "a" } }],
      stop: "tool_use",
      usage: { inputTokens: 12, outputTokens: 7 },
    });
    // The provider's own blocks are kept so they can be replayed unchanged.
    expect(res.raw).toEqual({ provider: "anthropic", content: expect.arrayContaining([thinking]) });

    const sent = JSON.parse(String(calls[0].init.body));
    const headers = calls[0].headers;
    expect(calls[0].url).toBe("https://api.anthropic.com/v1/messages");
    // Only AI_API_KEY is sent (this SDK version sends it as a bearer token).
    expect(headers.get("authorization")).toBe("Bearer test-key");
    expect(headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    expect(sent).toMatchObject({
      model: "claude-opus-5-5",
      max_tokens: 1000,
      system: "You are the stylist.",
      fallbacks: "default",
      output_config: { effort: "low" },
      tools: [{ name: "search_products", description: "Find products", input_schema: { type: "object", properties: {} } }],
    });
    expect(sent.messages).toEqual([
      { role: "user", content: "Something for a dinner?" },
      {
        role: "assistant",
        content: [
          { type: "text", text: "Let me look." },
          { type: "tool_use", id: "t1", name: "search_products", input: { query: "dinner" } },
        ],
      },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "[]", is_error: false }] },
    ]);
    // No thinking or sampling settings that the default model rejects.
    expect(sent).not.toHaveProperty("thinking");
    expect(sent).not.toHaveProperty("temperature");
  });

  it("replays its own earlier content unchanged", async () => {
    const { fn, calls } = fakeFetch(200, message({ content: [{ type: "text", text: "Done" }] }));
    const provider = new AnthropicProvider("k", "claude-opus-5-5", undefined, { fetch: fn, maxRetries: 0 });
    const raw = [{ type: "thinking", thinking: "", signature: "abc" }, { type: "tool_use", id: "t1", name: "x", input: {} }];
    const res = await provider.complete({
      ...request,
      turns: [request.turns[0], { ...request.turns[1], raw: { provider: "anthropic", content: raw } } as AiRequest["turns"][number], request.turns[2]],
    });
    expect(res).toMatchObject({ text: "Done", stop: "done", toolCalls: [] });
    const sent = JSON.parse(String(calls[0].init.body));
    expect(sent.messages[1]).toEqual({ role: "assistant", content: raw });
    expect(sent).not.toHaveProperty("output_config");
  });

  it("maps stop reasons", async () => {
    for (const [reason, stop] of [["refusal", "refused"], ["max_tokens", "max_tokens"], ["pause_turn", "other"]] as const) {
      const { fn } = fakeFetch(200, message({ stop_reason: reason }));
      const res = await new AnthropicProvider("k", "m", undefined, { fetch: fn, maxRetries: 0 }).complete(request);
      expect(res.stop).toBe(stop);
    }
  });

  it("turns API errors into reasons without passing the provider's message on", async () => {
    const cases = [
      [401, "auth"],
      [403, "auth"],
      [400, "bad_request"],
      [429, "rate_limited"],
      [529, "overloaded"],
      [500, "overloaded"],
    ] as const;
    for (const [status, reason] of cases) {
      const { fn } = fakeFetch(status, { type: "error", error: { type: "x", message: "secret detail" } });
      const err = await new AnthropicProvider("k", "m", undefined, { fetch: fn, maxRetries: 0 }).complete(request).catch((e) => e);
      expect(err).toBeInstanceOf(AiUnavailableError);
      expect(err.reason).toBe(reason);
      expect(err.message).not.toContain("secret detail");
    }
    const offline = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    const err = await new AnthropicProvider("k", "m", undefined, { fetch: offline, maxRetries: 0 }).complete(request).catch((e) => e);
    expect(err).toMatchObject({ reason: "network" });
  });
});

describe("getAiProvider", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  async function pick(env: Record<string, string>) {
    vi.resetModules();
    for (const name of ["AI_PROVIDER", "AI_API_KEY", "AI_MODEL", "AI_EFFORT", "VERCEL_ENV"]) vi.stubEnv(name, env[name] ?? "");
    const { getAiProvider } = await import("@/services/ai");
    return getAiProvider();
  }
  it("chooses from environment variables", async () => {
    expect(await pick({})).toBeNull();
    expect(await pick({ AI_PROVIDER: "anthropic" })).toBeNull();
    expect(await pick({ AI_PROVIDER: "anthropic", AI_API_KEY: "k" })).toMatchObject({ name: "anthropic", model: "claude-opus-5-5" });
    expect(await pick({ AI_PROVIDER: "anthropic", AI_API_KEY: "k", AI_MODEL: "claude-sonnet-5-5" })).toMatchObject({ model: "claude-sonnet-5-5" });
    expect(await pick({ AI_PROVIDER: "mock" })).toMatchObject({ name: "mock" });
    expect(await pick({ AI_PROVIDER: "mock", VERCEL_ENV: "production" })).toBeNull();
    await expect(pick({ AI_PROVIDER: "openai-ish" })).rejects.toThrow(/AI_PROVIDER/);
  });
});
