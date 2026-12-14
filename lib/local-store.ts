"use client";

import { useSyncExternalStore } from "react";

/**
 * Tiny localStorage-backed store with cross-tab sync.
 * Server renders always see `initial`, so markup matches before hydration.
 */
export function createLocalStore<T>(key: string, initial: T, validate: (v: unknown) => v is T) {
  let state: T = initial;
  let loaded = false;
  const listeners = new Set<() => void>();

  function load() {
    if (loaded || typeof window === "undefined") return;
    loaded = true;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (validate(parsed)) state = parsed;
      }
    } catch {
      // Corrupt or blocked storage: start fresh.
    }
    window.addEventListener("storage", (e) => {
      if (e.key !== key) return;
      try {
        const parsed: unknown = e.newValue ? JSON.parse(e.newValue) : initial;
        state = validate(parsed) ? parsed : initial;
      } catch {
        state = initial;
      }
      listeners.forEach((l) => l());
    });
  }

  function get(): T {
    load();
    return state;
  }

  function set(update: T | ((prev: T) => T)) {
    load();
    state = typeof update === "function" ? (update as (prev: T) => T)(state) : update;
    try {
      window.localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Storage full or blocked: keep in memory for this tab.
    }
    listeners.forEach((l) => l());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function useValue(): T {
    return useSyncExternalStore(subscribe, get, () => initial);
  }

  return { get, set, subscribe, useValue };
}
