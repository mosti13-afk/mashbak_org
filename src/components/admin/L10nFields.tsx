import type { L10n } from "@/i18n/config";

// Ported from H/06-source-code/src/components/admin/L10nFields.tsx. Single column on mobile, three columns from md.
/** Three inputs (ar/en/he) for one localized field. Field names: `${name}_ar` etc. */
export function L10nFields({ name, labels, value, textarea = false, required = false, rows = 3, maxLength, placeholders }: {
  name: string; labels: [string, string, string]; value?: L10n; textarea?: boolean; required?: boolean; rows?: number; maxLength?: number;
  placeholders?: L10n;
}) {
  const langs = [["ar", "rtl"], ["en", "ltr"], ["he", "rtl"]] as const;
  return (
    <div className="grid gap-3 md:grid-cols-3 [&>*]:min-w-0">
      {langs.map(([l, dir], i) => (
        <label key={l} className="block">
          <span className="label">{labels[i]}</span>
          {textarea ? (
            <textarea name={`${name}_${l}`} defaultValue={value?.[l] ?? ""} dir={dir} lang={l} rows={rows} required={required && l === "ar"} maxLength={maxLength}
              placeholder={placeholders?.[l]} className="textarea min-h-0" />
          ) : (
            <input name={`${name}_${l}`} defaultValue={value?.[l] ?? ""} dir={dir} lang={l} required={required && l === "ar"} maxLength={maxLength}
              placeholder={placeholders?.[l]} className="input" />
          )}
        </label>
      ))}
    </div>
  );
}
