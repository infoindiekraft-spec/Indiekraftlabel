import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getCurrentUser, type CurrentUser } from "@/features/auth/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { roleAllows, type AppRole } from "./roles";

/*
 * Server-side admin authorisation. Every admin page and server action calls requireStaff or
 * requireAdmin itself; the layout's check and hidden links are never relied on. RLS checks
 * the same roles again on every row the admin reads or writes.
 */

export type StaffUser = CurrentUser & { roles: AppRole[] };

/** The signed-in user's roles, read as that user (RLS: own rows only). */
export const getStaffUser = cache(async (): Promise<StaffUser | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const db = await getServerSupabase();
  if (!db) return null;
  const { data, error } = await db.from("user_roles").select("role").eq("user_id", user.id);
  if (error) throw new Error(`roles: ${error.code ?? ""} ${error.message}`.trim());
  const roles = data.map((r) => r.role);
  return roles.length ? { ...user, roles } : null;
});

/**
 * For pages: signed-out visitors go to sign in; signed-in users without the role get a
 * plain 404, so the admin area does not announce itself.
 */
export async function requireRole(role: AppRole, next: string): Promise<StaffUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const staff = await getStaffUser();
  if (!staff || !roleAllows(staff.roles, role)) notFound();
  return staff;
}

export const requireStaff = (next: string) => requireRole("staff", next);
export const requireAdmin = (next: string) => requireRole("admin", next);

export class AdminForbiddenError extends Error {
  constructor() {
    super("forbidden");
  }
}

/** For server actions and route handlers: throws instead of redirecting. */
export async function assertRole(role: AppRole): Promise<StaffUser> {
  const staff = await getStaffUser();
  if (!staff || !roleAllows(staff.roles, role)) throw new AdminForbiddenError();
  return staff;
}
