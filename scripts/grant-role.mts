/*
 * Gives (or takes away) the admin or staff role for an existing account.
 *
 *   npm run admin:grant -- owner@example.com admin
 *   npm run admin:grant -- packer@example.com staff
 *   npm run admin:grant -- packer@example.com staff --revoke
 *
 * The person must have signed up (and confirmed their email) first. Reads
 * NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment or .env.local;
 * keys are never printed. Run it from a trusted machine only.
 */
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const [email, role, flag] = process.argv.slice(2);
const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

if (!email || !/^[^@\s]+@[^@\s]+$/.test(email) || (role !== "admin" && role !== "staff") || (flag && flag !== "--revoke")) {
  fail("Usage: npm run admin:grant -- <email> <admin|staff> [--revoke]");
}
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) fail("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first (environment or .env.local).");

const db = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUserId(address: string): Promise<string | null> {
  const wanted = address.toLowerCase();
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) fail(`Could not list accounts: ${error.message}`);
    const hit = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

const userId = await findUserId(email);
if (!userId) fail(`No account for ${email}. Ask them to sign up and confirm their email first.`);

if (flag === "--revoke") {
  const { error } = await db.from("user_roles").delete().eq("user_id", userId!).eq("role", role);
  if (error) fail(`Could not remove the role: ${error.message}`);
  console.log(`${email} is no longer ${role}.`);
} else {
  const { error } = await db.from("user_roles").upsert({ user_id: userId!, role }, { onConflict: "user_id,role", ignoreDuplicates: true });
  if (error) fail(`Could not add the role: ${error.message}`);
  console.log(`${email} is now ${role}. They can open /admin now.`);
}
