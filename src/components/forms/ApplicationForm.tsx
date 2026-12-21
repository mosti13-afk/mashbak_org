"use client";

import clsx from "clsx";
import { Briefcase, ChevronLeft, ChevronRight, Clock, ExternalLink, Plus, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { SiteDict } from "@/i18n/site";
import { beacon } from "@/lib/beacon";
import { normalizeLinkedIn } from "@/lib/linkedin";
import { submitApplication } from "@/server/actions/apply";
import { SubmitButton } from "../ui/client";
import { Combobox, PhoneInput, type Opt } from "./Combobox";
import { buzz } from "@/lib/haptics";

// Ported from H/06-source-code/src/components/forms/ApplicationForm.tsx (P7, V3, CL-5). Changes: funnel beacons
// (docs/plans/M2.md decision 5), the 18+ date limit computed in Jerusalem by the page, labelled controls, full-width
// step buttons below sm.
// Product decision 10 Nov 2026: two steps. The channels step, "How did you hear about Mashbak?" and the motivation
// question are gone; the defaults are email plus WhatsApp (no SMS), stated in the consent line. Every field is
// required unless its label says optional, so the red asterisks are gone too.
// Product decision 11 Nov 2026 (after the product review): work details are step 1 and personal details step 2, the
// Mentoring question is gone, LinkedIn is required, and the review time is stated above the submit button.

// 15 Nov 2026 (PLAN D75; an applicant left the form to copy her LinkedIn link and found it empty when she came back):
// what is typed is kept on the device until the application is sent (a day at most), LinkedIn is the last question
// with a button that opens the applicant's own profile and a line on where the link is, and whatever is pasted there
// (the address, the app's share sentence, the profile name) is cleaned up (lib/linkedin.ts).

/** Where the unfinished application is kept: this browser only, for a day. The two consents are never kept. */
export const DRAFT_KEY = "mb_apply_draft";
const DRAFT_HOURS = 24;
const KEPT = ["headline", "company", "years", "sector", "sector_2", "sector_3", "is_manager", "full_name", "email", "phone", "city", "date_of_birth", "academic_title", "gender", "linkedin_url"] as const;
type Draft = Partial<Record<(typeof KEPT)[number], string>>;

function readDraft(): Draft | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "null") as { at?: number; v?: Draft } | null;
    if (!raw?.v || !raw.at || Date.now() - raw.at > DRAFT_HOURS * 3600_000) return null;
    return Object.values(raw.v).some(Boolean) ? raw.v : null;
  } catch { return null; }
}
function writeDraft(form: HTMLFormElement) {
  try {
    const data = new FormData(form);
    const v: Draft = {};
    for (const k of KEPT) { const x = data.get(k); if (typeof x === "string" && x) v[k] = x.slice(0, 600); }
    if (Object.keys(v).length) window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), v }));
  } catch { /* private window or storage off: the form works without the draft */ }
}
export function clearDraft() {
  try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* nothing to clear */ }
}
/** The number as the phone field shows it: an Israeli number without the country code, anything else left out. */
const localPhone = (full?: string) => (full?.startsWith("+972") ? `0${full.slice(4)}` : "");

export type Lists = { city: Opt[]; academic: Opt[]; org: Opt[]; years: Opt[]; sector: Opt[]; heard?: Opt[] };
type T = SiteDict["application"];

function YesNo({ name, yes, no, labelledBy, value }: { name: string; yes: string; no: string; labelledBy: string; value?: string }) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-2 gap-3">
      {[["true", yes], ["false", no]].map(([v, l]) => (
        <label key={v} className="flex h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 text-[16px] has-[:checked]:border-navy has-[:checked]:bg-sky">
          <input type="radio" name={name} value={v} required defaultChecked={value === v} className="h-4 w-4 accent-navy" />{l}
        </label>
      ))}
    </div>
  );
}

