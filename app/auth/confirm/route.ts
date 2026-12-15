import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { mergeGuestCartInto } from "@/features/cart/session";
import { getServerSupabase } from "@/lib/supabase/server";

const DESTINATIONS: Partial<Record<EmailOtpType, string>> = {
  email: "/account?verified=1",
  signup: "/account?verified=1",
  recovery: "/reset-password",
  email_change: "/account/profile?email-changed=1",
};

/** Verifies the token hash from Supabase auth emails and starts the session. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const destination = type ? DESTINATIONS[type] : undefined;
  const fail = (reason: string) =>
    NextResponse.redirect(new URL(`/login?error=${reason}`, request.nextUrl.origin));

  if (!tokenHash || !type || !destination || tokenHash.length > 512) return fail("link");

  const supabase = await getServerSupabase();
  if (!supabase) return fail("unavailable");

  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    console.error("[auth] verify failed", error.code, error.status);
    return fail(type === "recovery" ? "reset-link" : "link");
  }
  if (data.user) await mergeGuestCartInto(data.user.id);
  return NextResponse.redirect(new URL(destination, request.nextUrl.origin));
}
