// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { hashLinkToken, isLinkToken, newLinkToken } from "@/features/email/tokens";
import {
  escapeHtml,
  newsletterConfirmEmail,
  orderEmail,
  ticketReceivedEmail,
  ticketReplyEmail,
  type OrderEmailData,
} from "@/features/email/templates";
import { MOCK_SUBJECT_PREFIX, MockEmailProvider } from "@/services/email/mock";
import { RESEND_API, ResendProvider, resendFailure } from "@/services/email/resend";
import { EmailError, type OutgoingEmail } from "@/services/email/types";

const email: OutgoingEmail = {
  to: "buyer@example.com",
  subject: "Order IK-2026-000001 confirmed",
  html: "<p>Hi</p>",
  text: "Hi",
  replyTo: "help@example.com",
  idempotencyKey: "ik-email-abc-1",
};

function fetchReturning(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe("Resend provider", () => {
  it("posts the email with the key, sender, reply-to and idempotency key", async () => {
    const { impl, calls } = fetchReturning(200, { id: "re-123" });
    const sent = await new ResendProvider({ apiKey: "re_test_not_real", from: "Indiekraft <orders@example.in>" }, impl).send({
      ...email,
      headers: { "List-Unsubscribe": "<https://x.test/u>" },
    });
    expect(sent).toEqual({ id: "re-123" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${RESEND_API}/emails`);
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer re_test_not_real");
    expect(headers["Idempotency-Key"]).toBe("ik-email-abc-1");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      from: "Indiekraft <orders@example.in>",
      to: ["buyer@example.com"],
      subject: "Order IK-2026-000001 confirmed",
      html: "<p>Hi</p>",
      text: "Hi",
      reply_to: "help@example.com",
      headers: { "List-Unsubscribe": "<https://x.test/u>" },
    });
  });

  it("turns failures into reasons without echoing the provider's message", async () => {
    const { impl } = fetchReturning(422, { name: "validation_error", message: "Invalid `to` field: buyer@example.com" });
    const err = await new ResendProvider({ apiKey: "re_x", from: "a@b.in" }, impl).send(email).catch((e) => e);
    expect(err).toBeInstanceOf(EmailError);
    expect(err.reason).toBe("rejected");
    expect(err.message).not.toContain("buyer@example.com");

    const down = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect((await new ResendProvider({ apiKey: "re_x", from: "a@b.in" }, down).send(email).catch((e) => e)).reason).toBe("unavailable");
    const html500 = fetchReturning(502, "<html>bad gateway</html>");
    expect((await new ResendProvider({ apiKey: "re_x", from: "a@b.in" }, html500.impl).send(email).catch((e) => e)).reason).toBe("unavailable");
  });

  it("maps Resend's status codes", () => {
    expect(resendFailure(401, "missing_api_key")).toBe("auth");
    expect(resendFailure(403, "invalid_api_key")).toBe("auth");
    expect(resendFailure(403, "validation_error")).toBe("not_configured");
    expect(resendFailure(422, "invalid_from_address")).toBe("not_configured");
    expect(resendFailure(429, "rate_limit_exceeded")).toBe("rate_limited");
    expect(resendFailure(429, "daily_quota_exceeded")).toBe("rate_limited");
    expect(resendFailure(409, "concurrent_idempotent_requests")).toBe("rate_limited");
    expect(resendFailure(409, "invalid_idempotent_request")).toBe("rejected");
    expect(resendFailure(500, "internal_server_error")).toBe("unavailable");
  });
});

describe("TEST/MOCK provider", () => {
  afterEach(() => vi.restoreAllMocks());

  it("delivers to the local test inbox with a [TEST/MOCK] subject", async () => {
    const { impl, calls } = fetchReturning(200, { ID: "mp1" });
    const sent = await new MockEmailProvider("http://127.0.0.1:54324", impl).send(email);
    expect(sent.id).toBe("mock-mp1");
    expect(calls[0].url).toBe("http://127.0.0.1:54324/api/v1/send");
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.Subject).toBe(`${MOCK_SUBJECT_PREFIX}Order IK-2026-000001 confirmed`);
    expect(body.To).toEqual([{ Email: "buyer@example.com" }]);
    expect(body.ReplyTo).toEqual([{ Email: "help@example.com" }]);
    expect(body.Headers["X-Indiekraft-Test"]).toBe("mock");
  });

  it("only logs (no body) when the test inbox is not running", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const down = (async () => {
      throw new TypeError("connect ECONNREFUSED");
    }) as unknown as typeof fetch;
    const sent = await new MockEmailProvider("http://127.0.0.1:1", down).send(email);
    expect(sent.id).toMatch(/^mock-log-/);
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls[0][0])).not.toContain("<p>Hi</p>");
  });
});

const order: OrderEmailData = {
  orderNumber: "IK-2026-000042",
  items: [
    { name: "Linen <Shirt>", size: "M", colour: "Ecru", quantity: 2, lineTotal: 399800 },
    { name: "Chinos", size: "32", colour: null, quantity: 1, lineTotal: 249900 },
  ],
  subtotal: 649700,
  discount: 50000,
  shipping: 0,
  tax: 28557,
  total: 599700,
  taxInclusive: true,
  address: { name: "A. Kumar", line1: "12 MG Road", line2: null, city: "Pune", state: "Maharashtra", pincode: "411001" },
  orderUrl: "https://shop.example/account/orders/IK-2026-000042",
  orderLinkLabel: "View your order",
  shipment: null,
};

describe("templates", () => {
  it("escapes everything that came from the database", () => {
    expect(escapeHtml(`<script>"x" & 'y'</script>`)).toBe("&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;");
    const body = orderEmail("order_confirmed", order, null);
    expect(body.html).toContain("Linen &lt;Shirt&gt;");
    expect(body.html).not.toContain("<Shirt>");
    expect(body.text).toContain("Linen <Shirt> (Size M, Ecru) × 2: ₹3,998");
  });

  it("order confirmation lists items, totals and the delivery address", () => {
    const body = orderEmail("order_confirmed", order, "help@example.com");
    expect(body.subject).toBe("Order IK-2026-000042 confirmed");
    expect(body.text).toContain("Discount: −₹500");
    expect(body.text).toContain("Shipping: Free");
    expect(body.text).toContain("Total: ₹5,997");
    expect(body.text).toContain("Includes GST of ₹285.57");
    expect(body.text).toContain("Pune, Maharashtra");
    expect(body.text).toContain("View your order: https://shop.example/account/orders/IK-2026-000042");
    expect(body.text).toContain("write to help@example.com");
    expect(body.html).toContain('href="https://shop.example/account/orders/IK-2026-000042"');
  });

  it("shipping updates show the courier and link to it only for real shipments", () => {
    const shipped = orderEmail(
      "order_shipped",
      { ...order, shipment: { courier: "Delhivery", awb: "AWB123", trackingUrl: "https://track.example/AWB123", estimatedDelivery: "2026-12-20", isMock: false } },
      null,
    );
    expect(shipped.subject).toBe("Order IK-2026-000042 has shipped");
    expect(shipped.text).toContain("Tracking number (AWB): AWB123");
    expect(shipped.text).toContain("Estimated delivery: Sun, 20 Dec");
    expect(shipped.text).toContain("Track with the courier: https://track.example/AWB123");
    expect(shipped.text).not.toContain("Subtotal");

    const mock = orderEmail("order_out_for_delivery", { ...order, shipment: { courier: "Mock Courier", awb: "MOCK1", trackingUrl: "https://x.test", estimatedDelivery: null, isMock: true } }, null);
    expect(mock.text).toContain("Courier: Mock Courier (TEST/MOCK)");
    expect(mock.text).not.toContain("Track with the courier");
    expect(orderEmail("order_delivered", order, null).subject).toBe("Order IK-2026-000042 has been delivered");
  });

  it("never puts a non-http link in an href", () => {
    const body = orderEmail("order_shipped", { ...order, orderUrl: "javascript:alert(1)", shipment: { courier: null, awb: null, trackingUrl: "javascript:alert(2)", estimatedDelivery: null, isMock: false } }, null);
    expect(body.html).not.toContain("javascript:");
  });

  it("support emails: receipt, reply with the team's words, how to answer", () => {
    const receipt = ticketReceivedEmail({ ticketNumber: "IK-T-000007", subject: "Size help", ticketUrl: null, supportEmail: null });
    expect(receipt.subject).toBe("We've received your request (IK-T-000007)");
    expect(receipt.html).not.toContain("View your request");
    const reply = ticketReplyEmail({ ticketNumber: "IK-T-000007", subject: "Size help", reply: "Go <one> size up.\nThanks", ticketUrl: "https://shop.example/account/support/IK-T-000007", supportEmail: null });
    expect(reply.subject).toBe("Re: Size help (IK-T-000007)");
    expect(reply.html).toContain("Go &lt;one&gt; size up.<br>Thanks");
    expect(reply.text).toContain("You can answer on your request page.");
    const guest = ticketReplyEmail({ ticketNumber: "IK-T-000008", subject: "Late", reply: "On its way", ticketUrl: null, supportEmail: null });
    expect(guest.text).toContain("send us a new request from the contact page and mention IK-T-000008");
  });

  it("newsletter confirmation carries confirm and unsubscribe links and one-click headers", () => {
    const body = newsletterConfirmEmail({
      confirmUrl: "https://shop.example/newsletter/confirm?token=a",
      unsubscribeUrl: "https://shop.example/newsletter/unsubscribe?token=b",
      oneClickUrl: "https://shop.example/api/newsletter/unsubscribe?token=b",
    });
    expect(body.html).toContain('href="https://shop.example/newsletter/confirm?token=a"');
    expect(body.html).toContain('href="https://shop.example/newsletter/unsubscribe?token=b"');
    expect(body.headers).toEqual({
      "List-Unsubscribe": "<https://shop.example/api/newsletter/unsubscribe?token=b>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });
});

describe("link tokens", () => {
  it("are random, well-formed, and stored only as a hash", () => {
    const a = newLinkToken();
    const b = newLinkToken();
    expect(a.token).not.toBe(b.token);
    expect(isLinkToken(a.token)).toBe(true);
    expect(a.hash).toBe(hashLinkToken(a.token));
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(isLinkToken("short")).toBe(false);
    expect(isLinkToken(`${a.token}'`)).toBe(false);
  });
});