export function ApplicationForm({ t, locale, lists, maxDob, error, cameFor }: { t: T; locale: string; lists: Lists; maxDob: string; error?: ReactNode; cameFor?: "conference" }) {
  const [step, setStep] = useState(1);
  // The unfinished application of an earlier visit: read once after the page loads, then the fields are drawn again
  // with it (`round` is their key). Nothing is read on the server, so the first paint is always the empty form.
  const [draft, setDraft] = useState<Draft>({});
  const [round, setRound] = useState(0);
  const [restored, setRestored] = useState(false);
  // Up to three fields of work (PLAN D125): the second and third open one at a time from "Add another field"
  const [more, setMore] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const d = readDraft();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the draft lives in the browser, it cannot be part of the first render
    if (d) { setDraft(d); setRound(1); setRestored(true); setMore(d.sector_3 ? 2 : d.sector_2 ? 1 : 0); }
    const save = () => { if (form.current) writeDraft(form.current); };
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", save);
    return () => { window.removeEventListener("pagehide", save); document.removeEventListener("visibilitychange", save); };
  }, []);
  // D116 (UI-03): a field that is not filled in right gets its message under it, in the page's language, instead of the
  // browser's bubble (which sat partly under the sticky header). The first such field is brought to the middle of the
  // screen and focused. The global FieldMessages listener has already put the words in the page's language.
  useEffect(() => {
    const f = form.current;
    if (!f) return;
    let first: HTMLElement | null = null;
    const box = (el: HTMLElement) => (el.closest("[role=radiogroup], label, [data-field]") as HTMLElement | null) ?? el;
    const drop = (el: HTMLElement) => {
      const b = box(el);
      if (b.nextElementSibling?.hasAttribute("data-field-error")) b.nextElementSibling.remove();
      el.removeAttribute("aria-invalid");
      // a radio group is one field: all its radios lose the mark together
      const n = (el as HTMLInputElement).type === "radio" ? (el as HTMLInputElement).name : "";
      if (n) for (const r of f.querySelectorAll(`input[type=radio][name="${CSS.escape(n)}"]`)) r.removeAttribute("aria-invalid");
    };
    const onInvalid = (e: Event) => {
      const el = e.target as HTMLInputElement;
      e.preventDefault();
      // each radio of a group fires its own event: the group keeps the one message (and its role) the first radio set
      if (el.type === "radio" && box(el).nextElementSibling?.hasAttribute("data-field-error")) { el.setAttribute("aria-invalid", "true"); return; }
      drop(el);
      const p = document.createElement("p");
      p.setAttribute("data-field-error", "");
      p.className = "mt-1.5 text-[14px] font-bold text-danger";
      p.textContent = el.validationMessage;
      box(el).insertAdjacentElement("afterend", p);
      el.setAttribute("aria-invalid", "true");
      if (!first) {
        first = el;
        p.setAttribute("role", "alert"); // the browser's bubble is gone, so the first message is announced
        buzz("error");
        requestAnimationFrame(() => {
          const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
          box(el).scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
          el.focus({ preventScroll: true });
          first = null;
        });
      }
    };
    // the message goes once the field changes (judged by the message under its box, not by a mark React may redraw)
    const onEdit = (e: Event) => { const el = e.target as HTMLElement; if (el.getAttribute("aria-invalid") || box(el).nextElementSibling?.hasAttribute("data-field-error")) drop(el); };
    f.addEventListener("invalid", onInvalid, true);
    f.addEventListener("input", onEdit, true);
    f.addEventListener("change", onEdit, true);
    return () => { f.removeEventListener("invalid", onInvalid, true); f.removeEventListener("input", onEdit, true); f.removeEventListener("change", onEdit, true); };
  }, [round]);
  const save = () => { if (form.current) writeDraft(form.current); };
  const startOver = () => { clearDraft(); setDraft({}); setRestored(false); setMore(0); setRound((n) => n + 1); setStep(1); };
  const started = useRef(false);
  const step1 = useRef<HTMLDivElement>(null);
  const head1 = useRef<HTMLHeadingElement>(null);
  const head2 = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const lid = (k: string) => `${id}-${k}`;
  const c = t.channels;
  const go = (n: number) => {
    if (n > step) {
      const inputs = [...(step1.current?.querySelectorAll("input,select,textarea") ?? [])] as HTMLInputElement[];
      // D116: every field of the step that is not right gets its message (checkValidity fires "invalid" on each, and the
      // handler above writes the message and focuses the first), as the browser does for the last step on submit
      for (const m of step1.current?.querySelectorAll("[data-field-error]") ?? []) m.remove(); // judged afresh each press
      const bad = inputs.filter((i) => !i.checkValidity());
      if (bad.length) return;
      beacon("application_step2");
    }
    setStep(n);
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    // The new step's heading takes the focus, so a keyboard or screen reader user lands on it (A11Y-08, as onboarding does)
    requestAnimationFrame(() => (n === 2 ? head2 : head1).current?.focus({ preventScroll: true }));
  };
  const onFocus = () => {
    if (started.current) return;
    started.current = true;
    beacon("application_started");
  };
  const common = { searchPh: t.search, empty: t.noResults, addLabel: t.addNew };
  // The next field opens and takes the focus (its list button), so a keyboard or screen reader user lands on it
  const addField = () => {
    const next = more + 1;
    setMore(next);
    requestAnimationFrame(() => (document.querySelector(`[aria-labelledby^="${lid(`sector${next + 1}`)} "]`) as HTMLElement | null)?.focus());
  };
  const addBtn = more < 2 && (
    <button type="button" onClick={addField} data-testid="add-sector"
      className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-navy underline-offset-4 hover:underline">
      <Plus className="h-4 w-4" aria-hidden />{t.addSector}
    </button>
  );
  const nav = "mt-8 flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between";
  const navBtn = "btn btn-lg w-full sm:w-auto";
  return (
    <div>
      <ol className="mb-6 grid grid-cols-2 gap-2" aria-label={`${step} / 2`}>
        {[t.step2, t.step1].map((l, i) => (
          <li key={l} className="min-w-0" aria-current={step === i + 1 ? "step" : undefined}>
            <span className={clsx("block h-1.5 rounded-full transition-colors", step >= i + 1 ? "bg-navy" : "bg-haze")} />
            <span className={clsx("mt-2 block truncate text-[14px]", step === i + 1 ? "font-bold text-navy" : step > i + 1 ? "text-ink-2" : "text-mist")}>{i + 1}. {l}</span>
          </li>
        ))}
      </ol>
      {error && <p role="alert" className="mb-5 rounded-xl bg-danger-soft p-3 text-sm font-bold text-danger-deep">{error}</p>}
      {restored && (
        <p role="status" className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-mint-soft px-4 py-3 text-[14px] leading-6 text-navy" data-testid="draft-restored">
          <span className="font-bold">{t.draftRestored}</span>
          <button type="button" onClick={startOver} className="min-h-11 font-bold underline underline-offset-4">{t.draftClear}</button>
        </p>
      )}
      {/* Saved as the applicant goes: after a field changes, after a choice in a list (a click) and when the page is left */}
      <form key={round} ref={form} action={submitApplication} onFocus={onFocus} onChange={save} onBlur={save} onClick={() => setTimeout(save, 0)} className="rounded-[24px] bg-white p-5 ring-1 ring-line sm:p-8">
        <input type="hidden" name="locale" value={locale} />
        {/* PLAN D122: the application came from the conference card */}
        {cameFor && <input type="hidden" name="came_for" value={cameFor} />}
        <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden />
        {/* Step 1: work (product decision 11 Nov 2026: professional details first, personal details second) */}
        <div ref={step1} className={clsx(step !== 1 && "hidden")}>
          <h2 ref={head1} tabIndex={-1} className="mb-6 flex items-center gap-3 t-h2 outline-none"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint-soft text-navy"><Briefcase className="h-5 w-5" aria-hidden /></span>{t.step2}</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block min-w-0"><span className="label">{t.jobTitle}</span><input name="headline" required minLength={2} maxLength={60} defaultValue={draft.headline} placeholder={t.jobTitlePh} className="input" dir="auto" autoComplete="organization-title" /></label>
            <div className="min-w-0"><span id={lid("company")} className="label">{t.company}</span><Combobox name="company" labelledBy={lid("company")} options={lists.org} placeholder={t.companyPh} required allowAdd defaultValue={draft.company} {...common} /></div>
            <div className="min-w-0"><span id={lid("years")} className="label">{t.years}</span><Combobox name="years" labelledBy={lid("years")} options={lists.years} placeholder={t.yearsPh} required defaultValue={draft.years} {...common} /></div>
            <div className="min-w-0"><span id={lid("sector")} className="label">{t.sector}</span><Combobox name="sector" labelledBy={lid("sector")} options={lists.sector} placeholder={t.sectorPh} required allowAdd defaultValue={draft.sector} {...common} />
              {more === 0 ? addBtn : <span className="hint block">{t.sectorsHint}</span>}</div>
            {more >= 1 && <div className="min-w-0"><span id={lid("sector2")} className="label">{t.sector2}</span><Combobox name="sector_2" labelledBy={lid("sector2")} options={lists.sector} placeholder={t.sectorPh} allowAdd defaultValue={draft.sector_2} {...common} />{more === 1 && addBtn}</div>}
            {more >= 2 && <div className="min-w-0"><span id={lid("sector3")} className="label">{t.sector3}</span><Combobox name="sector_3" labelledBy={lid("sector3")} options={lists.sector} placeholder={t.sectorPh} allowAdd defaultValue={draft.sector_3} {...common} /></div>}
            <div className="sm:col-span-2 sm:max-w-sm"><span id={lid("manager")} className="label">{t.isManager}</span><YesNo name="is_manager" labelledBy={lid("manager")} yes={t.yes} no={t.no} value={draft.is_manager} /></div>
          </div>
          <div className={clsx(nav, "sm:justify-end")}>
            <button type="button" onClick={() => go(2)} className={clsx(navBtn, "btn-primary")}>{t.next}<ChevronLeft className="h-4 w-4 ltr:rotate-180" /></button>
          </div>
        </div>

        {/* Step 2: the person, the two consents and what happens next */}
        <div className={clsx(step !== 2 && "hidden")}>
          <h2 ref={head2} tabIndex={-1} className="mb-6 flex items-center gap-3 t-h2 outline-none"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint-soft text-navy"><UserRound className="h-5 w-5" aria-hidden /></span>{t.step1}</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block min-w-0"><span className="label">{t.fullName}</span><input name="full_name" required minLength={2} maxLength={50} defaultValue={draft.full_name} placeholder={t.fullNamePh} className="input" autoComplete="name" dir="auto" /></label>
            <label className="block min-w-0"><span className="label">{t.email}</span><input name="email" type="email" inputMode="email" required maxLength={80} defaultValue={draft.email} placeholder={t.emailPh} className="input rtl:text-right" dir="ltr" autoComplete="email" /></label>
            <div className="min-w-0"><label htmlFor={lid("phone")} className="label">{t.phone}</label><PhoneInput id={lid("phone")} name="phone" required placeholder={t.phonePh} codeLabel={t.countryCode} defaultValue={localPhone(draft.phone)} /></div>
            <div className="min-w-0"><span id={lid("city")} className="label">{t.city}</span><Combobox name="city" labelledBy={lid("city")} options={lists.city} placeholder={t.cityPh} required allowAdd defaultValue={draft.city} {...common} /></div>
            <label className="block min-w-0"><span className="label">{t.dob}</span><input name="date_of_birth" type="date" required max={maxDob} min="1940-01-01" defaultValue={draft.date_of_birth} className="input"
              // A date after the 18th birthday limit is answered in the page's language, not the browser's (28 Nov 2026)
              onChange={(e) => e.currentTarget.setCustomValidity(e.currentTarget.value && e.currentTarget.value > maxDob ? t.ageError : "")} /></label>
            <div className="min-w-0"><span id={lid("academic")} className="label">{t.academic}</span><Combobox name="academic_title" labelledBy={lid("academic")} options={lists.academic} placeholder={t.academicPh} required defaultValue={draft.academic_title} {...common} /></div>
            <div className="sm:col-span-2">
              <span id={lid("gender")} className="label">{t.gender}</span>
              <div role="radiogroup" aria-labelledby={lid("gender")} className="grid grid-cols-2 gap-3 sm:max-w-sm">
                {[["male", t.male], ["female", t.female]].map(([v, l]) => (
                  <label key={v} className="flex h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 has-[:checked]:border-navy has-[:checked]:bg-sky"><input type="radio" name="gender" value={v} required defaultChecked={draft.gender === v} className="h-4 w-4 accent-navy" />{l}</label>
                ))}
              </div>
            </div>
            {/* LinkedIn is required (11 Nov 2026): it is what the team checks an application against. It is the last
                question (15 Nov 2026), with a way to get the link: the button opens the applicant's own profile in a
                new tab, and what is typed so far is already saved. */}
            <div className="min-w-0 sm:col-span-2" data-testid="linkedin-field">
              <label htmlFor={lid("linkedin")} className="label">{t.linkedin}</label>
              <input id={lid("linkedin")} name="linkedin_url" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} required maxLength={600}
                defaultValue={draft.linkedin_url} placeholder="linkedin.com/in/..." className="input rtl:text-right" dir="ltr" aria-describedby={lid("linkedin-hint")}
                onInput={(e) => e.currentTarget.setCustomValidity("")}
                onBlur={(e) => {
                  // The pasted text becomes the clean address at once, so the applicant sees what will be sent
                  const el = e.currentTarget;
                  if (!el.value.trim()) return;
                  const clean = normalizeLinkedIn(el.value);
                  if (clean) el.value = clean;
                  el.setCustomValidity(clean ? "" : t.linkedinBad);
                }} />
              <span id={lid("linkedin-hint")} className="mt-1.5 block text-[14px] leading-6 text-ink-2">{t.linkedinHint} {t.linkedinHow}</span>
              <a href="https://www.linkedin.com/in/me/" target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm mt-2 min-h-11" data-testid="linkedin-open">
                <ExternalLink className="h-4 w-4" aria-hidden />{t.linkedinOpen}
              </a>
            </div>
          </div>
          {/* Default channels: email and WhatsApp (the member changes them later in the notification settings) */}
          <input type="hidden" name="whatsapp_opt_in" value="on" />
          <div className="mt-6 grid gap-4 border-t border-line pt-6">
            <label className="flex items-start gap-2.5 text-[16px]">
              <input type="checkbox" name="privacy" required className="mt-1 h-5 w-5 shrink-0 accent-navy" />
              <span>{t.privacy} <Link href={`/${locale}/policy`} target="_blank" className="font-bold text-navy underline">{t.privacyLink}</Link>{t.and}<Link href={`/${locale}/terms`} target="_blank" className="font-bold text-navy underline">{t.termsLink}</Link></span>
            </label>
            <label className="flex items-start gap-2.5 text-[16px]">
              <input type="checkbox" name="channels_consent" className="mt-1 h-5 w-5 shrink-0 accent-navy" />
              <span>{c.consent}</span>
            </label>
          </div>
          {/* Section 11 notice (privacy review 9 Dec 2026): no legal duty, what happens without it, the purpose, who receives it */}
          <p className="mt-5 text-[14px] leading-6 text-ink-2" data-testid="privacy-notice">{t.notice}</p>
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-mint-soft px-4 py-3 text-[14px] font-bold leading-6 text-green-deep" data-testid="review-note"><Clock className="h-4 w-4 shrink-0" aria-hidden />{t.reviewNote}</p>
          <div className={clsx(nav, "!mt-5")}>
            <button type="button" onClick={() => go(1)} className={clsx(navBtn, "btn-outline")}><ChevronRight className="h-4 w-4 ltr:rotate-180" />{t.prev}</button>
            <SubmitButton className={clsx(navBtn, "btn-primary")}>{t.submit}</SubmitButton>
          </div>
        </div>
      </form>
    </div>
  );
}
