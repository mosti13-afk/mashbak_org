import { redirect } from "next/navigation";
import { pageLocale } from "@/lib/page";

// The welcome page was where members changed their onboarding answers (11 Nov 2026). Since PLAN D92 (17 Nov 2026) the
// goals, the challenges and how the member helps are parts of the profile, so an old link opens the profile.
export default async function Welcome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await pageLocale(params);
  redirect(`/${locale}/app/profile`);
}
