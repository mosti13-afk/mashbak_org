import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import Link from "next/link";
import { ChoiceGrid, ChoiceRows } from "@/components/app/Choices";
import { Chevron } from "@/components/shell/page";
import { SubmitButton } from "@/components/ui/client";
import { KeptForm } from "@/components/ui/KeptForm";
import { AvatarUpload } from "@/components/uploads/AvatarUpload";
import { cvShareShown } from "@/lib/cv-share";
import { CvUpload } from "@/components/uploads/CvUpload";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n";
import guidance from "@/i18n/messages/guidance.json";
import onboarding from "@/i18n/messages/onboarding.json";
import edit from "@/i18n/messages/profile-edit.json";
import { assistantDict, type MemberDict, type OpportunitiesDict } from "@/i18n/member";
import { displayName } from "@/lib/format";
import { JOB_FIELDS } from "@/lib/job-fields";
import { JOB_MODES, JOB_REGIONS, JOB_TYPES, prefsOf } from "@/lib/job-prefs";
import { profileOptions, splitSaved, type ChoiceQuestion } from "@/lib/profile-choices";
import { localAnswer, type ProfileSection } from "@/lib/profile-sections";
import { BIO_MAX } from "@/lib/schemas/profile";
import type { Company, Profile } from "@/lib/types";
import { JOB_SEARCH, jobSearchLabel } from "@/lib/job-search";
import { saveProfile } from "@/server/actions/profile";
import { ProfileWriter } from "./ProfileWriter";

// One part of the profile, on its own short page (PLAN D92, Mostafa 17 Nov 2026; before: one long form of every field,
// "too crowded", with a label on each field saying who sees it, "too distracting"). The page says once who sees the
// part; the form holds only that part's fields and saves only them (actions/profile.ts). Sentence answers are a list,
// one per line; short labels are an even grid; "Other" takes the member's own words. The photo and the CV upload by themselves.
// History: A13, Q22 B, Q25 B, Q26 (ported from H/06-source-code); D91 added the answers to choose and the job preferences.
// PLAN D93: five parts instead of nine, the areas of expertise, and no question about referrals, "open to" or sharing the
// phone (every member is open to both; the "open to" chips are gone from the profile).

type Opt = { value: string; label: string };
type EditCopy = (typeof edit)["ar"];

