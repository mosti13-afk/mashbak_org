"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { AskReplySchema, AskSchema, AskStatusSchema, type AskFormState } from "@/lib/schemas/asks";
import { formInput, uuid } from "@/lib/schemas/shared";
import { requireMember } from "@/lib/session";
import { hit } from "@/server/auth/rate-limit";
import { withService } from "@/server/db";
import { onAskReply } from "@/server/notify/hooks";

// Asks and offers (spec 7.7, M6; workstream A1, docs/plans/M4.md decisions 1 and 2), ported from the reference
// app/actions.ts createAsk, closeAsk and replyAsk. Each action: zod parse, requireMember, a limit check where decision 1 says so,
// repo call as the viewer (RLS and migration 0004 decide), hit() once saved, hook after the commit, revalidate, redirect.

const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(String(f.get("locale") ?? ""));
const DAY = 24 * 60 * 60;

/** Read-only check of hit()'s fixed window (same key, same window start): true while fewer than `limit` hits are counted.
 *  Review A6: the actions check first and count (hit) only after the post or reply was saved, so a refused or failed
 *  attempt never spends the member's allowance. Two parallel submits can both pass; each is still counted. */
async function underLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const windowStart = new Date(Math.floor(Date.now() / (windowSec * 1000)) * windowSec * 1000);
  const r = await withService((c) => c.query<{ count: number }>("select count from rate_limits where key = $1 and window_start = $2", [key, windowStart]));
  return (r.rows[0]?.count ?? 0) < limit;
}

/** Hooks never throw by contract; this keeps a user flow alive even if one does (04-notifications). */
async function quietly(p: Promise<void>): Promise<void> {
  try {
    await p;
  } catch (e) {
    console.error("[asks] notification hook failed", e);
  }
}

/** New ask or offer (useActionState): /<l>/app/asks/<id>?posted=1, or the error with the member's text so the form keeps
 *  it (review A4). */
export async function createAsk(prev: AskFormState, f: FormData): Promise<AskFormState> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const raw = formInput(f);
  const values = {
    kind: "ask", // help requests only (PLAN D69): an "offer" sent by an old page becomes a request form again
    title: (raw.title ?? "").slice(0, 140),
    body: (raw.body ?? "").replace(/\r\n?/g, "\n").slice(0, 3000),
    tags: (raw.tags ?? "").slice(0, 600),
  } as const;
  const parsed = AskSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === "title") ? "title" : "invalid", values, n: prev.n + 1 };
  const key = `ask:${v.id}`;
  if (!(await underLimit(key, 5, DAY))) return { error: "rate", values, n: prev.n + 1 };
  const id = await repo.createAsk(v.id, { ...parsed.data, kind: "ask" });
  await hit(key, 5, DAY);
  revalidatePath("/", "layout");
  redirect(`/${locale}/app/asks/${id}?posted=1`);
}

/** The author closes or reopens a post; RLS limits the update to the author (0004 column grants). */
export async function setAskStatus(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const parsed = AskStatusSchema.safeParse(formInput(f));
  if (!parsed.success) redirect(`/${locale}/app/asks`);
  const page = `/${locale}/app/asks/${parsed.data.id}`;
  // Not the author, or a stale form for a post that is gone: back to the post (or its 404) instead of a 500 (review A7).
  const changed = await repo.setAskStatus(parsed.data.id, v.id, parsed.data.status).then(() => true, (e: unknown) => {
    if (e instanceof Error && e.message === "forbidden") return false;
    throw e;
  });
  if (changed) revalidatePath("/", "layout");
  redirect(page);
}

/** Private reply: ?replied=1, or ?error=duplicate|closed|own|rate|invalid; the author is told only on ok (decision 2). */
export async function replyAsk(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const raw = formInput(f);
  const id = uuid.safeParse(raw.ask_id);
  if (!id.success) redirect(`/${locale}/app/asks`);
  const page = `/${locale}/app/asks/${id.data}`;
  const parsed = AskReplySchema.safeParse(raw);
  if (!parsed.success) redirect(`${page}?error=invalid`);
  const key = `askreply:${v.id}`;
  if (!(await underLimit(key, 30, DAY))) redirect(`${page}?error=rate`);
  const { ask_id, message } = parsed.data;
  const result = await repo.replyAsk(ask_id, v.id, message);
  if (result === "ok") {
    await hit(key, 30, DAY); // only a saved reply counts (review A6)
    await quietly(onAskReply(ask_id, v.id, message));
  }
  revalidatePath("/", "layout");
  redirect(result === "ok" ? `${page}?replied=1` : `${page}?error=${result}`);
}
