"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { HINTS_COOKIE } from "@/lib/hints";

// The first-visit hint's "Got it" before the page is interactive (review 16 Nov 2026, PERF-11 follow-up): the hint is in
// the first HTML now, so a tap can come before React runs. The form posts here, the hint id joins the cookie FirstHint
// reads, and the page renders without it. Once React runs, the button does the same in the browser without a request.
const ID = /^[a-z][a-z0-9-]{0,30}$/;

export async function dismissHint(f: FormData): Promise<void> {
  const id = String(f.get("id") ?? "");
  if (!ID.test(id)) return;
  const jar = await cookies();
  const now = (jar.get(HINTS_COOKIE)?.value ?? "").split(",").filter((x) => ID.test(x));
  if (!now.includes(id)) now.push(id);
  jar.set(HINTS_COOKIE, now.slice(-20).join(","), { maxAge: 365 * 24 * 60 * 60, path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  revalidatePath("/", "layout");
}
