"use client";

import { useParams } from "next/navigation";
import { isLocale, defaultLocale } from "@/i18n/config";
import { shellDict } from "@/i18n/shell";

// D116 (UI-01), shared by the loading.tsx of each member tab: a tab press used to show nothing until the next page arrived (160 to 500 ms locally, longer on a
// phone network). This outline of a page shows at once inside the shell (top bar, side bar and bottom bar stay) and is
// replaced by the page when it is ready. Grey shapes only, no text that could be read as content.
export default function PageLoading() {
  const p = useParams<{ locale?: string }>();
  const locale = p?.locale && isLocale(p.locale) ? p.locale : defaultLocale;
  return (
    <div role="status" aria-busy="true" data-testid="page-loading" className="space-y-4">
      <span className="sr-only">{shellDict[locale].loading}</span>
      <div className="skel h-9 w-40 rounded-xl" />
      <div className="skel h-12 w-full rounded-xl" />
      <div className="flex gap-2"><div className="skel h-9 w-20 rounded-full" /><div className="skel h-9 w-24 rounded-full" /><div className="skel h-9 w-20 rounded-full" /></div>
      <div className="list" aria-hidden>
        {[0, 1, 2, 3].map((k) => (
          <div key={k} className="row">
            <div className="skel h-12 w-12 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2"><div className="skel h-4 w-2/5 rounded-full" /><div className="skel h-3 w-3/5 rounded-full" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}
// Only the tab pages have a loading.tsx (Home, Members, Events, Jobs, Activity), each in a route group of its own, so
// the detail pages that can answer "not found" (a member, a job, an event, a group) still answer with a real 404: a
// loading boundary above them would start the response with 200 (review of D116).
