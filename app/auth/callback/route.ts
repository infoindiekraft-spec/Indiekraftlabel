import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/safe-redirect";
import { getServerSupabase } from "@/lib/supabase/server";

/** OAuth (Google) return: exchanges the PKCE code for a session. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"), "/account");

  if (!code) return NextResponse.redirect(new URL("/login?error=google", origin));
  const supabase = await getServerSupabase();
  if (!supabase) return NextResponse.redirect(new URL("/login?error=unavailable", origin));

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("[auth] code exchange failed", error.code, error.status);
    return NextResponse.redirect(new URL("/login?error=google", origin));
  }
  return NextResponse.redirect(new URL(next, origin));
}
