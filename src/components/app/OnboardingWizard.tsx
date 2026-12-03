"use client";

import { Eye, Lock } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChoiceRows } from "@/components/app/Choices";
import { MashbakniButton } from "@/components/app/MashbakniButton";
import { SubmitButton } from "@/components/ui/client";
import { challengesFor, NONE_OPTION } from "@/lib/onboarding-answers";
import { saveOnboarding } from "@/server/actions/onboarding";

// Onboarding as a pop-up (Mostafa, 12 Nov 2026): it opens over the member area until the questions are answered, one
// question per step, and it cannot be closed (no close button, Escape and the backdrop do nothing; the layout makes
// the page behind it inert). "Next" works once the step has an answer; "Finish" sends every answer to saveOnboarding.
// Three questions (13 Nov 2026): the goal, the challenge, how the member can help.
// 17 Nov 2026 (PLAN D92, Mostafa: "too many answers", "too crowded"): rethought.
//  - Answers are a list, one per line with a tick box, not a crowd of buttons.
//  - The challenge question shows only the answers that fit the chosen goal (at most four), then "Nothing specific
//    right now" and "Other" (lib/onboarding-answers.ts challengesFor). A ticked answer is never hidden.
//  - "Are you open to job offers?" left the first step: the goal "A new job" answers it, everyone else is asked once
//    on the Jobs page (actions/onboarding.ts).
//  - One quiet line under the answers says who sees them.
// Finishing opens the app tour (components/app/AppTour.tsx).

export interface WizardCopy {
  title: string; hello: string; sub: string; pick: string; fit: string; otherChip: string; seen: string; unseen: string; error: string;
  goals: { t: string; options: string[]; other: string; otherPh: string };
  challenges: { t: string; options: string[]; other: string; otherPh: string };
  help: { t: string; options: string[] };
  wizard: { step: string; next: string; back: string; finish: string; needChoice: string; incomplete: string };
}
export interface WizardSaved { goals: number[]; challenges: number[]; help: number[]; ownChallenge: string }

const TOTAL = 3;
const NONE = NONE_OPTION.challenges!;

