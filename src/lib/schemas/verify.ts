import { z } from "zod";
import { toE164 } from "@/lib/phone";
import { uuid } from "./shared";

/* Phone verification and admin test sends (docs/plans/M5.md section 2, decisions 9 and 18). Form values. */

const locale = z.enum(["ar", "en", "he"]);
const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
const westernDigits = (v: string) => v.replace(ARABIC_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10));

/** Start: the phone as typed (at most 32 characters, must pass toE164; the server normalises it again), the channel,
 *  a per-form nonce (lesson a). */
export const StartVerifySchema = z.object({
  phone: z.string().trim().max(32).refine((v) => toE164(v) !== null, { message: "invalid phone" }),
  channel: z.enum(["sms", "whatsapp"]),
  nonce: uuid,
  locale,
});
export type StartVerifyForm = z.output<typeof StartVerifySchema>;

/** Confirm: exactly 6 digits once spaces are removed (Arabic-Indic digits read as Western digits). */
export const ConfirmVerifySchema = z.object({
  code: z.string().max(32).transform((v) => westernDigits(v.replace(/\s+/g, ""))).pipe(z.string().regex(/^\d{6}$/)),
});
export type ConfirmVerifyForm = z.output<typeof ConfirmVerifySchema>;

const phoneTo = z.string().trim().max(32).transform((v, ctx) => {
  const e164 = toE164(v);
  if (!e164) {
    ctx.addIssue({ code: "custom", message: "invalid phone" });
    return z.NEVER;
  }
  return e164;
});

/** Admin test send: strict channel; an email address for email, a phone (normalised to E.164) for WhatsApp and SMS. */
export const TestMessageSchema = z.discriminatedUnion("channel", [
  z.object({ channel: z.literal("email"), to: z.string().trim().max(254).pipe(z.email()), nonce: uuid }),
  z.object({ channel: z.literal("whatsapp"), to: phoneTo, nonce: uuid }),
  z.object({ channel: z.literal("sms"), to: phoneTo, nonce: uuid }),
]);
export type TestMessageForm = z.output<typeof TestMessageSchema>;
