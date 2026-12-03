import Link from "next/link";
import { MashbakniMark } from "@/components/app/MashbakniButton";

/** Under the recommended job (D78, Mostafa, 15 Nov 2026: "give one recommended job and say if you want more, go to
 *  Mashbakni"): one line and a button that opens Mashbakni with the question already written; the member sends it. */
export function JobsAskLine({ href, text, button }: { href: string; text: string; button: string }) {
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[20px] border border-line bg-white px-4 py-3" data-testid="jobs-ask-mashbakni">
      <p className="min-w-0 flex-1 text-[14px] leading-6 text-ink-2">{text}</p>
      <Link href={href} className="flex min-h-11 shrink-0 items-center gap-1.5 text-[14px] font-bold text-navy hover:underline">
        <MashbakniMark className="h-5 w-5" />{button}
      </Link>
    </div>
  );
}
