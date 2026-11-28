import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { E2E_ENV } from "../../playwright.config";

const ROOT = join(__dirname, "..", "..");

/**
 * Once per run, after the web server has started: an empty mashbak_e2e, every migration, then the content and demo
 * seeds. Runs the database CLI (scripts/db.ts) with tsx and the E2E environment: the CLI is an ES module
 * (import.meta), and Playwright's CommonJS transform of .ts files cannot load it in-process.
 */
export default async function globalSetup(): Promise<void> {
  const env = { ...process.env, ...E2E_ENV };
  const db = (...args: string[]) => execFileSync(join(ROOT, "node_modules", ".bin", "tsx"), ["scripts/db.ts", ...args], { cwd: ROOT, env, stdio: "inherit" });
  db("reset");
  db("migrate", "--seed", "content,demo");
}
