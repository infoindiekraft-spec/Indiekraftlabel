import { afterEach, describe, expect, it, vi } from "vitest";

async function load() {
  vi.resetModules();
  return import("@/lib/env.public");
}

describe("public env", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reports Supabase as not configured when keys are missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    const env = await load();
    expect(env.getSupabasePublicConfig()).toBeNull();
    expect(env.isSupabaseConfigured()).toBe(false);
  });

  it("returns the config when both values are set", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    const env = await load();
    expect(env.getSupabasePublicConfig()).toEqual({ url: "http://127.0.0.1:54321", anonKey: "anon" });
  });

  it("rejects a malformed Supabase URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "not a url");
    await expect(load()).rejects.toThrow(/Invalid public environment variables/);
  });
});
