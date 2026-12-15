import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

/* Store settings and the team, for admins (RLS and the functions check the role again). */

export class SettingsError extends Error {
  constructor(readonly code: "forbidden" | "not_found" | "own_admin" | "last_admin") {
    super(code);
  }
}

async function client() {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  return db;
}

function fail(context: string, error: { message: string; code?: string }): never {
  if (error.code === "P0001" && /^(forbidden|not_found|own_admin|last_admin)$/.test(error.message)) throw new SettingsError(error.message as SettingsError["code"]);
  throw new Error(`admin settings ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

export type StoreSettingsRow = Database["public"]["Tables"]["store_settings"]["Row"];
export type StoreSettingsUpdate = Omit<Database["public"]["Tables"]["store_settings"]["Update"], "id" | "updated_at">;

export async function getStoreSettingsRow(): Promise<StoreSettingsRow> {
  const db = await client();
  const { data, error } = await db.from("store_settings").select("*").single();
  if (error) fail("read", error);
  return data;
}

/** Returns false when nothing was updated (RLS: not an admin). */
export async function updateStoreSettings(values: StoreSettingsUpdate): Promise<boolean> {
  const db = await client();
  const { data, error } = await db.from("store_settings").update(values).eq("id", true).select("id");
  if (error) fail("update", error);
  return data.length > 0;
}

export async function listTeam() {
  const db = await client();
  const { data, error } = await db.rpc("admin_team");
  if (error) fail("team", error);
  return data;
}

export async function setRole(email: string, role: "staff" | "admin", grant: boolean) {
  const db = await client();
  const { error } = await db.rpc("admin_set_role", { p_email: email, p_role: role, p_grant: grant });
  if (error) fail("role", error);
}