/** "Other" as the last line of a list: ticking it opens one field for the member's own words; unticking empties it */
function OtherRow({ label, field, name, max, placeholder, value, onValue }: { label: string; field: string; name: string; max: number; placeholder: string; value: string | null; onValue: (v: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const open = value !== null;
  return (
    <div className={`rounded-xl border transition-colors ${open ? "border-navy bg-mint-soft" : "border-line bg-white"}`}>
      <button type="button" aria-pressed={open} aria-expanded={open} data-testid={`other-${name}`}
        onClick={() => { onValue(open ? null : ""); if (!open) setTimeout(() => input.current?.focus(), 0); }}
        className="flex min-h-[52px] w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-start text-[16px] leading-6 text-ink">
        <span aria-hidden className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-md border-2 ${open ? "border-navy bg-navy" : "border-[#7d8d99] bg-white"}`}>
          {open && <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="#fff" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}
        </span>
        <span className="flex-1">{label}</span>
      </button>
      <label className={`px-4 pb-3 ${open ? "block" : "hidden"}`}>
        <span className="sr-only">{field}</span>
        <input ref={input} name={name} maxLength={max} value={value ?? ""} onChange={(e) => onValue(e.target.value)} placeholder={placeholder} className="input text-[16px]" dir="auto" />
      </label>
    </div>
  );
}

export function OnboardingWizard({ locale, C, saved, name }: { locale: string; C: WizardCopy; saved: WizardSaved; name?: string }) {
  // Why the pop-up is back after "Finish": an answer was missing, or the save failed (actions/onboarding.ts)
  const came = useSearchParams().get("onboarding");
  const failed = came === "failed" ? C.error : came === "incomplete" ? C.wizard.incomplete : null;
  const [step, setStep] = useState(0);
  const [nudge, setNudge] = useState(false);
  const [goals, setGoals] = useState<Set<string>>(() => new Set(saved.goals.map(String)));
  const [goal, setGoal] = useState<string | null>(null);
  const [challenges, setChallenges] = useState<Set<string>>(() => new Set(saved.challenges.map(String)));
  const [challenge, setChallenge] = useState<string | null>(saved.ownChallenge || null);
  const [help, setHelp] = useState<Set<string>>(() => new Set(saved.help.map(String)));
  const heading = useRef<HTMLHeadingElement>(null);

  // The page behind does not scroll while the pop-up is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => { heading.current?.focus(); }, [step]);
  // D116 (UI-06): when the answers go on below the visible part of the sheet, a fade above the footer says so (the last
  // answer of the first question was hidden there with nothing to show it). It goes once the list is scrolled to its end.
  const scroller = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const look = () => { const el = scroller.current; if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 8); };
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    look();
    const ro = new ResizeObserver(look);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [step]);

  const flip = (set: (f: (s: Set<string>) => Set<string>) => void) => (value: string, on: boolean) =>
    set((s) => { const n = new Set(s); if (on) n.add(value); else n.delete(value); return n; });
  const own = (v: string | null) => (v ?? "").trim().length > 1;
  const ready = [goals.size > 0 || own(goal), challenges.size > 0 || own(challenge), help.size > 0];

  // The challenges that fit the goals chosen on the first step; a ticked one stays in the list
  const fit = challengesFor([...goals].map(Number).sort((a, b) => a - b), [...challenges].map(Number).sort((a, b) => a - b));
  const challengeOptions = [...fit, NONE].map((i) => ({ value: i, label: C.challenges.options[i] }));

  const go = (to: number) => { setNudge(false); setStep(Math.max(0, Math.min(TOTAL - 1, to))); };
  const next = () => (ready[step] ? go(step + 1) : setNudge(true));
  const titles = [C.goals.t, C.challenges.t, C.help.t];
  // Goals are private since D93 (22 Nov 2026): only what the member can help with shows on the profile
  const seen = [false, false, true];
  const last = step === TOTAL - 1;
  const rows = (options: string[]) => options.map((label, i) => ({ value: i, label }));
  const Who = seen[step] ? Eye : Lock;

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-navy-deep/70 sm:items-center sm:p-6" data-testid="onboarding">
      <div role="dialog" aria-modal="true" aria-labelledby="onb-title" className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] bg-white shadow-2xl sm:rounded-[24px]">
        <header className="px-5 pt-5 sm:px-7 sm:pt-6">
          <div className="flex items-center gap-3">
            <div className="flex flex-1 gap-1.5" aria-hidden>
              {Array.from({ length: TOTAL }, (_, k) => (
                <span key={k} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${k <= step ? "bg-green-deep" : "bg-mint-soft"}`} />
              ))}
            </div>
            <p className="shrink-0 text-[14px] font-bold text-ink-2" data-testid="onboarding-step">{C.wizard.step.replace("{n}", String(step + 1)).replace("{total}", String(TOTAL))}</p>
          </div>
          {step === 0 && (
            <div className="mt-5 flex items-center gap-3">
              <MashbakniButton size={44} state={ready[0] ? "answered" : "listening"} label={C.title} className="shrink-0" />
              <div className="min-w-0">
                <p className="text-[16px] font-bold leading-6 text-navy-ink" data-testid="onboarding-hello">{name ? C.hello.replace("{name}", name) : C.title}</p>
                <p className="text-[14px] leading-6 text-ink-2">{C.sub}</p>
              </div>
            </div>
          )}
        </header>
        <form
          action={saveOnboarding} className="flex min-h-0 flex-1 flex-col"
          onKeyDown={(e) => {
            // Enter in a one-line field moves on instead of sending the form early
            if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && !last) { e.preventDefault(); next(); }
          }}
          onSubmit={(e) => { if (!ready.every(Boolean)) { e.preventDefault(); setNudge(true); } }}
        >
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="wizard" value="1" />
          <div className="relative flex min-h-0 flex-1 flex-col">
          <div ref={scroller} onScroll={look} className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-5 sm:px-7" data-testid="onboarding-scroll"><div>
            {failed && step === 0 && <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-[14px] text-danger-deep" data-testid="onboarding-failed">{failed}</p>}
            {/* D102: each question arrives (a short rise), and from the second one Mashbakni stays beside it and reacts
                once an answer is in */}
            <div key={step} className="step-in flex items-start gap-3">
              {step > 0 && <MashbakniButton size={40} state={ready[step] ? "answered" : "listening"} label={C.title} className="mt-0.5 shrink-0" />}
              <div className="min-w-0">
                <h2 id="onb-title" ref={heading} tabIndex={-1} className="text-[20px] font-bold leading-8 text-navy-ink outline-none">{titles[step]}</h2>
                <p className="mt-1 text-[14px] leading-6 text-ink-2">{step === 1 ? C.fit : C.pick}</p>
              </div>
            </div>
            <div className="mt-4">
              <fieldset hidden={step !== 0} className="step-in"><legend className="sr-only">{C.goals.t}</legend>
                <ChoiceRows name="goals" options={rows(C.goals.options)} checked={goals} onChange={flip(setGoals)}
                  after={<OtherRow label={C.otherChip} field={C.goals.other} name="goal" max={80} placeholder={C.goals.otherPh} value={goal} onValue={setGoal} />} />
              </fieldset>
              <fieldset hidden={step !== 1} className="step-in"><legend className="sr-only">{C.challenges.t}</legend>
                <ChoiceRows name="challenges" options={challengeOptions} checked={challenges} onChange={flip(setChallenges)}
                  after={<OtherRow label={C.otherChip} field={C.challenges.other} name="challenge_other" max={120} placeholder={C.challenges.otherPh} value={challenge} onValue={setChallenge} />} />
              </fieldset>
              <fieldset hidden={step !== 2} className="step-in"><legend className="sr-only">{C.help.t}</legend>
                <ChoiceRows name="help" options={rows(C.help.options)} checked={help} onChange={flip(setHelp)} />
              </fieldset>
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-[14px] leading-6 text-ink-2" data-testid="onboarding-who"><Who className="h-4 w-4 shrink-0" aria-hidden />{seen[step] ? C.seen : C.unseen}</p>
            {nudge && !ready[step] && <p role="alert" className="mt-3 text-[14px] font-bold text-danger-deep" data-testid="onboarding-need">{C.wizard.needChoice}</p>}
          </div></div>
          {more && <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white to-white/0" data-testid="onboarding-more" />}
          </div>
          <footer className="flex items-center justify-between gap-3 border-t border-line bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-7">
            {step > 0 ? <button type="button" onClick={() => go(step - 1)} className="btn btn-ghost btn-lg">{C.wizard.back}</button> : <span />}
            {last
              ? <SubmitButton className="btn btn-primary btn-lg min-w-32">{C.wizard.finish}</SubmitButton>
              : <button type="button" onClick={next} className={`btn btn-primary btn-lg min-w-32 ${ready[step] ? "" : "opacity-60"}`} data-testid="onboarding-next">{C.wizard.next}</button>}
          </footer>
        </form>
      </div>
    </div>
  );
}
