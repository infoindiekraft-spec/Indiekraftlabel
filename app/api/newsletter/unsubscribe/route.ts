import { unsubscribeNewsletter } from "@/database/email";
import { hashLinkToken, isLinkToken } from "@/features/email/tokens";
import { isSupabaseConfigured } from "@/lib/env.public";

/**
 * One-click unsubscribe (RFC 8058): mail apps POST here from the List-Unsubscribe header.
 * Only POST unsubscribes; people clicking the link in the email get /newsletter/unsubscribe.
 */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!isLinkToken(token) || !isSupabaseConfigured()) return Response.json({ error: "Invalid link" }, { status: 400 });
  try {
    const result = await unsubscribeNewsletter(hashLinkToken(token));
    if (result !== "unsubscribed") return Response.json({ error: "Invalid link" }, { status: 400 });
    return Response.json({ unsubscribed: true });
  } catch (e) {
    console.error("[newsletter] one-click unsubscribe failed", e instanceof Error ? e.message : e);
    return Response.json({ error: "Try again later" }, { status: 500 });
  }
}
