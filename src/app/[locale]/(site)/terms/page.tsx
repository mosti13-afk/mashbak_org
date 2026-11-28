import { Mail } from "lucide-react";
import { LegalPage } from "@/components/site/LegalPage";
import { pagesDict } from "@/i18n/pages";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { staticPageMetadata } from "@/lib/seo";
import { contact } from "@/lib/settings";

// Terms of use (security review 16 Nov 2026, SEC-08; published 28 Nov 2026 at Mostafa's request): who runs Mashbak,
// who may join, acceptable use, what members post and who sees it, no guarantee of jobs or referrals, Mashbakni,
// suspension and deletion, liability, Israeli law. Same layout as /policy; the text lives in site-pages.json terms.

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "terms", "/terms");
}

export default async function Terms({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const t = siteDict[locale].policy;
  const T = pagesDict[locale].terms;
  const email = contact(await repo.getSettings()).email || "info@mashbak.org";
  return (
    <LegalPage locale={locale} title={T.title} sub={T.sub} updated={T.lastUpdated} sections={T.sections}>
      <aside className="rounded-[24px] bg-navy-deep p-6 text-white" data-testid="terms-contact">
        <h2 className="text-[20px] font-bold">{t.question}</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href={`mailto:${email}`} className="inline-flex min-h-11 min-w-0 items-center gap-2 break-all rounded-[12px] bg-white/10 px-4 py-2" dir="ltr"><Mail className="h-4 w-4 shrink-0" aria-hidden />{email}</a>
        </div>
      </aside>
    </LegalPage>
  );
}
