import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { AiUnavailableError, type AiProvider, type AiRequest, type AiResponse, type AiStop, type AiTurn } from "./types";

type Effort = "low" | "medium" | "high" | "xhigh" | "max";
type Beta = Anthropic.Beta.Messages.BetaMessageParam;
type BetaBlock = Anthropic.Beta.Messages.BetaContentBlockParam;

const STOPS: Record<string, AiStop> = {
  end_turn: "done",
  stop_sequence: "done",
  tool_use: "tool_use",
  max_tokens: "max_tokens",
  model_context_window_exceeded: "max_tokens",
  refusal: "refused",
};

/** Anthropic Messages API through the official SDK. Called only from the server. */
export class AnthropicProvider implements AiProvider {
  readonly name = "anthropic" as const;
  private client: Anthropic;

  constructor(
    apiKey: string,
    readonly model: string,
    private effort?: Effort,
    /** Tests only: a stand-in for the network. */
    options: { fetch?: typeof fetch; maxRetries?: number } = {},
  ) {
    // The SDK retries connection errors, 408, 409, 429 and 5xx itself (twice by default).
    // Only AI_API_KEY and the public endpoint: never other ANTHROPIC_* variables that the
    // SDK would otherwise read from the environment (tokens, profiles, base URLs).
    this.client = new Anthropic({
      apiKey,
      authToken: null,
      baseURL: "https://api.anthropic.com",
      timeout: 45_000,
      maxRetries: options.maxRetries ?? 2,
      fetch: options.fetch,
    });
  }

  async complete(request: AiRequest): Promise<AiResponse> {
    try {
      const response = await this.client.beta.messages.create(
        {
          model: this.model,
          max_tokens: request.maxTokens,
          system: request.system,
          messages: toMessages(request.turns, this.name),
          tools: request.tools.map((t) => ({
            name: t.name,
            description: t.description,
            input_schema: t.inputSchema as Anthropic.Beta.Messages.BetaTool.InputSchema,
          })),
          ...(this.effort ? { output_config: { effort: this.effort } } : {}),
          // If a safety classifier declines, the API re-runs the request on a suitable model.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { signal: request.signal },
      );
      const text = response.content
        .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      const toolCalls = response.content
        .filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use")
        .map((b) => ({ id: b.id, name: b.name, input: b.input }));
      return {
        text,
        toolCalls,
        stop: STOPS[response.stop_reason ?? ""] ?? "other",
        raw: { provider: this.name, content: response.content },
        usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
      };
    } catch (error) {
      throw toFailure(error);
    }
  }
}

function toMessages(turns: AiTurn[], provider: string): Beta[] {
  return turns.map((turn): Beta => {
    if (turn.role === "user") return { role: "user", content: turn.text };
    if (turn.role === "tool") {
      return {
        role: "user",
        content: turn.results.map((r) => ({
          type: "tool_result" as const,
          tool_use_id: r.id,
          content: r.content,
          is_error: r.isError,
        })),
      };
    }
    // Replay this provider's own content unchanged (thinking blocks must not be edited).
    if (turn.raw?.provider === provider) return { role: "assistant", content: turn.raw.content as BetaBlock[] };
    const blocks: BetaBlock[] = [];
    if (turn.text) blocks.push({ type: "text", text: turn.text });
    for (const call of turn.toolCalls) blocks.push({ type: "tool_use", id: call.id, name: call.name, input: call.input });
    return { role: "assistant", content: blocks.length ? blocks : [{ type: "text", text: "…" }] };
  });
}

function toFailure(error: unknown): AiUnavailableError {
  if (error instanceof AiUnavailableError) return error;
  // Most specific first; never pass provider messages (which may echo request details) to customers.
  if (error instanceof Anthropic.APIConnectionTimeoutError) return new AiUnavailableError("timeout");
  if (error instanceof Anthropic.APIUserAbortError) return new AiUnavailableError("timeout");
  if (error instanceof Anthropic.APIConnectionError) return new AiUnavailableError("network");
  if (error instanceof Anthropic.RateLimitError) return new AiUnavailableError("rate_limited");
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AiUnavailableError("auth");
  }
  if (error instanceof Anthropic.BadRequestError) return new AiUnavailableError("bad_request");
  if (error instanceof Anthropic.APIError) {
    return new AiUnavailableError(error.status && error.status >= 500 ? "overloaded" : "unknown");
  }
  return new AiUnavailableError("unknown");
}
