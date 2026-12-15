// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));

import { runAssistant } from "@/features/ai/runner";
import { checkMessage, AI_LIMITS } from "@/features/ai/limits";
import { defineTool, ToolError, toolSpec, type AiTool } from "@/features/ai/tools";
import { MOCK_LABEL, MockAiProvider } from "@/services/ai/mock";
import type { AiRequest, AiResponse, AiTurn } from "@/services/ai/types";

type Ctx = { calls: string[] };
type Card = { slug: string };

const search = defineTool<Ctx, Card, z.ZodObject<{ query: z.ZodString; limit: z.ZodOptional<z.ZodNumber> }>>({
  name: "search_products",
  description: "Find products",
  input: z.object({ query: z.string().min(1).max(100), limit: z.number().int().min(1).max(10).optional() }),
  async run(input, ctx) {
    ctx.calls.push(`search:${input.query}`);
    return { forModel: { results: [{ name: "Shirt", price: "₹1,999" }] }, ui: [{ slug: "shirt" }] };
  },
});
const lookup = defineTool<Ctx, Card, z.ZodObject<{ id: z.ZodString }>>({
  name: "lookup",
  description: "Look up",
  input: z.object({ id: z.string() }),
  async run(input) {
    if (input.id === "missing") throw new ToolError("That order was not found.");
    throw new Error("database password is hunter2");
  },
});
const tools = [search, lookup] as AiTool<Ctx, Card>[];

/** A mock that follows a script, one response per model call, and records each request. */
function scripted(steps: Omit<AiResponse, "usage" | "raw">[]) {
  const requests: AiRequest[] = [];
  const provider = new MockAiProvider((req) => {
    requests.push({ ...req, turns: [...req.turns] });
    const step = steps.shift();
    if (!step) throw new Error("script ran out");
    return step;
  });
  return { provider, requests };
}
const user = (text: string): AiTurn => ({ role: "user", text });
const call = (name: string, input: unknown, id = "c1") => ({ id, name, input });

