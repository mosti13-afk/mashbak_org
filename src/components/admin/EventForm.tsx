import { EventFormGuard } from "@/components/admin/EventFormGuard";
import { Check, Field } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { KeptForm } from "@/components/ui/KeptForm";
import { EventCoverUpload } from "@/components/uploads/EventCoverUpload";
import { NewEventPhoto } from "@/components/uploads/NewEventPhoto";
import type { AdminDict } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { tr, type L10n, type Locale } from "@/i18n/config";
import type { Dict } from "@/i18n";
import { toLocalInput } from "@/lib/format";
import type { EventItem, Program } from "@/lib/types";
import { saveEvent } from "@/server/actions/admin-ops";
import guidance from "@/i18n/messages/guidance.json";

// Ported from H/06-source-code/src/components/admin/EventForm.tsx, plus the decision 5 fields (registration end,
// cancellation deadline, waitlist, reminders, program) and the cover upload (decision 9). The handoff is desktop only
// (R11): one column below sm, the reference grid from sm. Delete lives on the event page behind a dialog.
export function EventForm({ e, locale, t, A, programs, defaultDeadline, failed = false }: {
  e?: EventItem; locale: Locale; t: Dict; A: AdminDict; programs: Program[]; defaultDeadline: number;
  /** The last save was refused (?error=): the form shows again what the admin typed (KeptForm) */
  failed?: boolean;
}) {
  const F = t.admin.f;
  const G = { ...guidance[locale].eventForm, recapForm: guidance[locale].next.recap.form, recapHint: guidance[locale].next.recap.formHint };
  // The text to edit: this language's, else whichever exists (older events were written in three languages)
  const one = (v?: L10n | null) => tr(v, locale);
  const E = A.events;
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request: a new event starts in a week
  const start = e?.starts_at ?? new Date(Date.now() + 7 * 86400000).toISOString();
  const end = e?.ends_at ?? new Date(Date.parse(start) + 2 * 3600000).toISOString();
  return (
    <div className="space-y-4">
      {e?.id ? (
        <section className="card space-y-2 p-4 sm:p-6">
          <h2 className="label">{A.uploads.cover}</h2>
          <EventCoverUpload eventId={e.id} current={e.cover_url?.startsWith("/api/media/event/") ? e.cover_url : null}
            labels={{ upload: A.uploads.coverUpload, uploading: A.uploads.uploading, error: A.uploads.coverError, hint: A.uploads.coverHint }} />
        </section>
      ) : null}
      {/* KeptForm (BUG-04; audit 22 Nov 2026, AD1): a save the server refuses comes back with what the admin typed */}
      <KeptForm keep={`event-${e?.id || "new"}`} restore={failed} action={saveEvent} className="card space-y-5 p-4 sm:p-6">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={e?.id ?? ""} />
        <EventFormGuard beforeStart={E.errBeforeStart} afterStart={E.errAfterStart} />
        {/* One language (Mostafa, 12 Nov 2026): the admin writes the name, the description and the place once, in
            whatever language, and every member sees exactly that. saveEvent copies each text to the three languages. */}
        <p className="t-small">{G.hint}</p>
        <Field label={G.title}><input name="title" required maxLength={160} defaultValue={one(e?.title)} className="input" dir="auto" /></Field>
        <Field label={G.description}><textarea name="description" rows={4} maxLength={5000} defaultValue={one(e?.description)} className="textarea min-h-0" dir="auto" /></Field>
        <Field label={G.location}><input name="location" maxLength={200} defaultValue={one(e?.location)} className="input" dir="auto" /></Field>
        {/* Recap after the event (UX review 13 Nov 2026, item 31): members see it on the past event and on the home page */}
        {e?.id && (
          <Field label={G.recapForm} hint={G.recapHint}>
            <textarea name="recap" rows={3} maxLength={2000} defaultValue={e?.recap ?? ""} className="textarea min-h-0" dir="auto" data-testid="event-recap-input" />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-3 [&>*]:min-w-0">
          <Field label={F.starts}><input type="datetime-local" name="starts_at" required defaultValue={toLocalInput(start)} className="input" dir="ltr" /></Field>
          <Field label={F.ends}><input type="datetime-local" name="ends_at" required defaultValue={toLocalInput(end)} className="input" dir="ltr" /></Field>
          <Field label={F.capacity}><input type="number" name="capacity" min={1} max={5000} inputMode="numeric" defaultValue={e?.capacity ?? ""} className="input" dir="ltr" /></Field>
          <Field label={E.regEnds} hint={E.regEndsHint}>
            <input type="datetime-local" name="registration_ends_at" defaultValue={e?.registration_ends_at ? toLocalInput(e.registration_ends_at) : ""} className="input" dir="ltr" />
          </Field>
          <Field label={E.deadline}>
            <input type="number" name="cancellation_deadline_hours" required min={0} max={168} inputMode="numeric"
              defaultValue={e?.cancellation_deadline_hours ?? defaultDeadline} className="input" dir="ltr" />
          </Field>
          {/* ADM-07 (16 Nov 2026): a new event starts as a draft, so a first save of a half-written event shows nothing to members */}
          <Field label={F.status} hint={e?.id ? opsDict[locale].events.changeHint : opsDict[locale].events.draftHint}>
            <select name="status" defaultValue={e?.status ?? "draft"} className="select" data-testid="event-status">
              <option value="published">{t.admin.statuses.published}</option>
              <option value="draft">{t.admin.statuses.draft}</option>
              <option value="cancelled">{t.admin.statuses.cancelled}</option>
            </select>
          </Field>
          <Field label={E.program}>
            <select name="program_id" defaultValue={e?.program_id ?? ""} className="select">
              <option value="">{E.noProgram}</option>
              {programs.map((p) => <option key={p.id} value={p.id}>{tr(p.title, locale)}</option>)}
            </select>
          </Field>
          <Field label={F.onlineUrl} className="sm:col-span-3">
            <input name="online_url" type="url" inputMode="url" autoCapitalize="none" defaultValue={e?.online_url ?? ""} className="input" dir="ltr" placeholder="https://zoom.us/..." />
          </Field>
        </div>
        {/* The photo is uploaded, never a link (12 Nov 2026): a new event takes it with the form, an existing one has
            the upload above. The hidden field keeps the current photo when the event is saved again. */}
        <input type="hidden" name="cover_url" value={e?.cover_url ?? ""} />
        {!e?.id ? <NewEventPhoto labels={{ title: A.uploads.cover, upload: A.uploads.coverUpload, hint: A.uploads.coverHint, remove: G.removePhoto }} /> : null}
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-h-11 [&>*]:items-center">
          <Check name="is_online" label={F.online} defaultChecked={e?.is_online} />
          <Check name="members_only" label={F.membersOnly} defaultChecked={e?.members_only ?? true} />
          <Check name="waitlist_enabled" label={E.waitlist} defaultChecked={e?.waitlist_enabled ?? true} />
          <Check name="send_24h_reminder" label={E.remind24} defaultChecked={e?.send_24h_reminder ?? true} />
          <Check name="send_2h_reminder" label={E.remind2} defaultChecked={e?.send_2h_reminder ?? false} />
          <Check name="snake_game" label={E.snakeGame} defaultChecked={e?.snake_game ?? false} />
        </div>
        <SubmitButton className="btn btn-primary max-sm:w-full">{t.common.save}</SubmitButton>
      </KeptForm>
    </div>
  );
}