function F({ label, hint, children, error }: { label: string; hint?: string; children: ReactNode; error?: string }) {
  return (
    <label className="block min-w-0">
      <span className="label">{label}</span>
      {children}
      {error && <span className="mt-1 block text-[14px] font-bold text-danger-deep" role="alert">{error}</span>}
      {hint && <span className="hint block">{hint}</span>}
    </label>
  );
}
function Toggle({ name, label, hint, on }: { name: string; label: string; hint?: string; on: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span className="min-w-0">
        <span className="block text-[16px] text-ink">{label}</span>
        {hint && <span className="hint block">{hint}</span>}
      </span>
      <input type="checkbox" name={name} defaultChecked={on} className="peer sr-only" />
      <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-[#7d8d99] transition-colors after:absolute after:start-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-all peer-checked:bg-navy peer-checked:after:start-6 peer-focus-visible:ring-2 peer-focus-visible:ring-navy peer-focus-visible:ring-offset-2" />
    </label>
  );
}
/** The member's own words, next to the answers to choose */
function Other({ name, own, E, sep }: { name: string; own: string[]; E: EditCopy; sep: string }) {
  return (
    <label className="mt-4 block">
      <span className="label">{E.other}</span>
      <input name={`${name}_other`} defaultValue={own.join(sep)} maxLength={800} className="input" dir="auto" />
      <span className="hint block">{E.otherHint}</span>
    </label>
  );
}
/** Answers to choose, one per line (or an even grid for short labels), and "Other" */
function Answers({ q, name, labels, saved, E, sep, chips, legend, quiet, error }: { q: ChoiceQuestion; name: string; labels: string[]; saved: string[] | null | undefined; E: EditCopy; sep: string; chips?: boolean; legend: string; quiet?: boolean; error?: string }) {
  const { ticked, own } = splitSaved(q, saved);
  const options = profileOptions(q, labels).map((i) => ({ value: i, label: labels[i] }));
  const checked = new Set([...ticked].map(String));
  return (
    <fieldset className="min-w-0" data-testid={`choices-${name}`}>
      {/* `quiet`: the question's name is already on the line that opens it */}
      <legend className={chips && !quiet ? "label" : "sr-only"}>{legend}</legend>
      {error && <p className="mb-2 text-[14px] font-bold text-danger-deep" role="alert">{error}</p>}
      {chips ? <ChoiceGrid name={`${name}_opt`} options={options} checked={checked} /> : <ChoiceRows name={`${name}_opt`} options={options} checked={checked} />}
      <Other name={name} own={own} E={E} sep={sep} />
    </fieldset>
  );
}
/** A select of approved dropdown values that keeps a stored value missing from the list. */
function ListSelect({ name, value, options, testid }: { name: string; value: string | null | undefined; options: Opt[]; testid?: string }) {
  const all = value && !options.some((o) => o.value === value) ? [{ value, label: value }, ...options] : options;
  return (
    <select name={name} defaultValue={value ?? ""} className="select" data-testid={testid}>
      <option value="" />
      {all.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
/**
 * One question of a part that holds several (PLAN D93: "What I'm looking for" was four long lists on one page, the
 * overwhelm Mostafa asked to remove). A line says the question and the answer saved now, or "Add"; a tap opens it in
 * place. A native <details>: it works without JavaScript, and closed questions are still sent with the one Save.
 */
function Fold({ id, title, now, add, open, children }: { id: string; title: string; now: string; add: string; open?: boolean; children: ReactNode }) {
  return (
    // A named group: the rows inside are groups too, and their tick boxes follow ":checked" inside the nearest plain
    // "group" ancestor. As a plain group, one ticked answer in a question drew every tick box of it as ticked (found 22 Nov).
    <details open={open} className="group/fold rounded-[20px] bg-white ring-1 ring-line" data-testid={`fold-${id}`}>
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-[20px] px-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold leading-7 text-navy-ink">{title}</span>
          {now ? <span className="row-sub block truncate" dir="auto">{now}</span> : <span className="block text-[14px] font-bold text-navy">{add}</span>}
        </span>
        <ChevronDown className="h-5 w-5 shrink-0 text-ink-2 transition-transform group-open/fold:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-4 border-t border-line p-4 sm:p-5">{children}</div>
    </details>
  );
}
const Card = ({ children }: { children: ReactNode }) => <div className="space-y-4 rounded-[20px] bg-white p-4 ring-1 ring-line sm:p-5">{children}</div>;

export function ProfileSectionForm({ section, v, locale, t, M, O, companies, sectors, cities, error }: {
  section: ProfileSection; v: Profile; locale: Locale; t: Dict; M: MemberDict; O: OpportunitiesDict;
  companies: Pick<Company, "id" | "name" | "name_ar" | "name_he">[]; sectors: Opt[]; cities: Opt[]; error?: string;
}) {
  const P = t.app.profile;
  const NX = guidance[locale].next;
  const G = O.profile;
  const E = edit[locale];
  const OB = onboarding[locale];
  const JF = guidance[locale].find.jobFields;
  // Work preferences (PLAN D95): the labels the Jobs page already uses for regions, work modes and employment types
  const RG = NX.regions;
  const JP = prefsOf(v);
  const sep = locale === "ar" ? "، " : ", ";
  const err = (field: string, label: string) => (error === field ? G.error.replace("{field}", label) : undefined);
  const title = E.sections[section];
  // After a save that was refused, the questions come back open: what the member typed is restored inside them, and a
  // closed line would still show the older saved answer (review 22 Nov)
  const refused = !!error;
  /** The answers saved now, in the reader's language, for the line of a question */
  const said = (q: "goals" | "challenges" | "interests", a: string[] | null | undefined) => (a ?? []).map((x) => localAnswer(q, x, locale)).filter(Boolean).join(sep);

  const cvLabels = {
    title: M.profile.cvFile, hint: M.profile.cvFileHint, upload: G.cvUpload, replace: M.profile.cvReplace,
    remove: M.profile.cvRemove, view: G.cvView, uploading: G.uploading, error: G.cvError,
  };

  return (
    // KeptForm (BUG-04): a save refused for one field comes back with everything else the member typed
    <KeptForm keep={`profile-${section}`} restore={!!error} action={saveProfile} id="edit" className="pb-28 lg:pb-0" data-testid={`profile-part-${section}`}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="section" value={section} />
      {error === "form" && <p className="mb-3 rounded-xl bg-danger-soft px-4 py-3 text-[14px] text-danger-deep" role="alert">{E.failed}</p>}

      {/* Name and work (PLAN D93): who the member is at a glance, in one part */}
      {section === "basics" && (
        <div className="space-y-4">
          <Card>
            <AvatarUpload current={v.avatar_url} name={displayName(v, locale)} gender={v.gender} labels={{ change: G.photoChange, remove: G.photoRemove, uploading: G.uploading, error: G.photoError, crop: guidance[locale].photo }} />
            <div className="grid gap-4 sm:grid-cols-2">
              <F label={P.nameAr} error={err("full_name_ar", P.nameAr)}><input name="full_name_ar" defaultValue={v.full_name_ar} maxLength={120} autoComplete="name" className="input" dir="rtl" /></F>
              <F label={P.nameEn} error={err("full_name_en", P.nameEn)}><input name="full_name_en" defaultValue={v.full_name_en} maxLength={120} autoComplete="name" className="input" dir="ltr" /></F>
            </div>
          </Card>
          <Card>
            <F label={t.common.headline} error={err("headline", t.common.headline)}><input name="headline" defaultValue={v.headline ?? ""} maxLength={80} autoComplete="organization-title" className="input" dir="auto" /></F>
            <F label={M.profile.company} hint={M.profile.companyHint} error={err("company", M.profile.company)}>
              <input name="company" list="mb-companies" defaultValue={v.company ?? ""} maxLength={120} className="input" dir="auto" autoComplete="off" />
              <datalist id="mb-companies">{companies.map((c) => <option key={c.id} value={c.name}>{[c.name_ar, c.name_he].filter(Boolean).join(" · ")}</option>)}</datalist>
            </F>
            {/* Up to three fields of work (PLAN D107, D125; Mostafa 2 and 21 Dec 2026): the second and third are optional
                and from the same list; one hint under the three */}
            <div>
              <div className="grid gap-4 sm:grid-cols-3">
                <F label={t.common.sector}><ListSelect name="sector" value={v.sector} options={sectors} /></F>
                <F label={E.sector2}><ListSelect name="sector_2" value={v.sector_2} options={sectors} testid="sector-2" /></F>
                <F label={E.sector3}><ListSelect name="sector_3" value={v.sector_3} options={sectors} testid="sector-3" /></F>
              </div>
              <span className="hint block">{E.sector2Hint}</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <F label={t.common.city}><ListSelect name="city" value={v.city} options={cities} /></F>
              <F label={t.common.years} error={err("years_experience", t.common.years)}>
                <input name="years_experience" type="number" inputMode="numeric" min={0} max={60} defaultValue={v.years_experience ?? ""} className="input" dir="ltr" />
              </F>
            </div>
            <F label={t.common.linkedin} error={err("linkedin_url", t.common.linkedin)}>
              <input name="linkedin_url" type="url" inputMode="url" defaultValue={v.linkedin_url ?? ""} maxLength={300} className="input" dir="ltr" placeholder="https://linkedin.com/in/" />
            </F>
          </Card>
        </div>
      )}

      {section === "about" && (
        <Card>
          {/* The profile writer reads the role, company, field and years: they come along hidden and are never saved
              from here. A headline the writer suggested and the member took is saved through writer_headline, so a
              plain save of this part cannot change the headline (review 17 Nov 2026). */}
          <input type="hidden" name="headline" defaultValue={v.headline ?? ""} />
          <input type="hidden" name="writer_headline" defaultValue="" />
          <input type="hidden" name="company" defaultValue={v.company ?? ""} />
          <input type="hidden" name="sector" defaultValue={v.sector ?? ""} />
          <input type="hidden" name="years_experience" defaultValue={v.years_experience ?? ""} />
          <ProfileWriter locale={locale} copy={assistantDict[locale].writer} />
          <F label={P.bio} error={err("bio", P.bio)}><textarea name="bio" rows={5} maxLength={BIO_MAX} defaultValue={v.bio ?? ""} className="textarea" dir="auto" /></F>
          {/* Areas of expertise (PLAN D93, Mostafa 22 Nov 2026): what sets the member apart inside the profession, e.g.
              an accountant who specialises in renewable energy. Short tags in the member's own words, on the profile. */}
          <F label={E.expertise} hint={E.expertiseHint}>
            <input name="expertise" defaultValue={(v.expertise ?? []).join(sep)} maxLength={500} placeholder={E.expertisePh} className="input" dir="auto" data-testid="expertise-input" />
          </F>
        </Card>
      )}

      {section === "help" && (
        <div className="space-y-4">
          <Card><Answers q="help" name="help" labels={OB.help.options} saved={v.help_offers} E={E} sep={sep} legend={title} /></Card>
          <Card>
            {/* Mentors are approved by an admin (Mostafa, 13 Nov 2026): an approved mentor can turn it off; anyone else asks */}
            <input type="hidden" name="mentor_shown" value={v.open_to_mentoring ? "approved" : "request"} />
            {v.open_to_mentoring
              ? <Toggle name="open_to_mentoring" label={NX.mentor.approved} hint={NX.mentor.approvedHint} on />
              : <Toggle name="mentor_request" label={NX.mentor.request} hint={v.mentor_requested_at ? NX.mentor.pending : NX.mentor.requestHint} on={!!v.mentor_requested_at} />}
          </Card>
        </div>
      )}

      {/* What I'm looking for (PLAN D93): goals, challenges, the work wanted and interests in one private part, each
          question on one line that opens in place */}
      {section === "looking" && (
        <div className="space-y-3">
          {/* "I'm looking for a mentor" (PLAN D108, Mostafa 2 Dec 2026): private; the team sees who asked */}
          <Card><div data-testid="mentee-request"><Toggle name="mentee_request" label={NX.mentee.request} hint={NX.mentee.hint} on={!!v.mentee_requested_at} /></div></Card>
          <Fold id="goals" title={E.goals} now={said("goals", v.career_goals)} add={E.add} open={refused}>
            <Answers q="goals" name="goals" labels={OB.goals.options} saved={v.career_goals} E={E} sep={sep} legend={E.goals} quiet />
          </Fold>
          <Fold id="challenges" title={E.challenges} now={said("challenges", v.current_interests)} add={E.add} open={refused}>
            <Answers q="challenges" name="challenges" labels={OB.challenges.options} saved={v.current_interests} E={E} sep={sep} legend={E.challenges} quiet />
          </Fold>
          <Fold id="jobs" title={E.jobs} add={E.add} open={refused} now={[
            v.job_search ? `${NX.jobSearch.label}: ${jobSearchLabel(NX.jobSearch.options, v.job_search)}` : "",
            ...(v.job_fields ?? []).map((k) => (JF as Record<string, string>)[k] ?? k), ...(v.job_roles ?? []),
            ...JP.job_regions.map((k) => RG[k]), ...JP.job_modes.map((k) => t.app.jobs.modes[k]), ...JP.job_types.map((k) => t.app.jobs.types[k]),
            JP.job_manage ? `${E.jobManage}: ${E.jobManageOptions[JP.job_manage === "yes" ? 0 : 1]}` : "",
          ].filter(Boolean).join(sep)}>
            <fieldset data-testid="job-search">
              <legend className="label">{NX.jobSearch.q}</legend>
              <ChoiceRows name="job_search" type="radio" className="grid gap-2 sm:grid-cols-3" options={JOB_SEARCH.map((k, i) => ({ value: k, label: NX.jobSearch.options[i] }))} checked={new Set(v.job_search ? [v.job_search] : [])} />
            </fieldset>
            <fieldset className="min-w-0" data-testid="choices-job-fields">
              <legend className="label">{E.jobFields}</legend>
              <p className="hint -mt-1 mb-3">{E.jobFieldsHint}</p>
              <ChoiceGrid name="job_fields" options={JOB_FIELDS.map((k) => ({ value: k, label: JF[k] }))} checked={new Set(v.job_fields ?? [])} />
            </fieldset>
            <F label={E.jobRoles} hint={E.jobRolesHint}>
              <input name="job_roles" defaultValue={(v.job_roles ?? []).join(sep)} maxLength={300} placeholder={E.jobRolesPh} className="input" dir="auto" data-testid="job-roles" />
            </F>
            {/* Work preferences (PLAN D95, Mostafa 22 Nov 2026: "I want something in the north, hybrid, full time"):
                four short questions; an empty one means anything suits. Mashbakni saves them too when the member says
                them in the chat, and the job suggestions leave out what they rule out. */}
            <p className="hint" data-testid="job-prefs-hint">{E.jobPrefsHint}</p>
            <fieldset className="min-w-0" data-testid="choices-job-regions">
              <legend className="label">{E.jobRegions}</legend>
              <ChoiceGrid name="job_regions" options={JOB_REGIONS.map((k) => ({ value: k, label: RG[k] }))} checked={new Set(JP.job_regions)} />
            </fieldset>
            <fieldset className="min-w-0" data-testid="choices-job-modes">
              <legend className="label">{E.jobModes}</legend>
              <ChoiceGrid name="job_modes" options={JOB_MODES.map((k) => ({ value: k, label: t.app.jobs.modes[k] }))} checked={new Set(JP.job_modes)} />
            </fieldset>
            <fieldset className="min-w-0" data-testid="choices-job-types">
              <legend className="label">{E.jobTypes}</legend>
              <ChoiceGrid name="job_types" options={JOB_TYPES.map((k) => ({ value: k, label: t.app.jobs.types[k] }))} checked={new Set(JP.job_types)} />
            </fieldset>
            <fieldset data-testid="job-manage">
              <legend className="label">{E.jobManage}</legend>
              <ChoiceRows name="job_manage" type="radio" className="grid gap-2 sm:grid-cols-3" options={(["yes", "no", "any"] as const).map((k, i) => ({ value: k, label: E.jobManageOptions[i] }))} checked={new Set([JP.job_manage ?? "any"])} />
            </fieldset>
          </Fold>
          <Fold id="interests" title={E.interests} now={said("interests", v.interests)} add={E.add} open={refused}>
            <Answers q="interests" name="interests" labels={E.interestOptions} saved={v.interests} E={E} sep={sep} chips legend={E.interests} quiet />
          </Fold>
        </div>
      )}

      {/* CV and phone (PLAN D93). The CV uploads by itself; Save is for the phone and the Mashbakni choice. Nobody is
          asked whether to share the phone any more: it reaches a member only after an accepted chat, for everyone. */}
      {section === "contact" && (
        <div className="space-y-4">
          <Card><CvUpload hasFile={!!v.cv_file} labels={cvLabels} /></Card>
          {/* PLAN D118: the one-time CV consent, changed here at any time (Home asks it once) */}
          <Card>
            <input type="hidden" name="cv_share_shown" value="1" />
            <input type="hidden" name="cv_share_was" value={cvShareShown(v.cv_share)} />
            <div data-testid="cv-share-switch"><Toggle name="cv_share" label={M.profile.cvShare} hint={M.profile.cvShareHint} on={v.cv_share === true} /></div>
          </Card>
          <Card>
            {/* Verification lives on the notifications page; a changed number clears phone_verified_at and phone_verified_via in the database */}
            <F label={t.common.phone} hint={P.phoneHint} error={err("phone", t.common.phone)}>
              <input name="phone" type="tel" inputMode="tel" autoComplete="tel" pattern="[+0-9 \(\)\-]{9,20}" defaultValue={v.phone ?? ""} className="input" dir="ltr" />
            </F>
          </Card>
          <Card><Toggle name="ai_opt_out" label={M.profile.noSuggest} hint={M.profile.noSuggestHint} on={!!v.ai_opt_out} /></Card>
          <Link href={`/${locale}/app/account/notifications`} className="row rounded-[20px] bg-white ring-1 ring-line">
            <span className="min-w-0 flex-1"><span className="row-title">{G.notify}</span></span><Chevron />
          </Link>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:static lg:mt-6 lg:border-0 lg:bg-transparent lg:p-0">
        <SubmitButton className="btn btn-primary btn-lg w-full lg:w-auto">{G.save}</SubmitButton>
      </div>
    </KeptForm>
  );
}
