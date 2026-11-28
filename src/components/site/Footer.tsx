import { Mail, Phone } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n";
import { pagesDict } from "@/i18n/pages";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { contact } from "@/lib/settings";
import { COIMPACT_URL, CoImpactLogo, Logo } from "../ui";
import { SocialRow } from "./Social";

export async function Footer({ locale }: { locale: Locale }) {
  const s = siteDict[locale];
  const c = contact(await repo.getSettings());
  const b = `/${locale}`;
  const links = [[`${b}/our_programs`, s.nav.programs], [`${b}/events`, s.nav.events], [`${b}/about`, s.footer.aboutLink], [`${b}/faq`, s.faq.badge], [`${b}/contact`, s.nav.contact], [`${b}/policy`, s.footer.policy], [`${b}/terms`, pagesDict[locale].footer.terms], [`${b}/accessibility`, pagesDict[locale].footer.accessibility]];
  return (
    <footer className="bg-navy-deep text-white">
      <div className="container-x grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr] md:py-16">
        <div className="max-w-sm">
          {/* Mashbak is a Co-Impact community: the one place the Co-Impact logo shows on every public page */}
          <div className="flex items-center gap-4">
            <Logo white lazy height={56} />
            <span className="h-9 w-px bg-white/20" aria-hidden />
            <a href={COIMPACT_URL} target="_blank" rel="noreferrer" data-testid="footer-coimpact" aria-label={s.footer.endorsement} className="inline-flex min-h-11 items-center opacity-85 hover:opacity-100">
              <CoImpactLogo white height={26} />
            </a>
          </div>
          <p className="mt-5 text-[16px] leading-7 text-white/75">{s.footer.desc}</p>
          <SocialRow c={c} className="mt-5 text-white" />
        </div>
        <ul className="grid grid-cols-2 content-start gap-x-6 gap-y-0 text-[16px]">
          {links.map(([h, l]) => <li key={h}><Link href={h} className="inline-flex min-h-11 items-center text-white/80 hover:text-mint">{l}</Link></li>)}
        </ul>
        <div className="min-w-0">
          {c.phoneNumber && <a href={`tel:${c.phoneNumber}`} className="flex min-h-11 items-center gap-3 text-white/85 hover:text-white"><Phone className="h-4 w-4 text-mint" /><span dir="ltr">{c.phoneNumber}</span></a>}
          {c.email && <a href={`mailto:${c.email}`} className="flex min-h-11 min-w-0 items-center gap-3 text-white/85 hover:text-white"><Mail className="h-4 w-4 shrink-0 text-mint" /><span className="break-all" dir="ltr">{c.email}</span></a>}
        </div>
      </div>
      {/* the rule sits inside the gutters so it lines up with the columns above */}
      <div className="container-x">
        <p className="border-t border-white/10 py-5 pb-[calc(20px+env(safe-area-inset-bottom)+72px)] text-center text-[14px] text-white/60 md:pb-5">
          © {new Date().getFullYear()} {s.footer.rights}
        </p>
      </div>
    </footer>
  );
}
