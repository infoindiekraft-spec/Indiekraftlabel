import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { ORDER_STATUS_LABEL, ORDER_TRANSITIONS, type OrderStatus } from "@/lib/order-status";
import type { Database } from "@/types/database";

/*
 * The app's list of allowed order moves must match the database's, which is the one enforced.
 * Runs only against the local stack.
 */
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const local = !!url && !!key && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const db = local ? createClient<Database>(url!, key!, { auth: { persistSession: false } }) : null;

const ALL = Object.keys(ORDER_STATUS_LABEL) as OrderStatus[];

describe.skipIf(!local)("order transitions match the database", () => {
  it("agrees on every pair of statuses", async () => {
    const pairs = ALL.flatMap((from) => ALL.filter((to) => to !== from).map((to) => [from, to] as const));
    const answers = await Promise.all(
      pairs.map(async ([from, to]) => {
        const { data, error } = await db!.rpc("order_transition_allowed", { from_status: from, to_status: to });
        if (error) throw error;
        return { move: `${from} -> ${to}`, db: data, app: ORDER_TRANSITIONS[from].includes(to) };
      }),
    );
    expect(answers.filter((a) => a.db !== a.app)).toEqual([]);
  });
});
