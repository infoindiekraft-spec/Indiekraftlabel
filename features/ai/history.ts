import type { AiTurn } from "@/services/ai/types";

export type TextTurn = Extract<AiTurn, { role: "user" }> | Extract<AiTurn, { role: "assistant" }>;

/**
 * Stored history as the model should see it: starting with the customer, with no two turns
 * in a row from the same side. A question whose answer failed (or was only product cards)
 * has no stored reply, so the next question is joined to it instead of sent twice in a row;
 * the same question asked again (Try again) is kept once.
 */
export function tidyHistory(turns: TextTurn[]): TextTurn[] {
  const out: TextTurn[] = [];
  for (const t of turns) {
    if (!t.text.trim()) continue;
    const prev = out.at(-1);
    if (prev && prev.role === t.role) {
      if (prev.text.split("\n\n").at(-1) !== t.text) prev.text = `${prev.text}\n\n${t.text}`;
    }
    else out.push(t.role === "user" ? { role: "user", text: t.text } : { role: "assistant", text: t.text, toolCalls: [] });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}
