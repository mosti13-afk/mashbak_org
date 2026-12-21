import { redirect } from "next/navigation";
import { pageLocale, type LocaleParams } from "@/lib/page";

// The way back to the Snake page after sign-in: sign-in returns only into the member area, so its link names this
// path, and a signed-in member goes on to the public game page.
export default async function SnakeAfterSignIn({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  redirect(`/${locale}/snake`);
}
