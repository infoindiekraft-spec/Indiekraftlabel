/**
 * Browser-side hint that a Supabase session exists (its cookies are readable by design).
 * Only used to decide when to re-sync; every server action still verifies the session.
 */
export function signedInHint(): boolean {
  return typeof document !== "undefined" && /(?:^|;\s*)sb-[^=]+-auth-token(?:\.\d+)?=/.test(document.cookie);
}
