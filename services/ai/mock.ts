import type { AiProvider, AiRequest, AiResponse, AiTurn } from "./types";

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
    const step = this.planner(request);
    const text = step.text && !step.text.startsWith(MOCK_LABEL) ? `${MOCK_LABEL} ${step.text}` : step.text;
    return { ...step, text, usage: { inputTokens: 0, outputTokens: 0 } };
  }
}
