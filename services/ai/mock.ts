import { AiUnavailableError, type AiProvider, type AiRequest, type AiResponse, type AiTurn } from "./types";

/** Text every mock reply starts with, so nobody mistakes it for the real assistant. */
export const MOCK_LABEL = "[TEST/MOCK]";

/**
 * Decides the mock's next step from the conversation so far. Each assistant supplies one
 * (P6.2, P6.3) so development and tests exercise the real tools without an API key.
 */
export type MockPlanner = (request: AiRequest) => Omit<AiResponse, "usage" | "raw">;

const echo: MockPlanner = ({ turns }) => {
  const last = [...turns].reverse().find((t): t is Extract<AiTurn, { role: "user" }> => t.role === "user");
  return { text: `You said: ${last?.text ?? ""}`, toolCalls: [], stop: "done" };
};

/** Development and test stand-in for a real model. Never used on a Vercel production deployment. */
export class MockAiProvider implements AiProvider {
  readonly name = "mock" as const;
  readonly model = "mock";

  constructor(private planner: MockPlanner = echo) {}

  async complete(request: AiRequest): Promise<AiResponse> {
    const failure = await testFailure(request);
    if (failure) return failure;
    const step = this.planner(request);
    const text = step.text && !step.text.startsWith(MOCK_LABEL) ? `${MOCK_LABEL} ${step.text}` : step.text;
    return { ...step, text, usage: { inputTokens: 0, outputTokens: 0 } };
  }
}

/**
 * Test commands, so the fallbacks can be checked in a browser without a real provider:
 * a customer message containing one of these makes the mock behave like a failing model.
 * Only the mock reads them; it is never used on a production deployment.
 */
export const MOCK_COMMANDS = {
  fail: "[mock:fail]",
  timeout: "[mock:timeout]",
  refuse: "[mock:refuse]",
  cutoff: "[mock:cutoff]",
  slow: "[mock:slow]",
} as const;

async function testFailure({ turns, signal }: AiRequest): Promise<AiResponse | null> {
  // Only the newest message counts: not history, and not an earlier unanswered question joined to it.
  if (turns.at(-1)?.role !== "user") return null;
  const last = (turns.at(-1) as Extract<AiTurn, { role: "user" }>).text.split("\n\n").at(-1) ?? "";
  if (last.includes(MOCK_COMMANDS.fail)) throw new AiUnavailableError("overloaded");
  if (last.includes(MOCK_COMMANDS.timeout)) throw new AiUnavailableError("timeout");
  if (last.includes(MOCK_COMMANDS.refuse)) return { text: "", toolCalls: [], stop: "refused", usage: { inputTokens: 0, outputTokens: 0 } };
  if (last.includes(MOCK_COMMANDS.cutoff)) return { text: "", toolCalls: [], stop: "max_tokens", usage: { inputTokens: 0, outputTokens: 0 } };
  if (last.includes(MOCK_COMMANDS.slow)) {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 12_000);
      signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new AiUnavailableError("timeout"));
      });
    });
  }
  return null;
}
