"use client";

import clsx from "clsx";
import { ArrowUp, Check, RotateCcw, Square } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { MashbakniButton, MashbakniMark, type MashbakniState } from "./MashbakniButton";
import { findDrafts } from "@/lib/drafts";
import { decodePrefs } from "@/lib/job-prefs";
import { undoPrefs } from "@/server/actions/profile";
import { DraftActions, type DraftCopy } from "./DraftActions";
import { dirOf, MashbakniMarkdown } from "./MashbakniMarkdown";

// The Mashbakni chat (docs/plans/M5.md task A1.3, decisions 13 and 15; flow 10, CL-3, CL-13), ported from
// H/06-source-code/src/components/app/Mashbakni.tsx. Changes: copy from assistant.json; history in sessionStorage per
// member (gone when the tab closes, cleared by "New chat", never stored on our server, Q22 B); a fresh requestId per send
// (lesson a); at most the last 12 messages of 2,000 characters are sent; X-Mashbakni-Limit disables the input with its
// message; the character shows listening while typing, thinking while waiting, answered from the first token and for
// 2 s after; 16 px textarea (no iOS zoom); markdown through MashbakniMarkdown; the AI disclaimer under the input.
// PLAN D95: when the server saved a work preference the member stated (header X-Mashbakni-Saved), a note under the
// answer says what was saved and what it replaced, with "Undo" (on the newest answer) and a link to change it; a
// suggested About me gets "Save to my profile" (DraftActions). A question the app filled in (`ask`) is sent marked
// as prefilled, so nothing a job's title or a member's name says can be saved as a preference.

/** `saved`: the work preferences the server saved from the member's message this answers and, after "|", what those
 *  kinds held before (lib/job-prefs encodePrefs). `undone`: the member took that save back. */
type Msg = { role: "user" | "assistant"; content: string; notice?: boolean; saved?: string; undone?: boolean };
export interface PrefLabels { regions: Record<string, string>; modes: Record<string, string>; types: Record<string, string> }
type Limit = "off" | "daily" | "cap";

export interface MashbakniCopy {
  title: string; sub: string; placeholder: string; send: string; stop: string; reset: string; disclaimer: string; hello: string;
  suggestions: string[]; connection: string; error: string; states: Record<MashbakniState, string>;
  drafts: DraftCopy & { saved: string; savedEdit: string; savedWas: string; undo: string; undone: string; undoFailed: string; manageYes: string; manageNo: string }; prefs: PrefLabels;
}

/** "North, Hybrid, Full-time": a set of preferences in the words the profile uses ("" when it holds none). */
function prefWords(code: string | undefined, copy: MashbakniCopy, sep: string): string {
  const p = decodePrefs(code);
  if (!p) return "";
  return [
    ...(p.job_regions ?? []).map((k) => copy.prefs.regions[k]), ...(p.job_modes ?? []).map((k) => copy.prefs.modes[k]), ...(p.job_types ?? []).map((k) => copy.prefs.types[k]),
    p.job_manage === "yes" ? copy.drafts.manageYes : p.job_manage === "no" ? copy.drafts.manageNo : "",
  ].filter(Boolean).join(sep);
}

const MAX_SEND = 12;
const MAX_LEN = 2000;
const MAX_KEEP = 30;
const LIMITS = new Set<string>(["off", "daily", "cap"]);

function load(key: string): Msg[] {
  try {
    const raw = sessionStorage.getItem(key);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v)
      ? v.filter((m): m is Msg => !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string").slice(-MAX_KEEP)
      : [];
  } catch {
    return [];
  }
}

/** The conversation the server accepts (ChatRequestSchema): notices left out, from the first member message, last 12. */
function outgoing(msgs: Msg[]): { role: "user" | "assistant"; content: string }[] {
  const list = msgs
    .filter((m) => !m.notice && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.replace(/\r\n?/g, "\n").trim().slice(0, MAX_LEN) }))
    .slice(-MAX_SEND);
  while (list.length && list[0].role !== "user") list.shift();
  return list;
}

