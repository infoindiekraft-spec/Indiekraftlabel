import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/safe-redirect";

describe("safeNextPath", () => {
  it("keeps same-site paths with query and hash", () => {
    expect(safeNextPath("/account/orders?page=2#top")).toBe("/account/orders?page=2#top");
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "account",
    "/foo\nbar",
    "",
    undefined,
    42,
    "/" + "a".repeat(600),
  ])("rejects %j", (value) => {
    expect(safeNextPath(value, "/fallback")).toBe("/fallback");
  });
});
