import { Trash2 } from "lucide-react";
import { ConfirmButton, Dialog, SubmitButton } from "@/components/ui/client";

type Props = {
  action: (f: FormData) => Promise<void>; fields: Record<string, string | number>; label: string; title: string; body: string; cancel: string;
};

// The confirmation button lives in components/ui/client.tsx since the 16 Nov 2026 review (CON-05); re-exported here
// so Admin pages keep their import.
export { ConfirmButton };

/** Destructive action behind a confirmation dialog. Red only inside the dialog (UI-13, 16 Nov 2026: 60 red labels on a
    jobs page); `compact` is the row form, the bin icon alone with the label for screen readers. */
export function DeleteButton({ compact = false, ...p }: Props & { compact?: boolean }) {
  if (compact) {
    return (
      <Dialog trigger={<><Trash2 className="h-4 w-4" aria-hidden /><span className="sr-only">{p.label}</span></>} triggerClass="btn btn-ghost btn-icon text-ink-2" title={p.title}>
        <p className="mb-5 text-sm text-ink-2">{p.body}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <form action={p.action}>
            {Object.entries(p.fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <SubmitButton className="btn btn-danger">{p.label}</SubmitButton>
          </form>
          <form method="dialog"><button className="btn btn-outline">{p.cancel}</button></form>
        </div>
      </Dialog>
    );
  }
  return <ConfirmButton {...p} icon={<Trash2 className="h-4 w-4" aria-hidden />} triggerClass="btn btn-ghost btn-sm max-lg:h-11 text-ink-2" confirmClass="btn btn-danger" />;
}
