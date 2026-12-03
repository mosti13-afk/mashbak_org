import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { ConfirmButton } from "@/components/admin/DeleteButton";
import { L10nFields } from "@/components/admin/L10nFields";
import { Field, Notice, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { adminDict } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import type { L10n } from "@/i18n/config";
import { adminTitle } from "@/lib/admin-meta";
import { repo } from "@/lib/data";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { HERO_FACTS_DEFAULT, NUMBER_SETTING_KEYS, SETTING_KEYS, settingsLayout } from "@/lib/schemas/settings";
import { requireAdmin } from "@/lib/session";
import { resetSetting, saveSettingJson } from "@/server/actions/admin";
import { defaultSettings } from "@/server/seed/content";

export const generateMetadata = adminTitle((t) => t.admin.nav.settings);

// Admin site settings (D11, D4), ported from H/06-source-code/src/app/[locale]/admin/settings/page.tsx. One card per key
// (anchor #KEY); HERO_FACTS with small inputs (decision 13), the other text sections as JSON validated per section
// (decision 18). Review 16 Nov 2026 (UI-02, ADM-12): grouped by where they show on the site, named in the page language
// with the key as a small hint, whole numbers as a number field, and the keys the site never reads hidden.
export default async function AdminSettings({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const L = adminDict[locale].settings;
  const O = opsDict[locale].settings;
  const names = O.labels as Record<string, string>;
  const settings = await repo.getSettings();
  const defaults: Record<string, unknown> = { HERO_FACTS: HERO_FACTS_DEFAULT, ...defaultSettings };
  const layout = settingsLayout([...SETTING_KEYS, ...Object.keys(defaults), ...Object.keys(settings)]);
  const active = sp(q.key);
  const error = sp(q.error);
  const issues = (sp(q.issues) ?? "").split("\n").filter(Boolean).slice(0, 10);
  const hidden = (k: string) => <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="key" value={k} /></>;

  const errorFor = (k: string) =>
    active === k && error ? (
      <Notice tone="red">
        <span className="block">{error === "json" ? L.bad : L.invalid}</span>
        {issues.length > 0 && <ul className="mt-1 list-disc ps-5 font-mono text-[12px] font-normal" dir="ltr">{issues.map((i) => <li key={i} className="break-words">{i}</li>)}</ul>}
      </Notice>
    ) : null;

  const jsonForm = (k: string, val: unknown) => (
    <form action={saveSettingJson} className="space-y-3">
      {hidden(k)}
      <label className="block">
        <span className="sr-only">{names[k] ?? k}</span>
        <textarea name="value" defaultValue={JSON.stringify(val, null, 2)} rows={Math.min(28, JSON.stringify(val, null, 2).split("\n").length + 1)}
          className="textarea font-mono text-[16px] leading-5 lg:text-[12px]" dir="ltr" spellCheck={false} autoCapitalize="none" autoCorrect="off" />
      </label>
      <SubmitButton className="btn btn-primary btn-sm max-lg:h-11">{L.save}</SubmitButton>
    </form>
  );

  const numberForm = (k: string, val: unknown) => (
    <form action={saveSettingJson} className="flex flex-wrap items-end gap-3">
      {hidden(k)}
      <Field label={names[k] ?? k} className="w-40">
        <input name="value" type="number" required min={0} max={365} inputMode="numeric" defaultValue={typeof val === "number" ? val : ""} className="input" dir="ltr" />
      </Field>
      <SubmitButton className="btn btn-primary btn-sm max-lg:h-11">{L.save}</SubmitButton>
    </form>
  );

  // D116 (UI-31): an on/off setting is a switch, not a JSON "true" to type
  const switchForm = (k: string, val: unknown) => (
    <form action={saveSettingJson} className="flex flex-wrap items-end gap-3">
      {hidden(k)}
      <Field label={names[k] ?? k} className="w-48">
        <select name="value" defaultValue={val === true ? "true" : "false"} className="select" data-testid={`setting-switch-${k}`}>
          <option value="true">{O.switchOn}</option>
          <option value="false">{O.switchOff}</option>
        </select>
      </Field>
      <SubmitButton className="btn btn-primary btn-sm max-lg:h-11">{L.save}</SubmitButton>
    </form>
  );

  const card = (k: string, form: ReactNode) => {
    const val = settings[k] ?? defaults[k];
    const changed = k in settings && JSON.stringify(settings[k]) !== JSON.stringify(defaults[k]);
    return (
      <details key={k} id={k} open={active === k} className="scroll-mt-24 overflow-hidden" data-testid="setting-row">
        <summary className="row cursor-pointer list-none">
          <span className="min-w-0 flex-1">
            <span className="row-title block whitespace-normal">{names[k] ?? k}</span>
            {/* D116 (UI-31): the internal key only for a setting with no name in the page's language */}
            {!names[k] && <span className="hint bidi block font-mono" dir="ltr">{k}</span>}
          </span>
          {changed && <span className="badge badge-mint">{L.custom}</span>}
        </summary>
        <div className="space-y-3 border-t border-line p-4">
          {errorFor(k)}
          {form ?? (NUMBER_SETTING_KEYS.includes(k) ? numberForm(k, val) : typeof val === "boolean" ? switchForm(k, val) : jsonForm(k, val))}
          {changed && Object.hasOwn(defaultSettings, k) && (
            <ConfirmButton action={resetSetting} fields={{ locale, key: k }} label={L.reset} title={`${L.reset}: ${names[k] ?? k}`} body={k} cancel={t.common.cancel}
              icon={<RotateCcw className="h-4 w-4" aria-hidden />} />
          )}
        </div>
      </details>
    );
  };

  const facts = (settings.HERO_FACTS ?? HERO_FACTS_DEFAULT) as { members?: L10n; companies?: L10n; since?: string };
  const heroFacts = (
    <form action={saveSettingJson} className="space-y-3">
      {hidden("HERO_FACTS")}
      <p className="text-[12px] leading-5 text-ink-2">{L.heroFactsHint}</p>
      <L10nFields name="members" labels={[`${L.factMembers} (AR)`, "EN", "HE"]} value={facts.members} required maxLength={20} />
      <L10nFields name="companies" labels={[`${L.factCompanies} (AR)`, "EN", "HE"]} value={facts.companies} required maxLength={20} />
      <Field label={L.factSince} className="w-40">
        <input name="since" defaultValue={facts.since ?? ""} required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} className="input" dir="ltr" />
      </Field>
      <SubmitButton className="btn btn-primary btn-sm max-lg:h-11">{L.save}</SubmitButton>
    </form>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t.admin.nav.settings} sub={L.intro} />
      {sp(q.saved) && <Notice>{L.saved}</Notice>}
      {error && !active && <Notice tone="red">{L.invalid}</Notice>}
      {layout.map(({ group, keys }, i) => (
        <section key={group} aria-labelledby={`settings-${group}`} data-testid={`settings-${group}`}>
          <h2 id={`settings-${group}`} className={`list-label ${i === 0 ? "mt-0" : ""}`}>{O.groups[group]}</h2>
          <div className="list">{keys.map((k) => card(k, k === "HERO_FACTS" ? heroFacts : null))}</div>
        </section>
      ))}
    </div>
  );
}
