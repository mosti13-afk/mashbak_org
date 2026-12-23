"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { amCheckedIn } from "@/server/actions/event-tables";

/* An open ticket at the door (PLAN D127): once the member is checked in, the page shows the table number without a
   reload. It asks only on the day, from three hours before the start to the end, while the ticket is on the screen. */
const EVERY_MS = 10_000;
const EARLY_MS = 3 * 3_600_000;

export function TableWatch({ locale, eventId, startsAt, endsAt }: { locale: string; eventId: string; startsAt: string; endsAt: string }) {
  const router = useRouter();
  useEffect(() => {
    let asking = false;
    const ask = async () => {
      const now = Date.now();
      if (asking || document.hidden || now < Date.parse(startsAt) - EARLY_MS || now > Date.parse(endsAt)) return;
      asking = true;
      try {
        if (await amCheckedIn({ locale, eventId })) router.refresh();
      } catch { /* no connection: the next one is ten seconds away */ } finally {
        asking = false;
      }
    };
    const timer = setInterval(() => void ask(), EVERY_MS);
    const back = () => void ask();
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", back); };
  }, [router, locale, eventId, startsAt, endsAt]);
  return null;
}
