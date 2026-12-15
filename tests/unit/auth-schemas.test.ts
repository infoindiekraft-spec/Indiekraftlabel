import { describe, expect, it } from "vitest";
import { fieldErrors, loginSchema, newPasswordSchema, signupSchema } from "@/features/auth/schemas";

describe("auth schemas", () => {
  it("normalises email", () => {
    const r = loginSchema.parse({ email: "  Alice@Example.COM ", password: "x" });
    expect(r.email).toBe("alice@example.com");
  });

  it("requires 8–72 character passwords on sign up", () => {
    expect(signupSchema.safeParse({ email: "a@b.in", password: "short" }).success).toBe(false);
    expect(signupSchema.safeParse({ email: "a@b.in", password: "x".repeat(73) }).success).toBe(false);
    expect(signupSchema.safeParse({ email: "a@b.in", password: "long enough" }).success).toBe(true);
  });

  it("reports a mismatch on the confirm field", () => {
    const r = newPasswordSchema.safeParse({ password: "password-1", confirm: "password-2" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error)).toEqual({ confirm: "Passwords do not match." });
  });

  it("rejects an invalid email with a readable message", () => {
    const r = loginSchema.safeParse({ email: "nope", password: "x" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).email).toBe("Enter a valid email address.");
  });
});