/** `ask`: a question chosen on the home page (UX review 13 Nov 2026, item 9); it waits in the box for the member to send. */
export function Mashbakni({ locale, copy, firstName, memberId, ask }: { locale: string; copy: MashbakniCopy; firstName: string; memberId: string; ask?: string }) {
  const storeKey = `mashbakni:${memberId}`;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState(() => (ask ?? "").slice(0, MAX_LEN));
  const [busy, setBusy] = useState(false);
  const [first, setFirst] = useState(false); // first token of the current answer arrived
  const [answered, setAnswered] = useState(false);
  const [failed, setFailed] = useState(false); // an error just happened: the button shows "oops" for 2.5 s
  const [limit, setLimit] = useState<{ reason: Limit; text: string } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [done, setDone] = useState(false); // an answer just finished: it is read out once (A11Y-13)
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const answeredTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The box still holds the question the app filled in (possibly edited): the next send is marked as prefilled
  const prefilled = useRef(!!ask?.trim());
  const [undoing, startUndo] = useTransition();
  const [undoFailed, setUndoFailed] = useState(false);
  const sep = locale === "ar" ? "، " : ", ";

  /** "Undo" on the newest answer's note: the profile gets back what it held before that message. */
  const undo = (i: number, code: string) => startUndo(async () => {
    const r = await undoPrefs(code, locale).catch(() => ({ ok: false }));
    if (r.ok) setMsgs((list) => list.map((m, k) => (k === i ? { ...m, undone: true } : m)));
    setUndoFailed(!r.ok);
  });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage exists only in the browser (decision 15)
    setMsgs(load(storeKey));
    setLoaded(true);
  }, [storeKey]);
  useEffect(() => {
    if (!loaded) return;
    try {
      if (!busy) {
        if (msgs.length) sessionStorage.setItem(storeKey, JSON.stringify(msgs.slice(-MAX_KEEP)));
        else sessionStorage.removeItem(storeKey);
      }
    } catch { /* storage unavailable */ }
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy, loaded, storeKey]);
  useEffect(() => () => { abortRef.current?.abort(); if (answeredTimer.current) clearTimeout(answeredTimer.current); }, []);

  const state: MashbakniState = failed ? "oops" : busy ? (first ? "answered" : "thinking") : answered ? "answered" : input.trim() ? "listening" : "idle";

  async function send(text: string) {
    const q = text.replace(/\r\n?/g, "\n").trim().slice(0, MAX_LEN);
    if (!q || busy || limit) return;
    const wasPrefilled = prefilled.current;
    prefilled.current = false;
    setUndoFailed(false);
    const next: Msg[] = [...msgs, { role: "user", content: q }];
    const oops = () => {
      setFailed(true);
      if (answeredTimer.current) clearTimeout(answeredTimer.current);
      answeredTimer.current = setTimeout(() => setFailed(false), 2500);
    };
    let saved: string | undefined;
    const show = (content: string, notice = false, error = false) => { setMsgs([...next, { role: "assistant", content, notice, ...(saved ? { saved } : {}) }]); if (error) oops(); };
    show("");
    setInput("");
    setBusy(true);
    setFirst(false);
    setAnswered(false);
    setFailed(false);
    setDone(false);
    const ac = new AbortController();
    abortRef.current = ac;
    let acc = "";
    try {
      const res = await fetch("/api/mashbakni", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: ac.signal,
        body: JSON.stringify({ requestId: crypto.randomUUID(), locale, messages: outgoing(next), ...(wasPrefilled ? { prefilled: true } : {}) }),
      });
      if (!res.ok || !res.body) { show(copy.error, true, true); return; }
      saved = res.headers.get("X-Mashbakni-Saved") ?? undefined;
      const lim = res.headers.get("X-Mashbakni-Limit");
      if (lim) {
        const msg = (await res.text()).trim() || copy.error;
        show(msg, true);
        if (LIMITS.has(lim)) setLimit({ reason: lim as Limit, text: msg });
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        if (acc) { setFirst(true); show(acc); }
      }
      acc += dec.decode();
      if (!acc.trim()) { show(copy.error, true, true); return; }
      setAnswered(true);
      if (answeredTimer.current) clearTimeout(answeredTimer.current);
      answeredTimer.current = setTimeout(() => setAnswered(false), 2000);
    } catch (e) {
      if ((e as Error).name === "AbortError") { if (!acc.trim()) setMsgs(next); }
      else show(acc.trim() ? acc : copy.connection, !acc.trim(), !acc.trim());
    } finally {
      setBusy(false);
      setDone(true);
      setFirst(false);
      abortRef.current = null;
      taRef.current?.focus();
    }
  }

  function reset() {
    abortRef.current?.abort();
    setMsgs([]);
    setAnswered(false);
    try { sessionStorage.removeItem(storeKey); } catch { /* storage unavailable */ }
  }

  return (
    <div data-testid="mashbakni-chat" className="-mb-8 flex h-[calc(100dvh-56px-20px-64px-env(safe-area-inset-bottom)-68px)] min-h-[420px] flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_10px_30px_rgba(0,0,0,0.04)] lg:mb-0 lg:h-[calc(100dvh-104px)]">
      <header className="flex items-center gap-3 border-b border-line bg-gradient-to-l from-mint-soft to-white px-4 py-3 sm:px-5">
        <MashbakniButton size={44} state={state} label={copy.states[state]} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[16px] font-bold text-ink">{copy.title}</h1>
          {/* Once per device (UI-25, AI-26): here from sm, under the greeting on a phone, where the header cut it */}
          <p className="hidden truncate text-[14px] text-ink-2 sm:block">{copy.sub}</p>
        </div>
        {msgs.length > 0 && (
          <button type="button" onClick={reset} className="flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-[14px] text-ink-2 hover:bg-haze/50">
            <RotateCcw className="h-4 w-4" aria-hidden /><span className="sr-only sm:not-sr-only">{copy.reset}</span>
          </button>
        )}
      </header>

      {/* What a screen reader hears (A11Y-13): "writing" while the answer streams, then the whole answer once. The
          conversation itself is not a live region, so the answer is not read chunk by chunk. */}
      <p className="sr-only" role="status" data-testid="mashbakni-status">
        {busy ? copy.states.thinking : done && msgs.at(-1)?.role === "assistant" ? msgs.at(-1)?.content : ""}
      </p>
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6" data-testid="mashbakni-replies">
        {msgs.length === 0 ? (
          <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center text-center">
            {/* The large character of the handoff's empty state, from `sm` up (the wrapper hides it: .mbk sets its own display). */}
            <div data-testid="mashbakni-hero" className="mb-4 hidden sm:block">
              <MashbakniButton size={84} state={state} label={copy.states[state]} />
            </div>
            <p className="mt-2 text-[20px] font-bold text-ink" dir="auto">{copy.hello.replace("{name}", firstName)}</p>
            <p className="mt-1 text-[16px] text-ink-2 sm:hidden">{copy.sub}</p>
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
              {copy.suggestions.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} disabled={busy || !!limit} data-testid="mashbakni-starter"
                  className="min-h-11 rounded-[20px] border border-line bg-white px-4 py-3 text-start text-[14px] leading-6 text-ink-2 transition hover:border-mint hover:bg-mint-soft hover:text-ink disabled:opacity-60 sm:last:odd:col-span-2">{s}</button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-4">
            {msgs.map((m, i) => (
              <div key={i} className={clsx("flex", m.role === "user" ? "justify-end" : "justify-start")} data-role={m.role}>
                {m.role === "user" ? (
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-[20px] rounded-ee-md bg-navy px-4 py-2.5 text-[16px] leading-7 text-white" dir="auto">{m.content}</div>
                ) : (
                  <div className="flex min-w-0 max-w-[92%] gap-2.5">
                    <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-mint-soft text-navy"><MashbakniMark className="h-5 w-5" /></span>
                    <div className="min-w-0">
                    <div className={clsx("min-w-0 break-words rounded-[20px] rounded-ss-md px-4 py-2.5 text-[16px] leading-7 ring-1", m.notice ? "bg-sand text-sand-ink ring-transparent" : "bg-sky text-ink ring-line")} dir={m.notice ? "auto" : dirOf(m.content)}>
                      {m.content ? (m.notice ? m.content : <MashbakniMarkdown text={m.content} />) : (
                        <span className="inline-flex gap-1 py-2" role="img" aria-label={copy.states.thinking}>
                          {[0, 1, 2].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-mint" style={{ animationDelay: `${d * 120}ms` }} />)}
                        </span>
                      )}
                    </div>
                    {/* a finished answer with a drafted message: send it to the member it is for, or copy it */}
                    {!m.notice && !(busy && i === msgs.length - 1) && <DraftActions drafts={findDrafts(m.content)} locale={locale} copy={copy.drafts} />}
                    {/* a work preference the member stated was saved to their profile: say what, and where to change it */}
                    {m.saved && prefWords(m.saved.split("|")[0], copy, sep) && (m.undone ? (
                      <p role="status" data-testid="mashbakni-undone" className="mt-2 rounded-xl bg-haze/50 px-3 py-2 text-[14px] leading-6 text-ink-2">{copy.drafts.undone}</p>
                    ) : (
                      <div role="status" data-testid="mashbakni-saved" className="mt-2 rounded-xl bg-mint-soft px-3 py-2 text-[14px] leading-6 text-navy-ink">
                        <p className="flex items-start gap-2">
                          <Check className="mt-1 h-4 w-4 shrink-0" aria-hidden />
                          <span className="min-w-0" data-testid="mashbakni-saved-text">
                            {/* "(instead of …)": what the profile held before, when the save replaced something */}
                            {copy.drafts.saved.replace("{what}", () => prefWords(m.saved!.split("|")[0], copy, sep))
                              .replace("{was}", () => (prefWords(m.saved!.split("|")[1], copy, sep) ? ` (${copy.drafts.savedWas.replace("{was}", () => prefWords(m.saved!.split("|")[1], copy, sep))})` : ""))}
                          </span>
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 ps-6">
                          {/* only the newest save can be taken back: an older one may have been changed since */}
                          {i === msgs.length - 1 && !busy && m.saved.includes("|") && (
                            <button type="button" onClick={() => undo(i, m.saved!)} disabled={undoing} data-testid="mashbakni-undo"
                              className="min-h-11 font-bold text-navy underline underline-offset-2 disabled:opacity-60">{copy.drafts.undo}</button>
                          )}
                          <Link href={`/${locale}/app/profile/edit/looking`} className="flex min-h-11 items-center font-bold text-navy underline underline-offset-2">{copy.drafts.savedEdit}</Link>
                        </p>
                        {undoFailed && i === msgs.length - 1 && <p role="alert" className="ps-6 text-danger-deep">{copy.drafts.undoFailed}</p>}
                      </div>
                    ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
            <div ref={endRef} />
          </div>
        )}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="border-t border-line bg-white p-3 sm:p-4">
        {limit && <p role="status" className="mx-auto mb-2 max-w-3xl rounded-xl bg-sand px-4 py-2 text-[14px] text-sand-ink" data-testid="mashbakni-limit" data-limit={limit.reason}>{limit.text}</p>}
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-[20px] border border-line bg-white p-1.5 ps-4 focus-within:border-navy">
          <textarea ref={taRef} value={input} onChange={(e) => { setInput(e.target.value); if (!e.target.value.trim()) prefilled.current = false; }} rows={1} placeholder={copy.placeholder} dir="auto" maxLength={MAX_LEN}
            disabled={!!limit} aria-label={copy.placeholder}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); send(input); } }}
            className="max-h-40 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-[16px] leading-6 outline-none placeholder:text-mist disabled:cursor-not-allowed [field-sizing:content]" />
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()} aria-label={copy.stop} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-ink text-white"><Square className="h-4 w-4" fill="currentColor" /></button>
          ) : (
            <button type="submit" disabled={!input.trim() || !!limit} aria-label={copy.send} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy text-white transition disabled:bg-haze disabled:text-mist"><ArrowUp className="h-5 w-5" /></button>
          )}
        </div>
        <p className="mt-2 text-center text-[12px] text-mist">{copy.disclaimer}</p>
      </form>
    </div>
  );
}
