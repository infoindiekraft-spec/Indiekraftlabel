import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { AiOwner } from "@/database/ai";
import { getCurrentUser } from "@/features/auth/session";
import { clientKey } from "@/lib/rate-limit";

/*
 * Who is talking to an assistant: the signed-in customer, or a guest identified by a random
 * token in an httpOnly cookie (only its SHA-256 hash is stored).
 */

const COOKIE = "ik_ai";
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const MAX_AGE = 60 * 60 * 24 * 30;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * The owner for conversation storage and the key for rate limits. Creates the guest cookie
 * when needed, so call it only from a Server Action or Route Handler.
 */
export async function getAiOwner(): Promise<{ owner: AiOwner; limitKey: string; userId: string | null }> {
  const user = await getCurrentUser();
  if (user) return { owner: { userId: user.id }, limitKey: `u:${user.id}`, userId: user.id };
  const jar = await cookies();
  let token = jar.get(COOKIE)?.value;
  if (!token || !TOKEN.test(token)) {
    token = randomBytes(32).toString("base64url");
    jar.set(COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: MAX_AGE,
    });
  }
  // Guests are limited by network address, so clearing the cookie does not reset the limit.
  return { owner: { sessionKey: hash(token) }, limitKey: `ip:${await clientKey()}`, userId: null };
}
