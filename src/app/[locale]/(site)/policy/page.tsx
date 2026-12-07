import { Mail, Phone } from "lucide-react";
import { LegalPage } from "@/components/site/LegalPage";
import { pagesDict } from "@/i18n/pages";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { staticPageMetadata } from "@/lib/seo";
import { contact } from "@/lib/settings";

// P9, Q30: the reference policy (H/06-source-code/src/app/[locale]/(site)/policy/page.tsx) moved to site-pages.json
// and updated for V2 processors, Mashbakni, CV and photo visibility, phone sharing, retention and cookies. Version 2.1 (7 Dec
// 2026) follows Co-Impact's policy for Amendment 13 (controller, voluntary giving, retention, location, rights).

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "policy", "/policy");
}

export default async function Policy({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const t = siteDict[locale].policy;
  const P = pagesDict[locale].policy;
  const c = contact(await repo.getSettings());
  const email = c.email || "info@mashbak.org";
  return (
    <LegalPage locale={locale} title={t.title} sub={t.sub} updated={P.lastUpdated} note={P.version} sections={P.sections} small>
      <aside className="rounded-[24px] bg-navy-deep p-6 text-white">
        <h2 className="text-[20px] font-bold">{t.question}</h2>
        <p className="mt-1 text-white/75">{t.questionSub}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href={`mailto:${email}`} className="inline-flex min-h-11 min-w-0 items-center gap-2 break-all rounded-xl bg-white/10 px-4 py-2" dir="ltr"><Mail className="h-4 w-4 shrink-0" aria-hidden />{email}</a>
          {c.phoneNumber && <a href={`tel:${c.phoneNumber}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/10 px-4 py-2" dir="ltr"><Phone className="h-4 w-4" aria-hidden />{c.phoneNumber}</a>}
        </div>
      </aside>
    </LegalPage>
  );
}
