import { buttonClass } from "@/components/ui/button";
import { publicEnv } from "@/lib/env.public";
import { signInWithGoogle } from "../actions";

/** Rendered only when the Google provider has been configured in Supabase. */
export function GoogleSignIn({ next }: { next: string }) {
  if (!publicEnv.googleAuthEnabled) return null;
  return (
    <>
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <button type="submit" className={buttonClass("secondary", "w-full")}>
          Continue with Google
        </button>
      </form>
      <p className="flex items-center gap-4 text-micro uppercase tracking-[0.12em] text-ink-2 before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        or
      </p>
    </>
  );
}
