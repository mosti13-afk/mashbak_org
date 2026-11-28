// Search engines index only production on its own domain (SITE_URL). Never staging or local, and never a *.run.app
// address: before the mashbak.org cutover SITE_URL is the run.app URL, and after it run.app is only an alias.
// Reads the environment per call, because APP_ENV and SITE_URL are runtime variables.
export function indexable(host: string | null | undefined): boolean {
  if (process.env.APP_ENV !== "production" || !host) return false;
  let site: string;
  try {
    site = new URL(process.env.SITE_URL ?? "").host.toLowerCase();
  } catch {
    return false;
  }
  return host.toLowerCase() === site && !site.endsWith(".run.app");
}
