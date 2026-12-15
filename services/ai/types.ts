/*
 * Provider-neutral shapes for the AI assistants. Adapters (Anthropic, the labelled mock)
 * translate these to and from their own API, so the assistants never depend on one vendor.
 */

export type AiToolCall = { id: string; name: string; input: unknown };

export type AiToolResult = { id: string; name: string; content: string; isError: boolean };

export type AiTurn =
  | { role: "user"; text: string }
  | {
      role: "assistant";
      text: string;
      toolCalls: AiToolCall[];
      /**
       * The provider's own content for this turn, sent back unchanged within the same
       * request loop (some providers require their reasoning blocks to be replayed).
       * Never stored and never shown to customers.
       */
      raw?: { provider: string; content: unknown };
    }
  | { role: "tool"; results: AiToolResult[] };

/** A tool as the model sees it: name, description and a JSON Schema for its input. */
export type AiToolSpec = { name: string; description: string; inputSchema: Record<string, unknown> };

export type AiRequest = {
  system: string;
  turns: AiTurn[];
  tools: AiToolSpec[];
  maxTokens: number;
  signal?: AbortSignal;
};

/** done: a final answer; tool_use: wants tools run; max_tokens: cut off; refused: the provider declined. */
export type AiStop = "done" | "tool_use" | "max_tokens" | "refused" | "other";

export type AiResponse = {
  text: string;
  toolCalls: AiToolCall[];
  stop: AiStop;
  raw?: { provider: string; content: unknown };
  usage: { inputTokens: number; outputTokens: number };
};

export interface AiProvider {
  readonly name: "anthropic" | "mock";
  /** The model id in use (for logs), or "mock". */
  readonly model: string;
  complete(request: AiRequest): Promise<AiResponse>;
}

export type AiFailure = "not_configured" | "rate_limited" | "overloaded" | "auth" | "bad_request" | "timeout" | "network" | "unknown";

/** Any provider failure, reduced to a reason the assistants can turn into a friendly fallback. */
export class AiUnavailableError extends Error {
  constructor(
    readonly reason: AiFailure,
    message?: string,
  ) {
    super(message ?? `AI unavailable: ${reason}`);
    this.name = "AiUnavailableError";
  }
}
