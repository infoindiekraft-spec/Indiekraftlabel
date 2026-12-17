"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { LinkState } from "./link-actions";

/** One button that confirms or unsubscribes, then says what happened. */
export function LinkButton({
  token,
  label,
  action,
}: {
  token: string;
  label: string;
  action: (prev: LinkState, form: FormData) => Promise<LinkState>;
}) {
  const [state, run, pending] = useActionState<LinkState, FormData>(action, { status: "idle", message: "" });
  return (
    <div>
      {state.status !== "done" ? (
        <form action={run}>
          <input type="hidden" name="token" value={token} />
          <button
            type="submit"
            disabled={pending}
            className="min-h-12 bg-olive px-6 text-micro uppercase tracking-[0.12em] text-paper hover:bg-ink disabled:opacity-40"
          >
            {pending ? "One moment…" : label}
          </button>
        </form>
      ) : null}
      <p role="status" className={`mt-4 min-h-6 ${state.status === "error" ? "text-danger" : "text-ink"}`}>
        {state.message}
      </p>
      {state.status === "done" ? (
        <Link href="/" className="mt-6 inline-block underline underline-offset-4">
          Back to the shop
        </Link>
      ) : null}
    </div>
  );
}
