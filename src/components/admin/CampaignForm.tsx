"use client";

import { FileUp, ImageIcon, ImagePlus, LoaderCircle, RefreshCw, Search, Send, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Field, Notice } from "@/components/ui";
import { fmtA, type AdminDict } from "@/i18n/admin";
import { isLocale, localeMeta, type Locale } from "@/i18n/config";
import { fmtDate } from "@/lib/format";
import { audienceCountAction, campaignAction, type CampaignState, type CampaignValues } from "@/server/actions/campaign";
import type { AudienceOptions } from "@/server/notify/campaign-audience";
import { CAMPAIGN_MAX_ROWS, EVENT_SUBSETS, parseRecipients, PICK_MAX, type EventSubset } from "@/server/notify/campaign-rules";
import { fillBody, templateValue, type MetaTemplate, type TemplateCatalog } from "@/server/notify/meta-template-rules";

/* WhatsApp send page (PLAN D79, D86). Three steps on one form: the template (a dropdown of the approved Meta templates,
   or typed by hand when Meta's list cannot be read), its variables (first name or fixed text) and header image; the
   recipients (a pasted list, all members, an event's people, a group, or members picked by name), counted live; then a
   test to the admin's own number, the confirm box and "Send". A preview beside the form (below it on a phone) shows the
   message as WhatsApp will. The list is read with the same parser the server uses, and member audiences are counted by
   the server, so the count the admin confirms is the count the server checks. useActionState keeps what was typed;
   every answer remounts with a fresh nonce. */

type L = AdminDict["notifications"]["campaign"];
type AudType = "list" | "members" | "event" | "group" | "pick";
type Props = {
  locale: Locale; L: L; simulated: boolean; nonce: string; phone: string;
  catalog: TemplateCatalog; options: AudienceOptions; refreshHref: string;
  /** When the template list was read from Meta, already formatted for the page (meta source only). */
  readAtLabel?: string;
};

export function CampaignForm(props: Props) {
  const [state, action] = useActionState(campaignAction, {} satisfies CampaignState);
  return <Fields key={state.n ?? 0} {...props} action={action} state={state} />;
}

const langLabel = (l: string) => (isLocale(l.slice(0, 2)) ? localeMeta[l.slice(0, 2) as Locale].label : l);
const MAX_SHOWN = 50;

function audienceParts(v: string): { type: AudType; event: string; subset: EventSubset; group: string } {
  const [kind, id = "", subset = "seats"] = v.split(":");
  const type: AudType = (["list", "members", "event", "group", "pick"] as const).find((k) => k === kind) ?? "list";
  return { type, event: type === "event" ? id : "", subset: (EVENT_SUBSETS as readonly string[]).includes(subset) ? (subset as EventSubset) : "seats", group: type === "group" ? id : "" };
}