describe("runAssistant", () => {
  it("runs a requested tool, sends its result back and returns the answer with UI items", async () => {
    const { provider, requests } = scripted([
      { text: "", toolCalls: [call("search_products", { query: "linen" })], stop: "tool_use" },
      { text: "Here is a linen shirt.", toolCalls: [], stop: "done" },
    ]);
    const ctx: Ctx = { calls: [] };
    const result = await runAssistant({ provider, system: "s", history: [user("linen?")], tools, ctx, maxSteps: 4 });
    expect(result.status).toBe("ok");
    expect(result.reply).toBe(`${MOCK_LABEL} Here is a linen shirt.`);
    expect(result.ui).toEqual([{ slug: "shirt" }]);
    expect(result.calls).toEqual([{ name: "search_products", ok: true }]);
    expect(ctx.calls).toEqual(["search:linen"]);
    const second = requests[1].turns;
    expect(second.at(-1)).toEqual({
      role: "tool",
      results: [{ id: "c1", name: "search_products", content: JSON.stringify({ results: [{ name: "Shirt", price: "₹1,999" }] }), isError: false }],
    });
    expect(requests[0].tools.map((t) => t.name)).toEqual(["search_products", "lookup"]);
  });

  it("refuses invalid input without running the tool and tells the model what was wrong", async () => {
    const { provider, requests } = scripted([
      { text: "", toolCalls: [call("search_products", { query: "", limit: 50 })], stop: "tool_use" },
      { text: "Sorry.", toolCalls: [], stop: "done" },
    ]);
    const ctx: Ctx = { calls: [] };
    const result = await runAssistant({ provider, system: "s", history: [user("x")], tools, ctx, maxSteps: 4 });
    expect(ctx.calls).toEqual([]);
    expect(result.calls).toEqual([{ name: "search_products", ok: false }]);
    const tool = requests[1].turns.at(-1) as Extract<AiTurn, { role: "tool" }>;
    expect(tool.results[0].isError).toBe(true);
    expect(tool.results[0].content).toMatch(/^Invalid input\. query: .*; limit: /);
  });

  it("answers unknown tools, safe tool errors and unexpected failures without leaking details", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { provider, requests } = scripted([
      {
        text: "Checking.",
        toolCalls: [call("drop_tables", {}, "a"), call("lookup", { id: "missing" }, "b"), call("lookup", { id: "x" }, "c")],
        stop: "tool_use",
      },
      { text: "Done.", toolCalls: [], stop: "done" },
    ]);
    const result = await runAssistant({ provider, system: "s", history: [user("x")], tools, ctx: { calls: [] }, maxSteps: 4 });
    const tool = requests[1].turns.at(-1) as Extract<AiTurn, { role: "tool" }>;
    expect(tool.results.map((r) => [r.id, r.isError])).toEqual([["a", true], ["b", true], ["c", true]]);
    expect(tool.results[0].content).toBe("There is no tool called drop_tables.");
    expect(tool.results[1].content).toBe("That order was not found.");
    expect(tool.results[2].content).not.toContain("hunter2");
    expect(JSON.stringify(error.mock.calls)).not.toContain("hunter2");
    // The assistant turn (with its text) is kept so the model sees its own tool calls.
    expect(requests[1].turns[1]).toMatchObject({ role: "assistant", text: `${MOCK_LABEL} Checking.` });
    expect(result.status).toBe("ok");
    error.mockRestore();
  });

  it("stops after the step limit, and reports refusals and cut-off answers", async () => {
    const loop = scripted(Array.from({ length: 3 }, () => ({ text: "", toolCalls: [call("search_products", { query: "a" })], stop: "tool_use" as const })));
    const looped = await runAssistant({ provider: loop.provider, system: "s", history: [user("x")], tools, ctx: { calls: [] }, maxSteps: 3 });
    expect(looped).toMatchObject({ status: "incomplete", reply: "" });
    expect(looped.calls).toHaveLength(3);

    const refused = await runAssistant({
      provider: scripted([{ text: "", toolCalls: [], stop: "refused" }]).provider,
      system: "s", history: [user("x")], tools, ctx: { calls: [] }, maxSteps: 3,
    });
    expect(refused.status).toBe("refused");

    // A tool call cut off by the token limit is never run.
    const ctx: Ctx = { calls: [] };
    const cut = await runAssistant({
      provider: scripted([{ text: "Part", toolCalls: [call("search_products", { query: "a" })], stop: "max_tokens" }]).provider,
      system: "s", history: [user("x")], tools, ctx, maxSteps: 3,
    });
    expect(cut.status).toBe("incomplete");
    expect(ctx.calls).toEqual([]);
  });

  it("cuts very large tool results", async () => {
    const big = defineTool<Ctx, Card, z.ZodObject<Record<string, never>>>({
      name: "big", description: "b", input: z.object({}),
      async run() { return { forModel: "x".repeat(20_000) }; },
    });
    const { provider, requests } = scripted([
      { text: "", toolCalls: [call("big", {})], stop: "tool_use" },
      { text: "ok", toolCalls: [], stop: "done" },
    ]);
    await runAssistant({ provider, system: "s", history: [user("x")], tools: [big], ctx: { calls: [] }, maxSteps: 2 });
    const content = (requests[1].turns.at(-1) as Extract<AiTurn, { role: "tool" }>).results[0].content;
    expect(content.length).toBeLessThan(12_100);
    expect(content.endsWith("…(cut)")).toBe(true);
  });
});

describe("tool specs", () => {
  it("turns the input schema into JSON Schema without the $schema key", () => {
    const spec = toolSpec(search as AiTool<unknown, unknown>);
    expect(spec.name).toBe("search_products");
    expect(spec.inputSchema).not.toHaveProperty("$schema");
    expect(spec.inputSchema).toMatchObject({
      type: "object",
      properties: { query: { type: "string", minLength: 1, maxLength: 100 }, limit: { type: "integer" } },
      required: ["query"],
    });
  });
});

describe("message checks", () => {
  it("trims, removes control characters and enforces the length limit", () => {
    expect(checkMessage("  hi\u0000 there\u0007 ")).toEqual({ ok: true, text: "hi there" });
    expect(checkMessage("line one\nline two")).toEqual({ ok: true, text: "line one\nline two" });
    expect(checkMessage("   ")).toEqual({ ok: false, reason: "empty" });
    expect(checkMessage(42)).toEqual({ ok: false, reason: "empty" });
    expect(checkMessage("a".repeat(AI_LIMITS.messageChars))).toMatchObject({ ok: true });
    expect(checkMessage("a".repeat(AI_LIMITS.messageChars + 1))).toEqual({ ok: false, reason: "too_long" });
  });

  it("labels every mock reply", async () => {
    const reply = await new MockAiProvider().complete({ system: "", turns: [user("hello")], tools: [], maxTokens: 10 });
    expect(reply.text).toBe(`${MOCK_LABEL} You said: hello`);
  });
});
