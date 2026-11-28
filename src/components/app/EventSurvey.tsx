import clsx from "clsx";
import { SubmitButton } from "@/components/ui/client";
import type { EventSurvey as Answer } from "@/lib/data/repo";
import { saveEventSurvey } from "@/server/actions/community";

export interface SurveyCopy {
  title: string; sub: string; low: string; high: string; useful: string; improve: string; optional: string; send: string; thanks: string; more: string;
}

/** The short survey after an event (Mostafa, 13 Nov 2026): a rating from 1 to 5 and two optional questions. Sent again,
 *  it replaces the member's answer. `notice`: "1" after a rating from the home page, "saved" after this form. */
export function EventSurvey({ eventId, locale, C, answer, notice }: { eventId: string; locale: string; C: SurveyCopy; answer: Answer | null; notice?: string }) {
  return (
    <section id="survey" className="mx-auto mt-8 max-w-3xl scroll-mt-24 rounded-[20px] bg-white p-5 ring-1 ring-line sm:p-6" data-testid="event-survey">
      <h2 className="text-[16px] font-bold text-navy-ink">{C.title}</h2>
      <p className="t-small mt-0.5">{C.sub}</p>
      {notice === "saved" && <p role="status" className="mt-3 rounded-xl bg-mint-soft px-4 py-2.5 text-[14px] text-green-deep">{C.thanks}</p>}
      {notice === "1" && <p role="status" className="mt-3 rounded-xl bg-mint-soft px-4 py-2.5 text-[14px] text-green-deep">{C.more}</p>}
      <form action={saveEventSurvey} className="mt-4 space-y-4">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="event_id" value={eventId} />
        <fieldset>
          <legend className="sr-only">{C.title}</legend>
          <div className="flex gap-2" dir="ltr">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className={clsx("flex h-12 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-xl border border-line bg-white text-[16px] font-bold text-ink",
                "has-[:checked]:border-navy has-[:checked]:bg-navy has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy")}>
                <input type="radio" name="rating" value={n} required defaultChecked={answer?.rating === n} className="sr-only" />{n}
              </label>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-[12px] text-ink-2" dir="ltr"><span>{C.low}</span><span>{C.high}</span></div>
        </fieldset>
        <label className="block">
          <span className="label">{C.useful} <span className="font-normal text-ink-2">({C.optional})</span></span>
          <textarea name="comment" rows={2} maxLength={1000} defaultValue={answer?.comment ?? ""} className="textarea min-h-0" dir="auto" />
        </label>
        <label className="block">
          <span className="label">{C.improve} <span className="font-normal text-ink-2">({C.optional})</span></span>
          <textarea name="improve" rows={2} maxLength={1000} defaultValue={answer?.improve ?? ""} className="textarea min-h-0" dir="auto" />
        </label>
        <SubmitButton className="btn btn-primary btn-lg">{C.send}</SubmitButton>
      </form>
    </section>
  );
}
