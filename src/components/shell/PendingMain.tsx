"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import PageLoading from "./PageLoading";

/* D116 (UI-01): a press on a link to another page of the member area shows the outline of a page at once, until the
   next page is there (before: nothing for 160 to 500 ms, longer on a phone network). Done in the client, not with a
   loading.tsx: a loading boundary turned a real "not found" into a 200, and remounted the page (and its search field)
   on every keystroke of a live search (review of D116). A change of the search words or filters stays on the same
   page and shows no outline. The page under it is only hidden, never unmounted, and a stuck press clears after 8 s. */
export function PendingMain({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [pending, setPending] = useState<string | null>(null);
  // the next page is here: the outline goes (set during render, the pattern React recommends over an effect)
  const [seen, setSeen] = useState(path);
  if (seen !== path) { setSeen(path); setPending(null); }
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!a || a.target || a.hasAttribute("download")) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || u.pathname === location.pathname || !/^\/(ar|en|he)\/app(\/|$)/.test(u.pathname)) return;
      setPending(u.pathname);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setPending(null), 8000);
    return () => clearTimeout(t);
  }, [pending]);
  return (
    <>
      {pending && <PageLoading />}
      <div hidden={!!pending || undefined} className="contents">{children}</div>
    </>
  );
}
