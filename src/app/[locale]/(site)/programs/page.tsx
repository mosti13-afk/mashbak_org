import { permanentRedirect } from "next/navigation";
import { pageLocale, type LocaleParams } from "@/lib/page";

// Names from the reference README; the kept route is /our_programs (docs/plans/M2.md decision 7).
export default async function Redirect({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  permanentRedirect(`/${locale}/our_programs`);
}
