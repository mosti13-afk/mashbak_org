import { Mail, Phone } from "lucide-react";
import { LegalPage } from "@/components/site/LegalPage";
import { pagesDict } from "@/i18n/pages";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { staticPageMetadata } from "@/lib/seo";

// P10, Q30, decision 19: accessibility statement (IS 5568, WCAG 2.1 AA). New page, layout of /policy. Needs Mostafa's approval.
const COORDINATOR_EMAIL = "m.bakri@co-impact.org.il";
const GENERAL_EMAIL = "info@mashbak.org";
const PHONE = "+972504411004";
const PHONE_DISPLAY = "+972 50 441 1004";

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "accessibility", "/accessibility");
}

export default async function Accessibility({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const A = pagesDict[locale].accessibility;
  const link = "inline-flex min-h-11 min-w-0 items-center gap-2 break-all rounded-[12px] bg-white/10 px-4 py-2";
  return (
    <LegalPage locale={locale} title={A.title} sub={A.sub} updated={A.lastUpdated} sections={A.sections}>
      <aside className="rounded-[24px] bg-navy-deep p-6 text-white" data-testid="a11y-contact">
        <h2 className="text-[20px] font-bold">{A.coordinatorTitle}</h2>
        <p className="mt-1 text-white/75">{A.coordinatorName}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href={`mailto:${COORDINATOR_EMAIL}`} className={link} dir="ltr"><Mail className="h-4 w-4 shrink-0" aria-hidden />{COORDINATOR_EMAIL}</a>
        </div>
        <h3 className="mt-6 font-bold">{A.generalContact}</h3>
        <div className="mt-3 flex flex-wrap gap-3">
          <a href={`mailto:${GENERAL_EMAIL}`} className={link} dir="ltr"><Mail className="h-4 w-4 shrink-0" aria-hidden />{GENERAL_EMAIL}</a>
          <a href={`tel:${PHONE}`} className={link} dir="ltr"><Phone className="h-4 w-4 shrink-0" aria-hidden />{PHONE_DISPLAY}</a>
        </div>
      </aside>
    </LegalPage>
  );
}
