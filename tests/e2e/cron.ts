import { E2E_ENV } from "../../playwright.config";

// Cron helper for e2e (docs/plans/M4.md section 2, frozen): calls /api/cron/* on the e2e server with the bearer secret.

/** GET `${baseURL}${path}` with `Authorization: Bearer ${E2E_ENV.CRON_SECRET}`; body is parsed JSON, or the raw text when not JSON. */
export async function callCron(path: string, query?: Record<string, string>): Promise<{ status: number; body: any }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const url = new URL(path, E2E_ENV.SITE_URL);
  for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${E2E_ENV.CRON_SECRET}` }, cache: "no-store" });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // not JSON (for example a 501 stub or an HTML error page)
  }
  return { status: res.status, body };
}
