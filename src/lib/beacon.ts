// Client page-view and funnel beacon (docs/plans/M2.md decision 5). Client-safe, no imports; POST /api/a records it.
// Review R13: document.referrer stays the same across client navigations, so it is sent only with the first beacon of
// the page lifetime (later views would count the same referral again); each funnel step is sent once per page
// lifetime and path (re-renders, remounts and going back a step do not count it twice).
export type BeaconEvent = "page_view" | "application_started" | "application_step2" | "application_step3";

const state = { referrerSent: false, steps: new Set<string>() };

/** The body for this beacon, or null when it must not be sent. Exported for tests. */
export function beaconBody(e: BeaconEvent, path: string, referrer: string): string | null {
  if (e !== "page_view") {
    const key = `${e}:${path}`;
    if (state.steps.has(key)) return null;
    state.steps.add(key);
  }
  const r = state.referrerSent ? "" : referrer;
  state.referrerSent = true;
  return JSON.stringify(r ? { e, p: path, r } : { e, p: path });
}

/** Test helper: a fresh page lifetime. */
export function resetBeacon(): void {
  state.referrerSent = false;
  state.steps.clear();
}

export function beacon(e: BeaconEvent = "page_view"): void {
  try {
    const body = beaconBody(e, location.pathname, document.referrer || "");
    if (!body) return;
    if (!navigator.sendBeacon?.("/api/a", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/a", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } });
    }
  } catch {}
}
