// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { supportMockPlanner } from "@/features/support/mock-planner";
import { supportSystemPrompt } from "@/features/support/prompt";
import type { AiRequest, AiTurn } from "@/services/ai/types";

vi.mock("server-only", () => ({}));

const req = (turns: AiTurn[]): AiRequest => ({ system: "", turns, tools: [], maxTokens: 1 });
const ask = (text: string) => supportMockPlanner(req([{ role: "user", text }]));
const after = (name: string, content: unknown, isError = false) =>
  supportMockPlanner(
    req([
      { role: "user", text: "x" },
      { role: "assistant", text: "", toolCalls: [] },
      { role: "tool", results: [{ id: "1", name, content: typeof content === "string" ? content : JSON.stringify(content), isError }] },
    ]),
  );

describe("help prompt", () => {
  it("holds the safety rules and who the customer is", () => {
    const p = supportSystemPrompt(false);
    expect(p).toContain("call verify_order before get_order_status");
    expect(p).toContain("You cannot cancel orders, issue refunds");
    expect(p).toContain("Never say any of these happened");
    expect(p).toContain("Only say a ticket exists after create_support_ticket returned its number");
    expect(p).toContain("Never ask for passwords, card numbers, OTPs or UPI PINs");
    expect(p).toContain("not signed in");
    expect(supportSystemPrompt(true)).toContain("The customer is signed in.");
  });
});

describe("help mock", () => {
  it("verifies a guest who gives an order number with an email or phone", () => {
    expect(ask("Where is ik-2026-000123? I used a@b.co").toolCalls[0]).toMatchObject({ name: "verify_order", input: { order_number: "IK-2026-000123", email_or_phone: "a@b.co" } });
    expect(ask("IK-2026-000123 phone +91 9876543210").toolCalls[0]).toMatchObject({ name: "verify_order", input: { email_or_phone: "+91 9876543210" } });
  });
  it("routes order, return, account and policy questions to their tools", () => {
    expect(ask("status of IK-2026-000123").toolCalls[0]).toMatchObject({ name: "get_order_status" });
    expect(ask("can I return IK-2026-000123").toolCalls[0]).toMatchObject({ name: "check_return_eligibility" });
    expect(ask("show my orders").toolCalls[0]).toMatchObject({ name: "list_my_orders" });
    expect(ask("what is your shipping policy").toolCalls[0]).toMatchObject({ name: "get_policy", input: { topic: "shipping" } });
    expect(ask("how do I contact you").toolCalls[0]).toMatchObject({ name: "get_contact_options" });
  });
  it("opens a ticket (never cancels) when asked for a cancellation or a person", () => {
    expect(ask("please cancel IK-2026-000123, reply to me@x.in").toolCalls[0]).toMatchObject({
      name: "create_support_ticket",
      input: { category: "cancellation", order_number: "IK-2026-000123", contact_email: "me@x.in" },
    });
    expect(ask("I want to talk to a human").toolCalls[0]).toMatchObject({ name: "create_support_ticket", input: { category: "other" } });
  });
  it("reads tool results back without inventing anything", () => {
    expect(after("verify_order", { verified: true, order_number: "IK-2026-000123" }).toolCalls[0]).toMatchObject({ name: "get_order_status" });
    expect(after("get_order_status", { order_number: "IK-2026-000123", status: "Shipped" }).text).toBe("Order IK-2026-000123 is shipped.");
    expect(after("create_support_ticket", { ticket_number: "IK-T-000001" }).text).toContain("IK-T-000001");
    expect(after("get_order_status", "No order with that number", true).text).toBe("No order with that number");
  });
});

describe("masked reply address", () => {
  it("shows only the first letter and the domain", async () => {
    const { maskEmail } = await import("@/features/support/tools");
    expect(maskEmail("priya.k@example.com")).toBe("p***@example.com");
  });
});
