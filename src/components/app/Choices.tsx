import { Check } from "lucide-react";
import type { ChangeEvent, ReactNode } from "react";

// Answers to choose (PLAN D92, Mostafa 17 Nov 2026: answers as a crowd of buttons were "too many" and "too crowded").
// Sentence answers (goals, challenges, how the member helps) are a list, one per line, with a tick box: they read from
// top to bottom and the eye does not jump. Short labels (interests, job fields) are an even grid. Plain checkboxes inside the
// form, so both work without JavaScript; the onboarding pop-up passes `onChange` to control them.

export const ROW =
  "group flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[14px] border border-line bg-white px-4 py-2.5 text-[16px] leading-6 text-ink transition-colors hover:border-navy/50 has-[:checked]:border-navy has-[:checked]:bg-mint-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy";

/** The tick box of a row: empty, or navy with a white tick (shape and colour, not colour alone) */
export function Tick({ round }: { round?: boolean }) {
  return (
    <span aria-hidden className={`grid h-[22px] w-[22px] shrink-0 place-items-center border-2 border-[#7d8d99] bg-white transition-colors group-has-[:checked]:border-navy group-has-[:checked]:bg-navy ${round ? "rounded-full" : "rounded-md"}`}>
      <Check className="h-3.5 w-3.5 text-white opacity-0 group-has-[:checked]:opacity-100" strokeWidth={3.2} />
    </span>
  );
}

export interface Choice { value: string | number; label: string }

/** One answer per line. `checked`: the values ticked at first (uncontrolled), or with `onChange` the values ticked now. */
export function ChoiceRows({ name, options, checked, type = "checkbox", onChange, after, className = "space-y-2" }: {
  className?: string; name: string; options: Choice[]; checked: ReadonlySet<string>; type?: "checkbox" | "radio"; onChange?: (value: string, on: boolean) => void; after?: ReactNode;
}) {
  return (
    <div className={className} data-testid={`rows-${name}`}>
      {options.map((o) => {
        const v = String(o.value);
        const state = onChange ? { checked: checked.has(v), onChange: (e: ChangeEvent<HTMLInputElement>) => onChange(v, e.target.checked) } : { defaultChecked: checked.has(v) };
        return (
          <label key={v} className={ROW}>
            <input type={type} name={name} value={v} {...state} className="sr-only" />
            <Tick round={type === "radio"} />
            <span className="min-w-0 flex-1" dir="auto">{o.label}</span>
          </label>
        );
      })}
      {after}
    </div>
  );
}

/** Short labels (interests, job fields) in an even grid: two columns on a phone, three from sm. Every cell has the
 *  same width and a tick box, so a long list reads as a table, not as a crowd of buttons of different sizes. */
export function ChoiceGrid({ name, options, checked }: { name: string; options: Choice[]; checked: ReadonlySet<string> }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid={`grid-${name}`}>
      {options.map((o) => (
        <label key={String(o.value)} className="group flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-[14px] leading-5 text-ink transition-colors hover:border-navy/50 has-[:checked]:border-navy has-[:checked]:bg-mint-soft has-[:checked]:font-bold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy">
          <input type="checkbox" name={name} value={String(o.value)} defaultChecked={checked.has(String(o.value))} className="sr-only" />
          <span aria-hidden className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded border-2 border-[#7d8d99] bg-white group-has-[:checked]:border-navy group-has-[:checked]:bg-navy">
            <Check className="h-3 w-3 text-white opacity-0 group-has-[:checked]:opacity-100" strokeWidth={3.4} />
          </span>
          <span className="min-w-0 flex-1" dir="auto">{o.label}</span>
        </label>
      ))}
    </div>
  );
}
