import "server-only";

export type AppEnv = "local" | "test" | "staging" | "production";
const ENVS: readonly AppEnv[] = ["local", "test", "staging", "production"];
export const APP_ENV: AppEnv = ENVS.includes(process.env.APP_ENV as AppEnv) ? (process.env.APP_ENV as AppEnv) : "local";
export const isProduction = APP_ENV === "production";
export const SITE_URL = process.env.SITE_URL ?? "http://localhost:3000";
/** Demo sign-in buttons and the demo banner. Never in production. */
export const DEMO_LOGIN = process.env.DEMO_LOGIN === "1" && !isProduction;
/** Google Identity Services client id. Not a secret; empty = Google button hidden. */
export const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? "";
// Intro video ships in public/videos (docs/plans/M2.md decision 6); no PUBLIC_MEDIA_URL.
/** Admin alert recipients (Q17). deploy.sh passes ";" separated values. */
export const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "info@mashbak.org").split(/[,;]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
export const ADMIN_LOCALE = (["ar", "en", "he"] as const).find((l) => l === process.env.ADMIN_LOCALE) ?? "ar";
/** Private uploads bucket (decision 9). Empty = local driver under UPLOADS_DIR (development and tests). */
export const UPLOADS_BUCKET = process.env.UPLOADS_BUCKET ?? "";
export const UPLOADS_DIR = process.env.UPLOADS_DIR ?? ".uploads";

// M4 (docs/plans/M4.md section 2)
/** Real Graph sends per minute for bulk mail (digest, broadcast); transactional mail keeps the headroom (decision 12). */
export const EMAIL_BULK_PER_MINUTE = Math.max(1, Number(process.env.EMAIL_BULK_PER_MINUTE ?? 25) || 25);
/** MIME sends with List-Unsubscribe headers for bulk mail (decision 13). Off by default. */
export const EMAIL_LIST_UNSUBSCRIBE_HEADER = process.env.EMAIL_LIST_UNSUBSCRIBE_HEADER === "1";
/** Fixture directory for the careers fetcher; honoured only in test and local (decision 9). */
export const CAREERS_FIXTURES = APP_ENV === "test" || APP_ENV === "local" ? process.env.CAREERS_FIXTURES ?? "" : "";

// M5 (docs/plans/M5.md section 2)
/** Meta Graph API version for WhatsApp Cloud API calls (pinned in Phase A from Meta's changelog: v27.0, released 4 Nov 2026). */
/** WHATSAPP_VIA=dualhook (17 Nov 2026, PLAN D90): the number runs in Coexistence (WhatsApp Business app and Cloud API
 *  together), onboarded through Dualhook, a Meta Tech Partner. Calls then go to Dualhook's Graph-compatible runtime
 *  (same paths, host api.dualhook.com, Graph v25.0 only) with its dh_live key in WHATSAPP_TOKEN instead of a Meta token. */
export const WHATSAPP_VIA_DUALHOOK = process.env.WHATSAPP_VIA === "dualhook";
/** The one host WhatsApp calls go to (fixed, no SSRF surface). */
export const WHATSAPP_API_HOST = WHATSAPP_VIA_DUALHOOK ? "api.dualhook.com" : "graph.facebook.com";
export const WHATSAPP_API_VERSION = WHATSAPP_VIA_DUALHOOK ? "v25.0" : process.env.WHATSAPP_API_VERSION || "v27.0";
/** Real bulk WhatsApp sends per minute (decision 7). */
export const WHATSAPP_BULK_PER_MINUTE = Math.max(1, Number(process.env.WHATSAPP_BULK_PER_MINUTE ?? 60) || 60);
/** Vertex AI (decision 10). Empty project = AI off. */
export const GOOGLE_CLOUD_PROJECT = process.env.GOOGLE_CLOUD_PROJECT ?? "";
export const VERTEX_REGION = process.env.VERTEX_REGION || "global";
export const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
/** Which Claude endpoint serves Mashbakni: "vertex" (default, D12) or "anthropic" (direct API with ANTHROPIC_API_KEY,
 *  the fallback while Vertex quota for Claude is denied, M5 decision 10 note). Anything else means vertex. */
export const AI_PROVIDER: "vertex" | "anthropic" = process.env.AI_PROVIDER === "anthropic" ? "anthropic" : "vertex";
/** Secret (mashbak-<env>-anthropic-api-key); only read when AI_PROVIDER=anthropic. */
export const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY ?? "";
export const ANTHROPIC_FALLBACK_MODEL = process.env.ANTHROPIC_FALLBACK_MODEL ?? "";
/** Fake AI driver for tests and local runs only (decision 10). */
export const AI_FAKE = (APP_ENV === "test" || APP_ENV === "local") && process.env.AI_FAKE === "1";
// `||`, not `??`: an empty variable (.env.example, deploy.sh) means the default, never a price or cap of 0.
/** Monthly Mashbakni budget in USD (Q21). */
export const AI_MONTHLY_CAP_USD = Math.max(0, Number(process.env.AI_MONTHLY_CAP_USD || 50) || 0);
/** USD per million tokens (decision 11): Vertex AI global endpoint prices for Claude Sonnet 5.5 (Phase A, 9 Nov 2026).
 *  A regional endpoint (VERTEX_REGION other than "global") costs 10% more: set the AI_PRICE_* variables to match.
 *  Cache reads default to the provider's rate: $0.10 on the Anthropic API, $0.20 on Vertex. */
export const AI_PRICES = {
  in: Number(process.env.AI_PRICE_IN || 2), out: Number(process.env.AI_PRICE_OUT || 10),
  cacheRead: Number(process.env.AI_PRICE_CACHE_READ || (AI_PROVIDER === "anthropic" ? 0.1 : 0.2)), cacheWrite: Number(process.env.AI_PRICE_CACHE_WRITE || 2.5),
};
export const AI_DAILY_LIMIT = { chat: 30, pitch: 10, profile: 10 } as const;
