"use client";

import { useActionState, useState } from "react";
import { Notice } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { CountedTextarea } from "@/components/ui/CountedTextarea";
import type { Locale } from "@/i18n/config";
import type { EngagementDict, MemberDict } from "@/i18n/member";
import type { AskFormState } from "@/lib/schemas/asks";
import { createAsk } from "@/server/actions/asks";

/* New help request (M6; docs/plans/M4.md task A1.2), ported from H/06-source-code/src/app/[locale]/app/asks/new/page.tsx.
   Since 15 Nov 2026 (PLAN D69) a post is always a request for help: the "offer" kind is no longer offered.
   Review A4: createAsk runs through useActionState and returns the member's text with an error, so nothing typed is
   lost; the form is keyed by the failed-submit count and remounts with those values.
   Review 16 Nov 2026 (UX-18): no tags field. The title and the details already feed the matching; the tags travel in a
   hidden field only when the form is opened from a group page (`tags`, the closed group's tag). */
type Props = { locale: Locale; A: MemberDict["asks"]; E: EngagementDict["asks"]; kind: "ask" | "offer"; title: string; tags?: string };

export function AskForm(props: Props) {
  const [state, action] = useActionState(createAsk, { error: null, values: null, n: 0 } satisfies AskFormState);
  const v = state.values ?? { kind: props.kind, title: props.title, body: "", tags: props.tags ?? "" };
  return (
    <>
      {state.error && <Notice tone="red">{props.E.error[state.error]}</Notice>}
      <Fields key={state.n} {...props} action={action} values={v} />
    </>
  );
}

function Fields({ locale, A, action, values }: Props & { action: (f: FormData) => void; values: NonNullable<AskFormState["values"]> }) {
  const [title, setTitle] = useState(values.title);
  const n = title.trim().length;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      {/* Help requests only (Mostafa, 15 Nov 2026: members did not understand "I need / I can"): no kind to choose */}
      <input type="hidden" name="kind" value="ask" />
      <div className="space-y-4 rounded-[20px] bg-white p-4 ring-1 ring-line sm:p-5">
        <label className="block">
          <span className="label">{A.formTitleAsk}</span>
          <input name="title" required minLength={5} maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder={A.titlePh} className="input" dir="auto" autoComplete="off" />
          <span className={`mt-1 flex justify-end text-[12px] ${n > 0 && n < 5 ? "text-danger-deep" : "text-ink-2"}`} aria-hidden>
            <span dir="ltr">{n}/140</span>
          </span>
        </label>
        <CountedTextarea name="body" defaultValue={values.body} min={0} max={3000} rows={5} placeholder={A.bodyPh} aria-label={A.bodyPh} dir="auto" />
        {values.tags && <input type="hidden" name="tags" value={values.tags} />}
      </div>
      <SubmitButton className="btn btn-primary btn-lg w-full">{A.publish}</SubmitButton>
    </form>
  );
}
