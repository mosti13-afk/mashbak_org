// Database CLI (docs/plans/M1.md decision 4, task B2.2):
//   migrate [--seed content,demo]   apply db/migrations/*.sql once each, then optionally seed
//   seed content|demo               insert missing content or demo rows (never overwrites)
//   reset                           drop and recreate the schemas (local database hosts only)
// Locally: npm run db:migrate | db:seed | db:reset (tsx). In the image: node dist/db.mjs <command> (Cloud Run job).
// Connects as the owner (dbConfig("service")). The functions are exported for the integration test set-up.
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { dbConfig } from "../src/server/db/config";
import { seedContent } from "../src/server/seed/content";
import { seedDemo } from "../src/server/seed/demo";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS = join(ROOT, "db", "migrations");
const LOCK_ID = 727275; // pg_advisory_lock key: one migration runner at a time (matchbak uses 727274)
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export type SeedKind = "content" | "demo";
type Log = (line: string) => void;

/** Applies every migration file not yet in schema_migrations, one transaction per file; stops at the first failure. */
export async function migrate(log: Log = () => undefined): Promise<{ applied: string[] }> {
  const client = new pg.Client(dbConfig("service"));
  await client.connect();
  const applied: string[] = [];
  try {
    await client.query("select pg_advisory_lock($1)", [LOCK_ID]);
    await client.query("create table if not exists public.schema_migrations (version text primary key, applied_at timestamptz not null default now())");
    const done = new Set((await client.query<{ version: string }>("select version from public.schema_migrations")).rows.map((r) => r.version));
    const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
      const version = file.replace(/\.sql$/, "");
      if (done.has(version)) continue;
      await client.query("begin");
      try {
        await client.query(readFileSync(join(MIGRATIONS, file), "utf8"));
        await client.query("insert into public.schema_migrations (version) values ($1)", [version]);
        await client.query("commit");
      } catch (e) {
        await client.query("rollback").catch(() => undefined);
        throw new Error(`failed ${file}: ${e instanceof Error ? e.message : String(e)}`);
      }
      applied.push(file);
      log(`applied ${file}`);
    }
    log(applied.length ? `${applied.length} migration(s) applied` : "database is up to date");
    return { applied };
  } finally {
    await client.query("select pg_advisory_unlock($1)", [LOCK_ID]).catch(() => undefined);
    await client.end();
  }
}

/** Runs one seed in a transaction and returns the rows inserted per table. */
export async function seed(kind: SeedKind): Promise<Record<string, number>> {
  const pool = new pg.Pool({ ...dbConfig("service"), max: 1 });
  const c = await pool.connect();
  try {
    await c.query("begin");
    const counts = kind === "content" ? await seedContent(c) : await seedDemo(c);
    await c.query("commit");
    return counts;
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    c.release();
    await pool.end();
  }
}

function databaseHost(cfg: pg.PoolConfig): string {
  if (cfg.connectionString) {
    try {
      return new URL(cfg.connectionString).hostname.replace(/^\[|\]$/g, "");
    } catch {
      return "";
    }
  }
  return cfg.host ?? "";
}

/** Drops every Mashbak object (schemas public and auth). Refuses unless the database host is local. */
export async function reset(): Promise<void> {
  const cfg = dbConfig("service");
  const host = databaseHost(cfg);
  if (!LOCAL_HOSTS.has(host)) throw new Error(`reset refused: database host "${host}" is not local`);
  const client = new pg.Client(cfg);
  await client.connect();
  try {
    await client.query("drop schema if exists public cascade; drop schema if exists auth cascade; create schema public;");
  } finally {
    await client.end();
  }
}

/** .env.local for local runs, only when no database is configured in the environment (never overrides). */
function loadLocalEnv(): void {
  if (process.env.DATABASE_URL_SERVICE || process.env.DB_HOST) return;
  const file = join(ROOT, ".env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

function seedKinds(list: string): SeedKind[] {
  const kinds = list.split(",").map((s) => s.trim()).filter(Boolean);
  for (const k of kinds) if (k !== "content" && k !== "demo") throw new Error(`unknown seed "${k}" (content or demo)`);
  return kinds as SeedKind[];
}

function printCounts(kind: SeedKind, counts: Record<string, number>): void {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(`seed ${kind}: ${Object.entries(counts).map(([t, n]) => `${t} ${n}`).join(", ")} (${total} rows inserted)`);
}

async function main(args: string[]): Promise<void> {
  loadLocalEnv();
  const [command, ...rest] = args;
  if (command === "migrate") {
    await migrate((line) => console.log(line));
    const i = rest.indexOf("--seed");
    if (i >= 0) for (const kind of seedKinds(rest[i + 1] ?? "")) printCounts(kind, await seed(kind));
  } else if (command === "seed") {
    for (const kind of seedKinds(rest[0] ?? "")) printCounts(kind, await seed(kind));
  } else if (command === "reset") {
    await reset();
    console.log("database reset (schemas public and auth dropped)");
  } else {
    console.error("usage: db migrate [--seed content,demo] | db seed content|demo | db reset");
    process.exitCode = 2;
  }
}

function isMain(): boolean {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) {
  main(process.argv.slice(2)).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  });
}