function Fields({ locale, L, simulated, nonce, phone, catalog, options, refreshHref, readAtLabel, action, state }: Props & { action: (f: FormData) => void; state: CampaignState }) {
  const manual = catalog.source === "none";
  const first = catalog.templates[0];
  const v: CampaignValues = state.values ?? {
    template: manual ? "" : first ? templateValue(first) : "", lang: locale, image: "", list: "", testPhone: phone,
    audience: "list", picks: [], pcount: 1, params: Array.from({ length: 10 }, (_, i) => ({ kind: i === 0 ? "name" : "text", text: "" })),
  };
  const [formNonce] = useState(() => (state.n ? crypto.randomUUID() : nonce));
  const id = useId();

  // Step 1: template, variables, image
  const [tplValue, setTplValue] = useState(v.template);
  const [manualName, setManualName] = useState(manual ? v.template : "");
  const [pcount, setPcount] = useState(v.pcount);
  const tpl: MetaTemplate | null = manual ? null : catalog.templates.find((t) => templateValue(t) === tplValue) ?? null;
  const nParams = manual ? pcount : tpl?.params ?? 0;
  const [params, setParams] = useState(v.params);
  const setParam = (i: number, p: Partial<(typeof params)[number]>) => setParams((all) => all.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const usesName = params.slice(0, nParams).some((p) => p.kind === "name");
  const imageMode = manual ? "optional" : tpl?.header === "image" ? "needed" : "none";
  const [image, setImage] = useState(v.image);
  const [up, setUp] = useState<"idle" | "uploading" | "error">("idle");
  const imgInput = useRef<HTMLInputElement>(null);
  async function upload(file: File) {
    setUp("uploading");
    try {
      const body = new FormData();
      body.set("file", file);
      const res = await fetch("/api/upload/campaign-image", { method: "POST", body, credentials: "same-origin" });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string };
      if (!res.ok || !json.ok || !json.url) throw new Error("upload");
      setImage(json.url);
      setUp("idle");
    } catch {
      setUp("error");
    }
  }

  // Step 2: recipients
  const start = audienceParts(v.audience);
  const [type, setType] = useState<AudType>(start.type);
  const [eventId, setEventId] = useState(start.event || options.events[0]?.id || "");
  const [subset, setSubset] = useState<EventSubset>(start.subset);
  const [groupId, setGroupId] = useState(start.group || options.groups[0]?.id || "");
  const [picks, setPicks] = useState<string[]>(v.picks);
  const [query, setQuery] = useState("");
  const [list, setList] = useState(v.list);
  const parsed = useMemo(() => parseRecipients(list, { nameRequired: usesName }), [list, usesName]);
  const audience = type === "event" ? (eventId ? `event:${eventId}:${subset}` : "") : type === "group" ? (groupId ? `group:${groupId}` : "") : type;
  const lang = manual ? v.lang : tpl?.lang ?? locale;
  const [count, setCount] = useState<{ key: string; n: number; skipped: number; first: string } | null>(null);
  const countKey = `${audience}|${picks.join(",")}|${lang}`;
  useEffect(() => {
    if (type === "list" || !audience || (type === "pick" && !picks.length)) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await audienceCountAction(locale, audience, picks, lang).catch(() => null);
      if (live) setCount(r ? { key: countKey, ...r } : { key: countKey, n: 0, skipped: 0, first: "" });
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [type, audience, picks, lang, locale, countKey]);
  const counting = type !== "list" && !(type === "pick" && !picks.length) && count?.key !== countKey;
  const n = type === "list" ? parsed.rows.length : type === "pick" && !picks.length ? 0 : count?.key === countKey ? count.n : 0;
  const sampleName = type === "list" ? parsed.rows[0]?.name ?? "" : count?.key === countKey ? count.first : "";

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const m = q ? options.members.filter((x) => x.name.toLowerCase().includes(q) || x.company.toLowerCase().includes(q)) : options.members;
    return m.slice(0, MAX_SHOWN);
  }, [query, options.members]);
  const pickedSet = new Set(picks);
  const toggle = (mid: string) => setPicks((p) => (p.includes(mid) ? p.filter((x) => x !== mid) : p.length < PICK_MAX ? [...p, mid] : p));

  const previewValues = params.slice(0, nParams).map((p) => (p.kind === "name" ? sampleName : p.text.trim()));
  const preview = (
    <>
      <h3 className="font-bold">{L.preview}</h3>
      <p className="text-xs text-ink-2">{L.previewNote}</p>
      <div className="rounded-[18px] bg-[#e7ddd3] p-3">
        <div className="max-w-full overflow-hidden rounded-[14px] rounded-ss-[4px] bg-white text-[14px] leading-6 text-ink shadow-sm">
          {imageMode !== "none" && (manual || tpl) && (image
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={new URL(image).pathname} alt="" className="max-h-48 w-full object-cover" />
            : <div className="grid h-28 place-items-center bg-sky text-xs text-ink-2"><span className="flex items-center gap-1.5"><ImageIcon className="h-4 w-4" aria-hidden />{L.previewImage}</span></div>)}
          <div className="space-y-1 p-3" dir="auto">
            {tpl?.header === "text" && <p className="font-bold">{tpl.headerText}</p>}
            <p className="whitespace-pre-wrap break-words" data-testid="campaign-preview-body">
              {tpl ? fillBody(tpl.body, previewValues) : manualName ? <code dir="ltr">{manualName}</code> : <span className="text-ink-3">{L.templatePick}</span>}
            </p>
            {tpl?.footer && <p className="text-xs text-ink-3">{tpl.footer}</p>}
          </div>
          {tpl && tpl.buttons.length > 0 && (
            <div className="divide-y divide-line border-t border-line">
              {tpl.buttons.map((b, i) => <p key={i} className="px-3 py-2 text-center text-[14px] font-bold text-[#027eb5]">{b.text}</p>)}
            </div>
          )}
        </div>
      </div>
      {manual && nParams > 0 && <p className="text-xs text-ink-2" dir="auto">{previewValues.map((x, i) => `{{${i + 1}}} ${x || "-"}`).join(" · ")}</p>}
    </>
  );

  return (
    <form action={action} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]" data-testid="campaign-form">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="nonce" value={formNonce} />
      <input type="hidden" name="image" value={imageMode === "none" ? "" : image} />
      <input type="hidden" name="audience" value={audience} />
      <input type="hidden" name="pcount" value={nParams} />
      {type === "pick" && picks.map((p) => <input key={p} type="hidden" name="picks" value={p} />)}

      <div className="min-w-0 space-y-4 lg:col-span-2">
        <div>
          <h2 className="font-bold">{L.title}</h2>
          <p className="mt-1 text-sm leading-6 text-ink-2">{L.intro}</p>
        </div>
        {simulated && <Notice tone="amber">{L.simWarn}</Notice>}
        {state.error && <div data-testid="campaign-error"><Notice tone="red">{L.errors[state.error]}</Notice></div>}
        {state.test && <div data-testid="campaign-test"><Notice tone={state.test === "failed" ? "red" : "mint"}>{L.testResult[state.test]}</Notice></div>}
        {state.sent && (
          <div data-testid="campaign-sent">
            <Notice>{state.sent.duplicate ? L.duplicate : state.sent.queued ? fmtA(L.queued, { n: state.sent.queued }) : fmtA(L.queuedSim, { n: state.sent.simulated })}</Notice>
          </div>
        )}

      </div>

      <div className="min-w-0 space-y-5">
        {/* 1. Template */}
        <Step n={1} title={L.stepTemplate}>
          {manual ? (
            <>
              <Notice tone="amber">{catalog.error ? L.catalogError : L.catalogNone}</Notice>
              <div className="grid gap-3 sm:grid-cols-[2fr_1fr] [&>*]:min-w-0">
                <Field label={L.templateManual} hint={L.templateHint}>
                  <input name="template" required value={manualName} onChange={(e) => setManualName(e.target.value)} pattern="[a-z0-9_]{1,512}" maxLength={512} className="input" dir="ltr" autoCapitalize="none" autoComplete="off" spellCheck={false} />
                </Field>
                <Field label={L.lang}>
                  <input name="lang" required defaultValue={v.lang} pattern="[a-z]{2,3}(_[A-Z]{2})?" maxLength={8} className="input" dir="ltr" autoCapitalize="none" autoComplete="off" />
                </Field>
              </div>
              <Field label={L.pcount}>
                <select value={pcount} onChange={(e) => setPcount(Number(e.target.value))} className="select sm:max-w-40" data-testid="campaign-pcount">
                  {Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}</option>)}
                </select>
              </Field>
            </>
          ) : (
            <>
              {catalog.source === "demo" && <p className="text-xs text-ink-2">{L.catalogDemo}</p>}
              {catalog.stale && <div data-testid="campaign-catalog-stale"><Notice tone="amber">{fmtA(L.catalogStale, { time: readAtLabel ?? "" })}</Notice></div>}
              <div className="flex flex-wrap items-end gap-3">
                <Field label={L.template} className="min-w-0 flex-1 basis-64">
                  <select name="template" required value={tplValue} onChange={(e) => setTplValue(e.target.value)} className="select" data-testid="campaign-template">
                    {!tpl && <option value="">{L.templatePick}</option>}
                    {catalog.templates.map((t) => (
                      <option key={templateValue(t)} value={templateValue(t)}>
                        {t.name} · {langLabel(t.lang)}{t.category ? ` · ${(L.categories as Record<string, string>)[t.category] ?? t.category}` : ""}
                      </option>
                    ))}
                  </select>
                </Field>
                <Link href={refreshHref} className="btn btn-outline btn-sm min-h-11" prefetch={false}><RefreshCw className="h-4 w-4" aria-hidden />{L.refresh}</Link>
              </div>
              {catalog.source === "meta" && catalog.waba && (
                <p className="text-xs leading-5 text-ink-2" data-testid="campaign-catalog-from">{fmtA(L.catalogFrom, { count: String(catalog.templates.length), waba: catalog.waba, time: readAtLabel ?? "" })}</p>
              )}
              {catalog.pending.length > 0 && <p className="text-xs leading-5 text-ink-2" data-testid="campaign-pending">{fmtA(L.pendingNote, { names: catalog.pending.join(", ") })}</p>}
              {catalog.unsupported.length > 0 && <p className="text-xs leading-5 text-ink-2">{fmtA(L.unsupportedNote, { names: catalog.unsupported.join(", ") })}</p>}
            </>
          )}

          {(manual || tpl) && (
            <div className="space-y-2" data-testid="campaign-vars">
              <span className="label">{L.vars}</span>
              {nParams === 0 ? <p className="text-sm text-ink-2">{L.noVars}</p> : params.slice(0, nParams).map((p, i) => (
                <div key={i} className="grid gap-2 rounded-[14px] bg-sky p-3 sm:grid-cols-[auto_minmax(15rem,auto)_minmax(0,1fr)] sm:items-center">
                  <span className="text-sm font-bold text-navy">{fmtA(L.varN, { n: i + 1 })}</span>
                  <select name={`p${i + 1}_kind`} value={p.kind} onChange={(e) => setParam(i, { kind: e.target.value === "text" ? "text" : "name" })} className="select" aria-label={fmtA(L.varN, { n: i + 1 })}>
                    <option value="name">{L.varName}</option>
                    <option value="text">{L.varText}</option>
                  </select>
                  {p.kind === "text" ? (
                    <input name={`p${i + 1}_text`} value={p.text} onChange={(e) => setParam(i, { text: e.target.value })} required maxLength={300} className="input" dir="auto"
                      placeholder={fmtA(L.varTextPh, { n: i + 1 })} aria-label={fmtA(L.varTextPh, { n: i + 1 })} />
                  ) : <span className="hidden sm:block" />}
                </div>
              ))}
            </div>
          )}

          {imageMode !== "none" && (manual || tpl) && (
            <div className="min-w-0 space-y-2" data-testid="campaign-image-step">
              <span className="label">{imageMode === "needed" ? L.image : `${L.image} (${L.optional})`}</span>
              {image ? (
                <div className="flex items-start gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={new URL(image).pathname} alt="" className="h-28 w-auto max-w-[60%] rounded-[14px] border border-line object-contain" />
                  <button type="button" onClick={() => setImage("")} className="btn btn-outline btn-sm min-h-11"><X className="h-4 w-4" aria-hidden />{L.imageRemove}</button>
                </div>
              ) : imageMode === "needed" && <p className="text-sm text-ink-2">{L.imageNeeded}</p>}
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor={`${id}-img`} aria-disabled={up === "uploading"}
                  className="btn btn-outline btn-sm min-h-11 cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-navy aria-disabled:pointer-events-none aria-disabled:opacity-60">
                  {up === "uploading" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="h-4 w-4" aria-hidden />}
                  <span>{up === "uploading" ? L.imageUploading : L.imageUpload}</span>
                  <input ref={imgInput} id={`${id}-img`} type="file" accept="image/jpeg,image/png" className="sr-only" disabled={up === "uploading"} data-testid="campaign-image"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) await upload(f);
                      if (imgInput.current) imgInput.current.value = "";
                    }} />
                </label>
                {manual && <span className="text-sm text-ink-2">{L.imageHint}</span>}
              </div>
              <p role="status" aria-live="polite" className="text-sm text-[#b3261e]">{up === "error" ? L.imageError : ""}</p>
            </div>
          )}
        </Step>

        <section className="card space-y-2 p-4 lg:hidden" data-testid="campaign-preview" aria-label={L.preview}>{preview}</section>

        {/* 2. Recipients */}
        <Step n={2} title={L.stepAudience}>
          <Field label={L.audienceType}>
            <select value={type} onChange={(e) => setType(e.target.value as AudType)} className="select" data-testid="campaign-audience">
              {(["list", "members", "event", "group", "pick"] as const).map((k) => <option key={k} value={k}>{L.types[k]}</option>)}
            </select>
          </Field>

          {type === "list" && (
            <div className="min-w-0 space-y-2">
              <Field label={L.list} hint={L.listHint}>
                <textarea name="list" value={list} onChange={(e) => setList(e.target.value)} rows={7} maxLength={200_000} className="input min-h-36 font-mono text-sm" dir="ltr"
                  placeholder={"phone,first_name\n972501234567,سارة"} spellCheck={false} />
              </Field>
              <label className="btn btn-outline btn-sm min-h-11 cursor-pointer focus-within:outline-2 focus-within:outline-navy">
                <FileUp className="h-4 w-4" aria-hidden /><span>{L.listFile}</span>
                <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f && f.size <= 200_000) setList(await f.text());
                  e.target.value = "";
                }} />
              </label>
              <ul className="space-y-0.5 text-sm" data-testid="campaign-count" aria-live="polite">
                <li className="font-bold text-navy">{fmtA(L.countValid, { n })}</li>
                {parsed.invalid.length > 0 && <li className="text-[#8f1e18]">{fmtA(L.countInvalid, { lines: parsed.invalid.slice(0, 20).join(", ") + (parsed.invalid.length > 20 ? " ..." : "") })}</li>}
                {parsed.duplicates > 0 && <li className="text-ink-2">{fmtA(L.countDup, { n: parsed.duplicates })}</li>}
                {parsed.truncated && <li className="text-[#8f1e18]">{fmtA(L.countTruncated, { max: CAMPAIGN_MAX_ROWS })}</li>}
              </ul>
            </div>
          )}

          {type === "event" && (options.events.length === 0 ? <p className="text-sm text-ink-2">{L.noEvents}</p> : (
            <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <Field label={L.event}>
                <select value={eventId} onChange={(e) => setEventId(e.target.value)} className="select" data-testid="campaign-event">
                  {options.events.map((e) => <option key={e.id} value={e.id}>{e.title} · {fmtDate(e.startsAt, locale)} · {fmtA(L.eventSeats, { n: e.seats })}</option>)}
                </select>
              </Field>
              <Field label={L.subset}>
                <select value={subset} onChange={(e) => setSubset(e.target.value as EventSubset)} className="select" data-testid="campaign-subset">
                  {EVENT_SUBSETS.map((s) => <option key={s} value={s}>{L.subsets[s]}</option>)}
                </select>
              </Field>
            </div>
          ))}

          {type === "group" && (options.groups.length === 0 ? <p className="text-sm text-ink-2">{L.noGroups}</p> : (
            <Field label={L.group}>
              <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className="select" data-testid="campaign-group">
                {options.groups.map((g) => <option key={g.id} value={g.id}>{g.name} · {fmtA(L.groupMembers, { n: g.members })}</option>)}
              </select>
            </Field>
          ))}

          {type === "pick" && (
            <div className="space-y-2" data-testid="campaign-pick">
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={L.pickSearch} aria-label={L.pickSearch} className="input ps-9" dir="auto" />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-bold text-navy">{fmtA(L.picked, { n: picks.length })}</span>
                {picks.length > 0 && <button type="button" onClick={() => setPicks([])} className="text-sm font-bold text-navy underline-offset-2 hover:underline min-h-11">{L.pickClear}</button>}
              </div>
              <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-[14px] border border-line">
                {shown.length === 0 && <li className="p-3 text-sm text-ink-2">{L.pickNone}</li>}
                {shown.map((m) => (
                  <li key={m.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-sky">
                      <input type="checkbox" checked={pickedSet.has(m.id)} onChange={() => toggle(m.id)} className="h-5 w-5 shrink-0 accent-navy" />
                      <span className="min-w-0 flex-1 truncate">{m.name}{m.company && <span className="text-ink-2"> · {m.company}</span>}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {options.members.length > MAX_SHOWN && <p className="text-xs text-ink-2">{L.pickMore}</p>}
            </div>
          )}

          {type !== "list" && (
            <p className="text-sm" data-testid="campaign-count" aria-live="polite">
              {counting ? <span className="inline-flex items-center gap-1.5 text-ink-2"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />{L.counting}</span> : (
                <>
                  <span className="font-bold text-navy">{fmtA(L.willGet, { n })}</span>
                  {count?.key === countKey && count.skipped > 0 && <span className="block text-ink-2">{fmtA(L.skippedNote, { n: count.skipped })}</span>}
                </>
              )}
            </p>
          )}
        </Step>

        {/* 3. Test and send */}
        <Step n={3} title={L.stepSend}>
          <div className="grid items-end gap-3 rounded-[14px] bg-sky p-3 sm:grid-cols-[1fr_auto] [&>*]:min-w-0">
            <Field label={L.testPhone}>
              <input name="test_phone" type="tel" inputMode="tel" autoComplete="off" defaultValue={v.testPhone} maxLength={32} placeholder="+972 5X XXX XXXX" className="input" dir="ltr" />
            </Field>
            <Submit intent="test" className="btn btn-outline min-h-11">{L.testBtn}</Submit>
          </div>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
            <input type="checkbox" name="confirm" value={String(n)} disabled={!n || counting} className="mt-0.5 h-5 w-5 shrink-0 accent-navy" data-testid="campaign-confirm" />
            <span>{fmtA(L.confirm, { n })}</span>
          </label>
          <p className="text-xs text-ink-2">{L.night}</p>
          <Submit intent="send" className="btn btn-primary min-h-11 max-sm:w-full" disabled={!n || counting}><Send className="h-4 w-4" aria-hidden />{L.sendBtn}</Submit>
        </Step>
      </div>

      {/* Preview: beside the form on a wide screen; on a phone it follows the template step */}
      <aside className="card space-y-2 p-4 max-lg:hidden lg:sticky lg:top-24" data-testid="campaign-preview" aria-label={L.preview}>
        {preview}
      </aside>
    </form>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="card space-y-4 p-4 sm:p-5">
      <h3 className="flex items-center gap-2.5 font-bold">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy text-sm text-white" aria-hidden>{n}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Submit({ intent, className, disabled, children }: { intent: "test" | "send"; className: string; disabled?: boolean; children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name="intent" value={intent} className={className} disabled={pending || disabled} data-testid={`campaign-${intent}`}>
      {pending && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
