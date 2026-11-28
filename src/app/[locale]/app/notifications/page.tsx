import { redirect } from "next/navigation";
import { pageLocale, type LocaleParams } from "@/lib/page";

// Decision 18: notifications are the Activity "Updates" tab.
export default async function Notifications({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  redirect(`/${locale}/app/activity?tab=updates`);
}
