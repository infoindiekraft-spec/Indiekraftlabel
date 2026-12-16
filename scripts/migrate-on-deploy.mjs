// Vercel build step (package.json "vercel-build"): applies pending database migrations from
// supabase/migrations to the production Supabase database, then the site is built.
//
// - Production deploys only (VERCEL_ENV=production). Preview deploys never change the database.
// - Uses POSTGRES_URL_NON_POOLING, which the Vercel Supabase integration adds. The address is
//   passed to the Supabase CLI and never printed.
// - Only migrations not yet applied run (`supabase db push` keeps a record). Sample seed data is
//   never loaded here.
// - If a migration fails, the build stops, so code never goes live without its database changes.
import { spawnSync } from "node:child_process";

if (process.env.VERCEL_ENV !== "production") {
  console.log(`[migrate] skipped: not a production deploy (${process.env.VERCEL_ENV ?? "local"})`);
  process.exit(0);
}
const raw = process.env.POSTGRES_URL_NON_POOLING;
if (!raw) {
  console.log("[migrate] skipped: POSTGRES_URL_NON_POOLING is not set (no Supabase connected)");
  process.exit(0);
}

// Keep only connection settings Postgres understands (the integration adds its own markers).
const url = new URL(raw);
for (const key of [...url.searchParams.keys()]) {
  if (key !== "sslmode") url.searchParams.delete(key);
}
if (!url.searchParams.has("sslmode")) url.searchParams.set("sslmode", "require");

console.log("[migrate] applying pending migrations to the production database");
const run = spawnSync("npx", ["supabase", "db", "push", `--remote=${url.toString()}`, "--yes"], {
  stdio: ["ignore", "pipe", "pipe"],
  encoding: "utf8",
});
// The CLI's output names migrations, not credentials; hide the address anyway, just in case.
const hide = (text) => (text ?? "").split(url.toString()).join("[database]").split(raw).join("[database]");
process.stdout.write(hide(run.stdout));
process.stderr.write(hide(run.stderr));
if (run.status !== 0) {
  console.error(`[migrate] failed (exit ${run.status}); stopping the build`);
  process.exit(1);
}
console.log("[migrate] database is up to date");
