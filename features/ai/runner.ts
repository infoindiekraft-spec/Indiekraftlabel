import { AiUnavailableError, type AiProvider, type AiToolCall, type AiToolResult, type AiTurn } from "@/services/ai/types";
import { ToolError, toolSpec, type AiTool } from "./tools";

export type RunResult<Ui> = {
  /** The assistant's reply ("" when it gave none). */
  reply: string;
  /** ok; refused: the provider declined; incomplete: cut off or too many tool rounds. */
  status: "ok" | "refused" | "incomplete";
  /** UI items the tools produced, in order (e.g. product cards). */
  ui: Ui[];
  /** Tools called, with whether each succeeded (for logs and tests; never inputs or outputs). */
  calls: { name: string; ok: boolean }[];
  usage: { inputTokens: number; outputTokens: number };
};

const MAX_TOOL_RESULT_CHARS = 12_000;
const GENERIC_TOOL_ERROR = "This check failed. Say you could not check it right now and suggest another way.";

/**
 * The tool-calling loop: ask the model, run the tools it asks for (input checked first),
 * send the results back, and repeat until it answers or `maxSteps` rounds pass.
 * Provider failures throw AiUnavailableError for the caller's fallback.
 */
export async function runAssistant<Ctx, Ui>(options: {
  provider: AiProvider;
  system: string;
  history: AiTurn[];
  tools: AiTool<Ctx, Ui>[];
  ctx: Ctx;
  maxSteps: number;
  maxTokens?: number;
  signal?: AbortSignal;
}): Promise<RunResult<Ui>> {
  const { provider, tools, ctx } = options;
  const byName = new Map(tools.map((t) => [t.name, t]));
  const specs = tools.map((t) => toolSpec(t as AiTool<unknown, unknown>));
  const turns: AiTurn[] = [...options.history];
  const ui: Ui[] = [];
  const calls: RunResult<Ui>["calls"] = [];
  const usage = { inputTokens: 0, outputTokens: 0 };

  for (let step = 0; step < options.maxSteps; step++) {
    if (options.signal?.aborted) throw new AiUnavailableError("timeout");
    const response = await provider.complete({
      system: options.system,
      turns,
      tools: specs,
      maxTokens: options.maxTokens ?? 16_000,
      signal: options.signal,
    });
    usage.inputTokens += response.usage.inputTokens;
    usage.outputTokens += response.usage.outputTokens;

    if (response.stop === "refused") return { reply: "", status: "refused", ui, calls, usage };
    if (response.stop !== "tool_use" || response.toolCalls.length === 0) {
      const complete = response.stop === "done";
      return { reply: response.text, status: complete ? "ok" : "incomplete", ui, calls, usage };
    }

    turns.push({ role: "assistant", text: response.text, toolCalls: response.toolCalls, raw: response.raw });
    // One at a time, in the order asked: some tools change state (the cart) and must not race.
    const results: AiToolResult[] = [];
    for (const call of response.toolCalls) {
      const result = await runTool(byName.get(call.name), call, ctx);
      calls.push({ name: call.name, ok: !result.isError });
      if (result.ui) ui.push(...result.ui);
      results.push(result.result);
    }
    turns.push({ role: "tool", results });
  }
  return { reply: "", status: "incomplete", ui, calls, usage };
}

async function runTool<Ctx, Ui>(
  tool: AiTool<Ctx, Ui> | undefined,
  call: AiToolCall,
  ctx: Ctx,
): Promise<{ result: AiToolResult; isError: boolean; ui?: Ui[] }> {
  const fail = (content: string) => ({
    result: { id: call.id, name: call.name, content, isError: true },
    isError: true,
  });
  if (!tool) return fail(`There is no tool called ${call.name}.`);
  const parsed = tool.input.safeParse(call.input);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "input"}: ${i.message}`);
    return fail(`Invalid input. ${issues.join("; ")}`);
  }
  try {
    const output = await tool.run(parsed.data as never, ctx);
    let content = JSON.stringify(output.forModel ?? null);
    if (content.length > MAX_TOOL_RESULT_CHARS) content = `${content.slice(0, MAX_TOOL_RESULT_CHARS)}…(cut)`;
    return { result: { id: call.id, name: call.name, content, isError: false }, isError: false, ui: output.ui };
  } catch (error) {
    if (error instanceof ToolError) return fail(error.message);
    console.error("[ai] tool failed", call.name, error instanceof Error ? error.name : "unknown");
    return fail(GENERIC_TOOL_ERROR);
  }
}
