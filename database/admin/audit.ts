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
