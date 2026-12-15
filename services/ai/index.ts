import "server-only";
import { optionalServerEnv } from "@/lib/env.server";
import { AnthropicProvider } from "./anthropic";
import { MockAiProvider, type MockPlanner } from "./mock";
import type { AiProvider } from "./types";

export * from "./types";
export { MOCK_LABEL, MockAiProvider, type MockPlanner } from "./mock";

export const DEFAULT_AI_MODEL = "claude-opus-5-5";

/**
 * The AI provider for this deployment, chosen by environment variables:
 * - AI_PROVIDER=anthropic with AI_API_KEY (model AI_MODEL, default claude-opus-5-5);
 * - AI_PROVIDER=mock: a labelled stand-in, only outside a Vercel production deployment;
 * - otherwise none: the assistants show their fallback (browse and filters, contact details).
 * `planner` drives the mock for the calling assistant.
 */
export function getAiProvider(planner?: MockPlanner): AiProvider | null {
  const provider = optionalServerEnv("AI_PROVIDER");
  if (provider === "anthropic") {
    const key = optionalServerEnv("AI_API_KEY");
    if (!key) return null;
    return new AnthropicProvider(key, optionalServerEnv("AI_MODEL") ?? DEFAULT_AI_MODEL, optionalServerEnv("AI_EFFORT"));
  }
  if (provider === "mock" && optionalServerEnv("VERCEL_ENV") !== "production") return new MockAiProvider(planner);
  return null;
}
