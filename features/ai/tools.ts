import { z } from "zod";
import type { AiToolSpec } from "@/services/ai/types";

/**
 * A server-side tool an assistant may call. The model only chooses a tool and its input;
 * the input is checked against `input` before `run` sees it, and `run` uses fixed,
 * parameterised queries. The model never writes SQL and never sees internal ids it
 * does not need.
 */
export type AiTool<Ctx, Ui> = {
  name: string;
  description: string;
  input: z.ZodType;
  run(input: never, ctx: Ctx): Promise<ToolOutput<Ui>>;
};

/** `forModel` is sent back to the model as JSON; `ui` (optional) is rendered for the customer, e.g. product cards. */
export type ToolOutput<Ui> = { forModel: unknown; ui?: Ui[] };

/** Typed helper: infers `run`'s input from the schema. */
export function defineTool<Ctx, Ui, S extends z.ZodType>(tool: {
  name: string;
  description: string;
  input: S;
  run(input: z.output<S>, ctx: Ctx): Promise<ToolOutput<Ui>>;
}): AiTool<Ctx, Ui> {
  return tool as unknown as AiTool<Ctx, Ui>;
}

/**
 * A failure whose message is safe to show the model (and so the customer), such as
 * "That order was not found." Any other error becomes a generic message.
 */
export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolError";
  }
}

export function toolSpec(tool: AiTool<unknown, unknown>): AiToolSpec {
  const { $schema: _schema, ...schema } = z.toJSONSchema(tool.input, { io: "input" }) as Record<string, unknown>;
  void _schema;
  return { name: tool.name, description: tool.description, inputSchema: schema };
}
