import { Field } from "@/components/ui";

/** URL text input with a small preview of the current image. */
export function UrlField({ name, label, value }: { name: string; label: string; value?: string | null }) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input name={name} type="text" inputMode="url" defaultValue={value ?? ""} className="input min-w-0" dir="ltr" placeholder="/media/..." autoCapitalize="none" />
        {value && (value.startsWith("/") || value.startsWith("https://")) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-line object-cover" />
        ) : null}
      </div>
    </Field>
  );
}
