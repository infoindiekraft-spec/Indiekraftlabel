import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

/**
 * Records a sensitive admin action as the signed-in staff member (log_admin_action fills in
 * the actor). Actions are dotted lower-case names such as "product.publish".
 */
export async function logAdminAction(action: string, entity: string, entityId: string | null, diff?: Json) {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  const { error } = await db.rpc("log_admin_action", {
    p_action: action,
    p_entity: entity,
    ...(entityId ? { p_entity_id: entityId } : {}),
    ...(diff === undefined ? {} : { p_diff: diff }),
  });
  if (error) throw new Error(`audit: ${error.code ?? ""} ${error.message}`.trim());
}

export const AUDIT_PAGE_SIZE = 50;

/** Audit entries, newest first, with the actor's email (admins only; the function checks). */
export async function listAuditLog({ entity, q, page }: { entity: string | null; q: string; page: number }) {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  const { data, error } = await db.rpc("admin_audit_log", {
    ...(entity ? { p_entity: entity } : {}),
    ...(q.trim() ? { p_search: q.trim() } : {}),
    p_limit: AUDIT_PAGE_SIZE,
    p_offset: (page - 1) * AUDIT_PAGE_SIZE,
  });
  if (error) throw new Error(`audit log: ${error.code ?? ""} ${error.message}`.trim());
  return { entries: data, total: Number(data[0]?.total ?? 0) };
}
