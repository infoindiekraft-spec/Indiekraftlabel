// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { RazorpayProvider } = await import("@/services/payments/razorpay");
const { MockPaymentProvider } = await import("@/services/payments/mock");
const { safeEqualHex } = await import("@/lib/hmac");

// Razorpay's documented rule: signature = HMAC-SHA256(order_id + "|" + payment_id, key_secret), hex.
const secret = "test_secret_for_unit_tests";
const expected = (orderId: string, paymentId: string) => createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");

describe("Razorpay Checkout signature", () => {
  const rzp = new RazorpayProvider("rzp_test_unit", secret);

  it("accepts the signature Razorpay would send", () => {
    const signature = expected("order_ABC", "pay_123");
    expect(rzp.verifyCheckoutSignature({ providerOrderId: "order_ABC", paymentId: "pay_123", signature })).toBe(true);
  });

  it("rejects a signature for another payment, order or secret", () => {
    const signature = expected("order_ABC", "pay_123");
    expect(rzp.verifyCheckoutSignature({ providerOrderId: "order_ABC", paymentId: "pay_999", signature })).toBe(false);
    expect(rzp.verifyCheckoutSignature({ providerOrderId: "order_XYZ", paymentId: "pay_123", signature })).toBe(false);
    const other = new RazorpayProvider("rzp_test_unit", "another_secret");
    expect(other.verifyCheckoutSignature({ providerOrderId: "order_ABC", paymentId: "pay_123", signature })).toBe(false);
  });

  it("rejects malformed signatures without throwing", () => {
    for (const signature of ["", "zz", expected("order_ABC", "pay_123").slice(0, 63), "not hex at all"]) {
      expect(rzp.verifyCheckoutSignature({ providerOrderId: "order_ABC", paymentId: "pay_123", signature })).toBe(false);
    }
  });
});

describe("mock provider", () => {
  it("issues signatures its own verification accepts, and nothing else", async () => {
    const mock = new MockPaymentProvider();
    const { providerOrderId } = await mock.createOrder();
    const { paymentId, signature } = mock.pay(providerOrderId);
    expect(mock.verifyCheckoutSignature({ providerOrderId, paymentId, signature })).toBe(true);
    expect(mock.verifyCheckoutSignature({ providerOrderId, paymentId: `${paymentId}x`, signature })).toBe(false);
  });
});

describe("safeEqualHex", () => {
  it("compares digests in constant time and refuses mismatched lengths", () => {
    expect(safeEqualHex("abcd", "ABCD")).toBe(true);
    expect(safeEqualHex("abcd", "abce")).toBe(false);
    expect(safeEqualHex("abcd", "abcdef")).toBe(false);
  });
});

describe("getPaymentProvider", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  const load = async () => (await import("@/services/payments")).getPaymentProvider();

  it("uses Razorpay when keys are set", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_abc123");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "s");
    expect((await load())?.name).toBe("razorpay");
  });
  it("uses the mock only when asked and never on Vercel production", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "");
    vi.stubEnv("PAYMENTS_MOCK", "true");
    expect((await load())?.name).toBe("mock");
    vi.resetModules();
    vi.stubEnv("VERCEL_ENV", "production");
    expect(await load()).toBeNull();
  });
  it("offers no payment without keys or the mock flag", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "");
    vi.stubEnv("PAYMENTS_MOCK", "");
    expect(await load()).toBeNull();
  });
});
