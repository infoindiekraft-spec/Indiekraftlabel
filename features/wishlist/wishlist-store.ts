"use client";

import { useSyncExternalStore } from "react";
import { createLocalStore } from "@/lib/local-store";
import { signedInHint } from "@/lib/session-hint";
import { setWishlisted, syncWishlist } from "./actions";

/**
 * Wishlist: guests keep product slugs in the browser; signed-in customers keep them in
 * their account (wishlist_items). On sign-in the browser list is merged into the account.
 */
type Local = { slugs: string[] };
const isLocal = (v: unknown): v is Local =>
  typeof v === "object" && v !== null && Array.isArray((v as Local).slugs) && (v as Local).slugs.every((s) => typeof s === "string");

const local = createLocalStore<Local>("ik-wishlist-v1", { slugs: [] }, isLocal);

type State = { mode: "local" | "account"; account: string[]; error: string | null };
let state: State = { mode: "local", account: [], error: null };
// Responses can arrive out of order; only the newest request may change the account list.
let issued = 0;
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const EMPTY: string[] = [];

function snapshot(): { slugs: string[]; mode: State["mode"]; error: string | null } {
  return state.mode === "account"
    ? { slugs: state.account, mode: "account", error: state.error }
    : { slugs: local.get().slugs, mode: "local", error: state.error };
}

let cached = { key: "", value: snapshot() };
function get() {
  const s = snapshot();
  const key = `${s.mode}|${s.error}|${s.slugs.join(",")}`;
  if (key !== cached.key) cached = { key, value: s };
  return cached.value;
}

function subscribe(l: () => void) {
  listeners.add(l);
  const off = local.subscribe(l);
  return () => {
    listeners.delete(l);
    off();
  };
}

const SERVER_SNAPSHOT = { slugs: EMPTY, mode: "local" as const, error: null };

export function useWishlist() {
  return useSyncExternalStore(subscribe, get, () => SERVER_SNAPSHOT);
}

/** Loads the account wishlist when signed in, merging any browser list into it first. */
export async function syncWishlistState(): Promise<void> {
  if (!signedInHint()) {
    set({ mode: "local", account: [], error: null });
    return;
  }
  const ticket = ++issued;
  try {
    const result = await syncWishlist(local.get().slugs);
    if (ticket !== issued) return;
    if (result) {
      local.set({ slugs: [] });
      set({ mode: "account", account: result.slugs, error: null });
    } else {
      set({ mode: "local", account: [] });
    }
  } catch {
    if (ticket === issued) set({ error: "Your wishlist could not be loaded." });
  }
}

export async function toggleWishlist(slug: string): Promise<void> {
  if (state.mode === "local") {
    local.set((s) => ({
      slugs: s.slugs.includes(slug) ? s.slugs.filter((x) => x !== slug) : [slug, ...s.slugs].slice(0, 100),
    }));
    return;
  }
  const saved = !state.account.includes(slug);
  const before = state.account;
  set({ account: saved ? [slug, ...before] : before.filter((x) => x !== slug), error: null });
  const ticket = ++issued;
  try {
    const result = await setWishlisted({ slug, saved });
    if (ticket !== issued) return;
    if (result) set({ account: result.slugs });
    else set({ mode: "local", account: [] }); // session ended elsewhere
  } catch {
    if (ticket === issued) set({ account: before, error: "Your wishlist could not be updated. Please try again." });
  }
}
