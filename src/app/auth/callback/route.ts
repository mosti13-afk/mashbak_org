import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { homeFor } from "@/server/auth/finish";
import { signInWithIdentity } from "@/server/auth/identity";
import { exchangeLinkedinCode, LINKEDIN_COOKIE, linkedinEnabled, linkedinRedirectUri, verifyLinkedinIdToken } from "@/server/auth/linkedin";
import { safeEqual } from "@/server/auth/oidc";
import { createSession } from "@/server/auth/session";

// LinkedIn callback (docs/plans/M2.md decision 3): state check, code exchange, ID token check, then the same
// identity rules as Google (decision 4). A provider failure lands on the login page with ?error=oauth; the sign-in
// gate's own answers keep their name (notfound, suspended, or pending for an application still under review).
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const jar = await cookies();
  const [state = "", nonce = "", l = ""] = (jar.get(LINKEDIN_COOKIE)?.value ?? "").split(".");
  const locale: Locale = isLocale(l) ? l : defaultLocale;
  jar.delete({ name: LINKEDIN_COOKIE, path: "/auth" });
  const fail: (error?: string) => never = (error = "oauth") => redirect(`/${locale}/login?error=${error}`);

  if (q.get("provider") !== "linkedin" || !linkedinEnabled()) fail();
  const code = q.get("code");
  if (!code || !state || !nonce || !safeEqual(q.get("state") ?? "", state)) fail();
  const redirectUri = linkedinRedirectUri();
  const token = await exchangeLinkedinCode(code, redirectUri);
  const id = token ? await verifyLinkedinIdToken(token, { clientId: process.env.LINKEDIN_CLIENT_ID ?? "", nonce }) : null;
  if (!id) fail();
  const result = await signInWithIdentity("linkedin", id.sub, id.email);
  if (typeof result === "string") fail(result);
  await createSession(result.userId);
  redirect(`/${locale}/${await homeFor(result.userId)}`);
}
