import { Suspense, type ReactNode } from "react";
import { AppTour } from "@/components/app/AppTour";
import { OnboardingWizard } from "@/components/app/OnboardingWizard";
import { BottomBar, Sidebar, TopBar } from "@/components/shell/AppNav";
import { LiveProvider } from "@/components/shell/Live";
import { PendingMain } from "@/components/shell/PendingMain";
import { renderStamp } from "@/lib/live";
import onboarding from "@/i18n/messages/onboarding.json";
import tour from "@/i18n/messages/tour.json";
import { pagesDict } from "@/i18n/pages";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { displayName } from "@/lib/format";
import { optionIndex, savedOptions } from "@/lib/onboarding-answers";
import { pageLocale } from "@/lib/page";
import { requireMember } from "@/lib/session";

// Member area shell, ported from H/06-source-code/src/app/[locale]/app/layout.tsx.
export default async function AppLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await pageLocale(params);
  const S = shellDict[locale];
  const v = await requireMember(locale);
  // Decision 18: unread notifications plus incoming pending referral and chat requests. The badge never takes the shell down.
  const [unread, pending] = await Promise.all([
    repo.unreadCount(v.id).catch(() => 0),
    repo.pendingCounts(v.id).catch(() => ({ referrals: 0, connections: 0 })),
  ]);
  const badge = unread + pending.referrals + pending.connections;
  const base = `/${locale}/app`;
  // Onboarding (12 Nov 2026): until the questions are answered, a pop-up that cannot be closed sits over every
  // page of the member area, and the page behind it is inert (no focus, no clicks, hidden from screen readers).
  const onboard = !v.onboarded_at;
  const me = { name: displayName(v, locale), avatar: v.avatar_url, headline: v.headline, gender: v.gender };
  return (
    <>
    {onboard && (
      <Suspense fallback={null}>
      <OnboardingWizard locale={locale} C={onboarding[locale]} name={displayName(v, locale).split(" ")[0]} saved={{
        goals: [...savedOptions("goals", v.career_goals)], challenges: [...savedOptions("challenges", v.current_interests)],
        help: [...savedOptions("help", v.help_offers)],
        ownChallenge: (v.current_interests ?? []).find((s) => optionIndex("challenges", s) < 0) ?? "",
      }} />
      </Suspense>
    )}
    {/* The app tour (PLAN D91): after the questions, once by itself, and from Account > "Tour of Mashbak" */}
    {!onboard && (
      <Suspense fallback={null}>
        <AppTour auto={!v.tour_done_at} locale={locale} C={tour[locale]} S={S} base={base} />
      </Suspense>
    )}
    <div className="min-h-dvh bg-sky lg:flex" inert={onboard || undefined}>
      {/* A11Y-10: past the sidebar links straight to the page, as on the public site */}
      <a href="#main-content" className="sr-only z-50 rounded-xl bg-navy px-4 py-3 font-bold text-white focus:not-sr-only focus:fixed focus:start-3 focus:top-3">{pagesDict[locale].a11y.skip}</a>
      {/* PLAN D112: the bell follows the server once a minute while the page is open, and a new notification shows as
          a toast. Off during the welcome questions. */}
      <LiveProvider initial={badge} stamp={renderStamp()} locale={locale} href={`${base}/activity?tab=updates`} copy={S.live} off={onboard}>
      <Sidebar base={base} S={S} badge={badge} me={me} />
      <div className="min-w-0 flex-1">
        <TopBar base={base} S={S} badge={badge} me={me} />
        <main id="main-content" tabIndex={-1} className="mx-auto w-full outline-none max-w-[1080px] px-4 pb-32 pt-5 sm:px-6 lg:px-10 lg:pb-16 lg:pt-10"><PendingMain>{children}</PendingMain></main>
        <BottomBar base={base} S={S} />
      </div>
      </LiveProvider>
    </div>
    </>
  );
}
