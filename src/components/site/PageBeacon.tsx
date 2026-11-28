"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { beacon } from "@/lib/beacon";

/** Cookieless page view (docs/plans/M2.md decision 5): one beacon per public page view, also on client navigation. */
export function PageBeacon() {
  const path = usePathname();
  useEffect(() => {
    beacon("page_view");
  }, [path]);
  return null;
}
