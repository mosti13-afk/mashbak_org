import guidance from "@/i18n/messages/guidance.json";
import { Mashbakni } from "@/components/app/Mashbakni";
import { MashbakniButton } from "@/components/app/MashbakniButton";
import { assistantDict, communityDict } from "@/i18n/member";
import { displayName } from "@/lib/format";
import { pageLocale, sp, type LocaleParams, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { aiMode } from "@/server/ai/client";
import { memberTitle } from "@/lib/member-titles";

// Mashbakni (docs/plans/M5.md task A1.3), ported from H/06-source-code/src/app/[locale]/app/mashbakni/page.tsx with copy
// from assistant.json and member-community.json mashbakni.*. When AI is off (no provider configured) the M3 "not switched
// on" state stays (decision 18: the bottom bar's centre button never leads to a 404).


export const generateMetadata = memberTitle((l) => communityDict[l].mashbakni.title);

export default async function MashbakniPage({ params, searchParams }: LocaleParams & { searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const v = await requireMember(locale);
  const C = communityDict[locale].mashbakni;
  if (aiMode() === "off") {
    return (
      <div className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center px-2 text-center" data-testid="mashbakni-off">
        <MashbakniButton size={88} still label={C.title} />
        <h1 className="t-h1 mt-5">{C.title}</h1>
        <p className="mt-2 text-[16px] leading-7 text-ink-2">{C.sub}</p>
        <p className="mt-5 rounded-xl bg-sand px-4 py-3 text-[14px] text-sand-ink">{C.off}</p>
      </div>
    );
  }
  const A = assistantDict[locale];
  const copy = {
    title: C.title, sub: C.sub, placeholder: A.chat.placeholder, send: A.chat.send, stop: A.chat.stop, reset: A.chat.reset,
    disclaimer: A.chat.disclaimer, hello: A.chat.hello, suggestions: A.chat.suggestions, connection: A.chat.connection, error: A.chat.error,
    states: A.states, drafts: guidance[locale].mashbakni,
    // the words the profile uses for the work preferences Mashbakni saves (PLAN D95)
    prefs: { regions: guidance[locale].next.regions, modes: t.app.jobs.modes, types: t.app.jobs.types },
  };
  return <Mashbakni locale={locale} copy={copy} firstName={displayName(v, locale).split(" ")[0] ?? ""} memberId={v.id} ask={(sp((await searchParams).q) ?? "").slice(0, 300)} />;
}
