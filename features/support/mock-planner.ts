import type { MockPlanner } from "@/services/ai/mock";
import type { AiTurn } from "@/services/ai/types";

/*
 * Deterministic stand-in for the model (AI_PROVIDER=mock): routes the customer's words to the
 * real tools so development and tests exercise ownership checks, policies and tickets.
 */

const ORDER = /\bIK-\d{4}-\d{6}\b/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PHONE = /(?:\+?91[\s-]?)?\b\d{10}\b/;

export const supportMockPlanner: MockPlanner = ({ turns }) => {
  const lastUser = [...turns].reverse().find((t): t is Extract<AiTurn, { role: "user" }> => t.role === "user")!;
  const text = lastUser.text;
  const lower = text.toLowerCase();
  const order = text.match(ORDER)?.[0]?.toUpperCase();
  const contact = text.match(EMAIL)?.[0] ?? text.match(PHONE)?.[0];
  const last = turns.at(-1)!;
  const call = (name: string, input: Record<string, unknown>) => ({ text: "", toolCalls: [{ id: `mock-${name}`, name, input }], stop: "tool_use" as const });
  const say = (reply: string) => ({ text: reply, toolCalls: [], stop: "done" as const });

  if (last.role === "user") {
    if (/\b(ticket|human|person|agent|cancel)\b/.test(lower)) {
      return call("create_support_ticket", {
        category: /cancel/.test(lower) ? "cancellation" : "other",
        subject: "Help request from chat",
        description: text,
        ...(order ? { order_number: order } : {}),
        ...(text.match(EMAIL) ? { contact_email: text.match(EMAIL)![0] } : {}),
      });
    }
    if (order && contact) return call("verify_order", { order_number: order, email_or_phone: contact });
    if (order && /\breturn/.test(lower)) return call("check_return_eligibility", { order_number: order });
    if (order) return call("get_order_status", { order_number: order });
    if (/\bmy orders?\b/.test(lower)) return call("list_my_orders", {});
    if (/\b(contact|whatsapp|email)\b/.test(lower)) return call("get_contact_options", {});
    for (const topic of ["shipping", "returns", "privacy", "terms"] as const) {
      if (lower.includes(topic.replace(/s$/, ""))) return call("get_policy", { topic });
    }
    return say("I can help with orders, delivery, returns and refunds. What's your order number?");
  }

  if (last.role === "tool") {
    const result = last.results[0];
    if (result.isError) return say(result.content);
    const data = JSON.parse(result.content) as Record<string, unknown>;
    switch (result.name) {
      case "verify_order":
        return call("get_order_status", { order_number: data.order_number });
      case "get_order_status":
        return say(`Order ${data.order_number} is ${String(data.status).toLowerCase()}.`);
      case "check_return_eligibility":
        return say(String(data.reason));
      case "list_my_orders":
        return say(`You have ${(data.orders as unknown[]).length} recent orders.`);
      case "create_support_ticket":
        return say(`I've opened ticket ${data.ticket_number}. The team will reply by email.`);
      case "get_contact_options":
        return say("Here's how to reach the team.");
      case "get_policy":
        return say(`From our ${data.title}: ${String(data.intro ?? "").slice(0, 200)}`);
    }
  }
  return say("How else can I help?");
};
