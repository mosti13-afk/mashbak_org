import { z } from "zod";
import { isSafeSvgMarkup } from "./svg";

// Site settings sections (docs/plans/M2.md decision 18, task A3.5). One schema per settings key, shapes taken from
// src/server/seed/data/site-settings-and-about-sections.json. The admin settings page saves JSON text; the action parses it
// with SettingSchema (src/lib/schemas/admin.ts), then validateSetting() below. Admin-edited SVG and JSON are untrusted.

/** Decision 18, review R11: an SVG field is "" (no icon) or a plain icon the allow-list sanitizer accepts. */
export function isSafeSvg(v: string): boolean {
  return isSafeSvgMarkup(v);
}

const svg = z.string().max(20_000).refine(isSafeSvg, "svg");
const str = (max: number) => z.string().max(max);
/** Every language present (empty allowed); unknown languages rejected. */
const L10n = z.strictObject({ ar: str(5000), en: str(5000), he: str(5000) });
const shortL10n = z.strictObject({ ar: str(20), en: str(20), he: str(20) });
/** Image path or URL: "/media/...", "https://...", or a seed-relative "04-media/..." path; never a script URL. */
const image = str(500).refine((v) => !/^\s*(javascript|data|vbscript):/i.test(v), "url");
const url = str(500).refine((v) => v === "" || /^(https:\/\/|\/|mailto:|tel:)/i.test(v), "url");
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const int = (min: number, max: number) => z.number().int().min(min).max(max);

/** Title parts shared by the landing and About sections. */
const titles = {
  badgeText: L10n.optional(),
  badgeIconSvg: svg.optional(),
  primaryColorTitle: L10n.optional(),
  primaryColorTitle1: L10n.optional(),
  secondaryColorTitle: L10n.optional(),
  primaryColorTitle2: L10n.optional(),
  description: L10n.optional(),
};

export const HERO_FACTS_DEFAULT = {
  members: { ar: "+500", en: "+500", he: "+500" },
  companies: { ar: "+300", en: "+300", he: "+300" },
  since: "2017",
};

const sections = {
  // decision 13 (Q23): hero numbers
  HERO_FACTS: z.strictObject({ members: shortL10n, companies: shortL10n, since: z.string().regex(/^\d{4}$/) }),
  HERO_SECTION: z.strictObject({
    ...titles,
    primaryButtonText: L10n.optional(),
    primaryButtonIconSvg: svg.optional(),
    secondaryButtonText: L10n.optional(),
    statsNumber: z.union([L10n, str(20)]).optional(),
    statsLabel: L10n.optional(),
    statsAvatars: z.array(image).max(12).optional(),
    floatingAvatars: z.array(image).max(12).optional(),
    scrollDownIconSvg: svg.optional(),
    slides: z.array(z.strictObject({ title: L10n, highlight: L10n, description: L10n })).max(10).optional(),
  }),
  CONTACT_INFO: z.strictObject({
    headOfficeAddress: L10n.optional(),
    headOfficeLocationUrl: url.optional(),
    phoneNumber: str(40).optional(),
    email: z.union([z.literal(""), z.email().max(254)]).optional(),
    whatsappUrl: url.optional(),
    linkedInUrl: url.optional(),
    instagramUrl: url.optional(),
  }),
  WORKING_HOURS: z.array(z.strictObject({ title: L10n, value: L10n, valueHexColor: hex.optional() })).max(10),
  PRINCIPLES_SECTION: z.strictObject({
    ...titles,
    cards: z.array(z.strictObject({ iconSvg: svg, badge: L10n, title: L10n, description: L10n, subDescription: L10n.optional() })).max(10),
  }),
  HOW_IT_WORKS_SECTION: z.strictObject({
    ...titles,
    steps: z.array(z.strictObject({ number: str(4), iconSvg: svg, title: L10n, description: L10n })).max(10),
  }),
  WHY_MASHBEK_SECTION: z.strictObject({
    ...titles,
    cards: z.array(z.strictObject({ iconSvg: svg, title: L10n, description: L10n })).max(10),
    cta: z.strictObject({ prompt: L10n, buttonText: L10n, buttonIconSvg: svg.optional() }).optional(),
  }),
  VISION_MISSION_SECTION: z.strictObject({
    ...titles,
    blocks: z.array(z.strictObject({
      key: str(40), iconSvg: svg, title: L10n, description: L10n, image: image.optional(), imagePosition: z.enum(["left", "right"]).optional(),
    })).max(6),
  }),
  ABOUT_PLATFORM_SECTION: z.strictObject({
    ...titles,
    mainImage: image.optional(),
    primaryColorSubtitle: L10n.optional(),
    secondaryColorSubtitle: L10n.optional(),
    subDescription: L10n.optional(),
    subImages: z.array(image).max(12).optional(),
  }),
  OUR_VALUES_SECTION: z.strictObject({ ...titles, values: z.array(z.strictObject({ iconSvg: svg, label: L10n })).max(12) }),
  JOIN_CTA_SECTION: z.strictObject({
    ...titles,
    preTitle: L10n.optional(),
    buttonText: L10n.optional(),
    buttonIconSvg: svg.optional(),
  }),
  CLIENT_REGISTRATION_OPEN: z.boolean(),
  // D101: the "coming soon" card for the annual conference on the Events pages and the home page. Not an event row:
  // nobody can register. Turn it off (false) when the real event is published.
  COMING_EVENT: z.boolean(),
  DEFAULT_LANGUAGE: z.enum(["ar", "en", "he"]),
  MAX_CLIENT_CONNECTIONS: int(0, 10_000),
  CONTACT_REQUEST_COOLDOWN_DAYS: int(0, 365),
  CANCELLATION_DEADLINE_HOURS: int(0, 168),
  SPAM_CONNECTION_THRESHOLD: int(1, 1000),
  SPAM_TIME_WINDOW_HOURS: int(1, 720),
  JOB_AUTO_EXPIRE_DAYS: int(1, 365),
  MIN_CAREER_GOAL_SELECTIONS: int(0, 20),
  MAX_CAREER_GOAL_SELECTIONS: int(1, 20),
  MIN_CURRENT_INTERESTS_SELECTIONS: int(0, 20),
  MAX_CURRENT_INTERESTS_SELECTIONS: int(1, 20),
  MIN_TOP_CAREER_CHALLENGE_SELECTIONS: int(0, 20),
  MAX_TOP_CAREER_CHALLENGE_SELECTIONS: int(1, 20),
  MIN_INTERESTED_OPPORTUNITIES_SELECTIONS: int(0, 20),
  MAX_INTERESTED_OPPORTUNITIES_SELECTIONS: int(1, 20),
  MIN_INTERESTED_IN_MENTORING_SELECTIONS: int(0, 20),
  MAX_INTERESTED_IN_MENTORING_SELECTIONS: int(1, 20),
} satisfies Record<string, z.ZodType>;

