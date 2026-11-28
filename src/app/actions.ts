"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { randomBytes } from "node:crypto";
import { DEMO_LOGIN, GOOGLE_CLIENT_ID } from "@/lib/env";
import { LOGIN_EMAIL_COOKIE, requestLoginCode, verifyLoginCode as checkLoginCode, type RequestCodeResult } from "@/server/auth/codes";
import { homeFor } from "@/server/auth/finish";
import { LOGIN_PHONE_COOKIE, requestPhoneLoginCode, verifyPhoneLoginCode as checkPhoneLoginCode, type RequestPhoneCodeResult } from "@/server/auth/phone-login";
import { GOOGLE_NONCE_COOKIE, verifyGoogleIdToken } from "@/server/auth/google";
import { signInWithIdentity } from "@/server/auth/identity";
import { hit } from "@/server/auth/rate-limit";
import { createSession, destroySession } from "@/server/auth/session";
import { sessionCookieOptions } from "@/server/auth/token";
import { clientIp } from "@/server/request";
import { DEMO_ADMIN_ID, DEMO_MEMBER_ID } from "@/server/seed/demo";
import { safeNext } from "@/server/actions/back";

// Server actions, ported from H/06-source-code/src/app/actions.ts. M1 holds the auth part; later milestones add the rest.

// ---------- helpers ----------
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(str(f, "locale"));
/** R23: the `next` return path (member or admin area of this locale only, validated after normalisation), or null. */
const nextOf = (f: FormData, locale: Locale) => safeNext(str(f, "next"), locale);
/** `&next=...` to keep the return path on the login page across steps and errors. */
const keepNext = (n: string | null) => (n ? `&next=${encodeURIComponent(n)}` : "");
/** After sign-in: the return path when there is one, else the role's home. A member sent to an admin path is
 * redirected to /app by requireAdmin. */
const landing = async (locale: Locale, userId: string, n: string | null) => n ?? `/${locale}/${await homeFor(userId)}`;

// ---------- auth (docs/specs/03-auth.md) ----------
const EmailField = z.email().max(254);
const CodeField = z.string().regex(/^\d{6}$/);
/** The code as typed: Arabic-Indic digits (an Arabic keyboard) read as Western digits, everything else dropped. */
const codeDigits = (v: string) => v.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 0xf)).replace(/\D/g, "");
const DemoAccount = z.enum(["member", "admin"]).catch("member");
const LOGIN_EMAIL_MAX_AGE = 60 * 30;

/** Signs in as a seeded demo account. DEMO_LOGIN only (local and staging, never production). */
export async function demoLogin(f: FormData) {
  if (!DEMO_LOGIN) return;
  const admin = DemoAccount.parse(str(f, "as")) === "admin";
  const locale = loc(f);
  await createSession(admin ? DEMO_ADMIN_ID : DEMO_MEMBER_ID);
  redirect(nextOf(f, locale) ?? `/${locale}/${admin ? "admin" : "app"}`);
}

/** Step 1: email a 6-digit code, only to members and approved applicants. */
export async function sendLoginCode(f: FormData) {
  const locale = loc(f);
  // "Resend code" comes from the code step: on failure it stays there, so the code already sent can still be used
  const step = str(f, "step") === "code" ? "step=code&" : "";
  const nx = keepNext(nextOf(f, locale));
  const email = EmailField.safeParse(str(f, "email").toLowerCase());
  if (!email.success) redirect(`/${locale}/login?${step}error=email${nx}`);
  let result: RequestCodeResult;
  try {
    result = await requestLoginCode(email.data, await clientIp(), locale);
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "sendLoginCode failed", error: e instanceof Error ? e.message : String(e) }));
    result = "send";
  }
  // rate, send, notfound, suspended, or pending (an application still under review): the login page words each one
  if (result !== "sent") redirect(`/${locale}/login?${step}error=${result}${nx}`);
  (await cookies()).set(LOGIN_EMAIL_COOKIE, email.data, { ...sessionCookieOptions(), maxAge: LOGIN_EMAIL_MAX_AGE });
  redirect(`/${locale}/login?step=code${nx}`);
}

/** Step 2: check the code and start the session. */
export async function verifyLoginCode(f: FormData) {
  const locale = loc(f);
  const jar = await cookies();
  const n = nextOf(f, locale);
  const nx = keepNext(n);
  const email = EmailField.safeParse(jar.get(LOGIN_EMAIL_COOKIE)?.value ?? "");
  if (!email.success) redirect(`/${locale}/login${n ? `?next=${encodeURIComponent(n)}` : ""}`);
  const code = CodeField.safeParse(codeDigits(str(f, "code")));
  if (!code.success) redirect(`/${locale}/login?step=code&error=code${nx}`);
  const result = await checkLoginCode(email.data, code.data);
  if (result === "suspended") {
    jar.delete(LOGIN_EMAIL_COOKIE);
    redirect(`/${locale}/login?error=suspended`);
  }
  // Wrong, expired and locked codes share one message, as in the reference; "Resend code" sends a fresh one
  if (typeof result === "string") redirect(`/${locale}/login?step=code&error=code${nx}`);
  jar.delete(LOGIN_EMAIL_COOKIE);
  await createSession(result.userId);
  redirect(await landing(locale, result.userId, n));
}

