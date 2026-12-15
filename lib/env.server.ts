import "server-only";
import { z } from "zod";

/**
 * Server-only secrets. Importing this module from a Client Component fails the build.
 * Values are validated lazily so pages that do not need a secret still render
 * when it is missing (for example, before the owner adds production keys).
 */
const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
});

let cached: z.infer<typeof serverSchema> | undefined;

function serverEnv() {
  if (!cached) {
    const parsed = serverSchema.safeParse({
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || undefined,
    });
    if (!parsed.success) {
      throw new Error(
        `Invalid server environment variables: ${z.prettifyError(parsed.error)}`,
      );
    }
    cached = parsed.data;
  }
  return cached;
}

export class MissingEnvError extends Error {
  constructor(name: string) {
    super(`${name} is not set. Add it to .env.local (development) or the Vercel project settings.`);
    this.name = "MissingEnvError";
  }
}

export function requireServerEnv<K extends keyof z.infer<typeof serverSchema>>(
  name: K,
): NonNullable<z.infer<typeof serverSchema>[K]> {
  const value = serverEnv()[name];
  if (value === undefined) throw new MissingEnvError(name);
  return value as NonNullable<z.infer<typeof serverSchema>[K]>;
}