export type SettingKey = keyof typeof sections;
export const SETTING_SCHEMAS: Record<string, z.ZodType | undefined> = sections;
export const SETTING_KEYS = Object.keys(sections) as SettingKey[];

/**
 * Keys the site reads nowhere today (review 16 Nov 2026, ADM-12, checked by grep outside this schema and the seed).
 * The settings page hides them; they stay in the table and in the schema, so turning one on later is a code change.
 */
export const UNUSED_SETTING_KEYS: readonly string[] = [
  "CLIENT_REGISTRATION_OPEN", "DEFAULT_LANGUAGE", "JOB_AUTO_EXPIRE_DAYS", "JOIN_CTA_SECTION", "HOW_IT_WORKS_SECTION",
  "MAX_CLIENT_CONNECTIONS", "SPAM_CONNECTION_THRESHOLD", "SPAM_TIME_WINDOW_HOURS",
  "MIN_CAREER_GOAL_SELECTIONS", "MAX_CAREER_GOAL_SELECTIONS", "MIN_CURRENT_INTERESTS_SELECTIONS", "MAX_CURRENT_INTERESTS_SELECTIONS",
  "MIN_TOP_CAREER_CHALLENGE_SELECTIONS", "MAX_TOP_CAREER_CHALLENGE_SELECTIONS", "MIN_INTERESTED_OPPORTUNITIES_SELECTIONS",
  "MAX_INTERESTED_OPPORTUNITIES_SELECTIONS", "MIN_INTERESTED_IN_MENTORING_SELECTIONS", "MAX_INTERESTED_IN_MENTORING_SELECTIONS",
];

export type SettingGroup = "home" | "about" | "contact" | "limits" | "other";

/** The settings page, grouped and in reading order (UI-02): where on the site each key shows. */
export const SETTING_GROUPS: { group: Exclude<SettingGroup, "other">; keys: string[] }[] = [
  { group: "home", keys: ["HERO_FACTS", "HERO_SECTION", "COMING_EVENT"] },
  { group: "about", keys: ["ABOUT_PLATFORM_SECTION", "VISION_MISSION_SECTION", "PRINCIPLES_SECTION", "OUR_VALUES_SECTION", "WHY_MASHBEK_SECTION"] },
  { group: "contact", keys: ["CONTACT_INFO", "WORKING_HOURS"] },
  { group: "limits", keys: ["CONTACT_REQUEST_COOLDOWN_DAYS", "CANCELLATION_DEADLINE_HOURS"] },
];

/** Whole-number keys, edited as one number field instead of JSON text. */
export const NUMBER_SETTING_KEYS: readonly string[] = ["CONTACT_REQUEST_COOLDOWN_DAYS", "CANCELLATION_DEADLINE_HOURS"];

/**
 * The groups to show for the keys that exist (schema, defaults and the table): every grouped key, then any other key
 * that is not unused under "other" (a key added to the table later is still reachable). Groups without keys drop out.
 */
export function settingsLayout(keys: Iterable<string>): { group: SettingGroup; keys: string[] }[] {
  const all = new Set([...keys].filter((k) => /^[A-Z_]+$/.test(k)));
  const grouped = new Set(SETTING_GROUPS.flatMap((g) => g.keys));
  const out: { group: SettingGroup; keys: string[] }[] = SETTING_GROUPS.map((g) => ({ group: g.group, keys: g.keys.filter((k) => k === "HERO_FACTS" || all.has(k)) }));
  out.push({ group: "other", keys: [...all].filter((k) => !grouped.has(k) && !UNUSED_SETTING_KEYS.includes(k)).sort() });
  return out.filter((g) => g.keys.length > 0);
}

export interface SettingIssue { path: string; message: string }
export type SettingResult = { ok: true; value: unknown } | { ok: false; issues: SettingIssue[] };

/** Validates one settings value with its section schema; keys without a schema pass through as plain JSON. */
export function validateSetting(key: string, value: unknown): SettingResult {
  const schema = SETTING_SCHEMAS[key];
  if (!schema) return { ok: true, value };
  const r = schema.safeParse(value);
  if (r.success) return { ok: true, value: r.data };
  return {
    ok: false,
    issues: r.error.issues.slice(0, 10).map((i) => ({ path: i.path.map(String).join(".") || "(root)", message: i.code === "custom" ? i.message : i.code })),
  };
}
