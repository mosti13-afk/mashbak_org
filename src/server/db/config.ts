import type { PoolConfig } from "pg";

// Shared by the app pools and the database CLI (scripts/db.ts), so no "server-only" here.

export type DbRole = "app" | "service";

/** app = runtime login (RLS applies), service = owner login (bypasses RLS). */
export function dbConfig(role: DbRole, env: NodeJS.ProcessEnv = process.env): PoolConfig {
  const url = role === "app" ? env.DATABASE_URL : env.DATABASE_URL_SERVICE;
  const max = role === "app" ? Number(env.DB_POOL_MAX ?? 4) : Number(env.DB_SERVICE_POOL_MAX ?? 2);
  if (url) return { connectionString: url, max };
  if (env.DB_HOST) {
    return {
      host: env.DB_HOST,
      port: Number(env.DB_PORT ?? 5432),
      database: env.DB_NAME,
      user: role === "app" ? env.DB_USER : env.DB_OWNER_USER,
      password: role === "app" ? env.DB_PASSWORD : env.DB_OWNER_PASSWORD,
      max,
    };
  }
  throw new Error(
    `Database not configured for the ${role} pool: set ${role === "app" ? "DATABASE_URL" : "DATABASE_URL_SERVICE"} or DB_HOST with credentials`,
  );
}