/** "Change email" or "Change number": back to the first step, on the same choice (email or mobile). */
export async function resetLogin(f: FormData) {
  const jar = await cookies();
  jar.delete(LOGIN_EMAIL_COOKIE);
  jar.delete(LOGIN_PHONE_COOKIE);
  const locale = loc(f);
  const n = nextOf(f, locale);
  const q = [str(f, "by") === "phone" ? "by=phone" : "", n ? `next=${encodeURIComponent(n)}` : ""].filter(Boolean).join("&");
  redirect(`/${locale}/login${q ? `?${q}` : ""}`);
}

// ---------- mobile code (D62, src/server/auth/phone-login.ts) ----------
const NonceField = z.uuid();

/** Step 1 by mobile: an SMS code to the member who has this number. Errors come back on the mobile form. */
export async function sendPhoneLoginCode(f: FormData) {
  const locale = loc(f);
  const step = str(f, "step") === "code" ? "step=code&" : "";
  const nx = keepNext(nextOf(f, locale));
  const nonce = NonceField.safeParse(str(f, "nonce"));
  let result: RequestPhoneCodeResult;
  try {
    result = nonce.success ? await requestPhoneLoginCode(str(f, "phone").slice(0, 32), await clientIp(), nonce.data) : "send";
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "sendPhoneLoginCode failed", error: e instanceof Error ? e.message : String(e) }));
    result = "send";
  }
  if (typeof result === "string") redirect(`/${locale}/login?by=phone&${step}error=${result === "notfound" ? "nophone" : result}${nx}`);
  (await cookies()).set(LOGIN_PHONE_COOKIE, result.sent, { ...sessionCookieOptions(), maxAge: LOGIN_EMAIL_MAX_AGE });
  redirect(`/${locale}/login?by=phone&step=code${nx}`);
}

/** Step 2 by mobile: check the code and start the session. */
export async function verifyPhoneLoginCode(f: FormData) {
  const locale = loc(f);
  const jar = await cookies();
  const n = nextOf(f, locale);
  const nx = keepNext(n);
  const phone = jar.get(LOGIN_PHONE_COOKIE)?.value ?? "";
  if (!phone) redirect(`/${locale}/login?by=phone${nx}`);
  const code = CodeField.safeParse(codeDigits(str(f, "code")));
  if (!code.success) redirect(`/${locale}/login?by=phone&step=code&error=code${nx}`);
  const result = await checkPhoneLoginCode(phone, code.data);
  if (result === "suspended") {
    jar.delete(LOGIN_PHONE_COOKIE);
    redirect(`/${locale}/login?error=suspended`);
  }
  if (typeof result === "string") redirect(`/${locale}/login?by=phone&step=code&error=code${nx}`);
  jar.delete(LOGIN_PHONE_COOKIE);
  await createSession(result.userId);
  redirect(await landing(locale, result.userId, n));
}

// ---------- Google (docs/specs/03-auth.md "Google", docs/plans/M2.md decision 2) ----------
// The reference passwordLogin and oauthLogin are not ported: the email code and the Google ID token flow replace them;
// LinkedIn runs through the route handlers in src/app/auth.
const GOOGLE_NONCE_MAX_AGE = 10 * 60;
const CredentialField = z.string().min(20).max(4096);

/** Called by GoogleButton before Google draws its button: a fresh nonce, kept in an httpOnly cookie for 10 minutes. */
export async function googleNonce(): Promise<string> {
  const nonce = randomBytes(32).toString("base64url");
  (await cookies()).set(GOOGLE_NONCE_COOKIE, nonce, { ...sessionCookieOptions(), maxAge: GOOGLE_NONCE_MAX_AGE });
  return nonce;
}

/** Google's callback posts the ID token here; verified with jose, then matched to a member by verified email. */
export async function googleSignIn(f: FormData) {
  const locale = loc(f);
  if (!GOOGLE_CLIENT_ID) redirect(`/${locale}/login?error=oauth`);
  if (!(await hit(`google:ip:${await clientIp()}`, 300, 60 * 60))) redirect(`/${locale}/login?error=rate`);
  const jar = await cookies();
  const nonce = jar.get(GOOGLE_NONCE_COOKIE)?.value ?? "";
  jar.delete(GOOGLE_NONCE_COOKIE);
  const credential = CredentialField.safeParse(str(f, "credential"));
  const id = credential.success && nonce ? await verifyGoogleIdToken(credential.data, { clientId: GOOGLE_CLIENT_ID, nonce }) : null;
  if (!id) redirect(`/${locale}/login?error=oauth`);
  const result = await signInWithIdentity("google", id.sub, id.email);
  const n = nextOf(f, locale);
  if (typeof result === "string") redirect(`/${locale}/login?error=${result}${keepNext(n)}`);
  await createSession(result.userId);
  redirect(await landing(locale, result.userId, n));
}

export async function logout(f: FormData) {
  await destroySession();
  redirect(`/${loc(f)}`);
}
