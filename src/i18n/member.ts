import type { Locale } from "./config";
import assistant from "./messages/assistant.json";
import careers from "./messages/careers.json";
import channels from "./messages/channels.json";
import data from "./messages/member-area.json";
import community from "./messages/member-community.json";
import engagement from "./messages/member-engagement.json";
import opportunities from "./messages/member-opportunities.json";
import pwa from "./messages/pwa.json";

/* Member area copy (H/03-content/member-area.json). */
export type MemberDict = typeof data.ar;
export const memberDict: Record<Locale, MemberDict> = data;
export const fmt = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

/* M3 copy (docs/plans/M3.md decision 14): Home extras, fit reasons, profile, referral, jobs and companies (A1). */
export type OpportunitiesDict = typeof opportunities.ar;
export const opportunitiesDict: Record<Locale, OpportunitiesDict> = opportunities;

/* M3 copy (docs/plans/M3.md decision 14): events, ticket, Activity, network, account and notification settings (A2). */
export type CommunityDict = typeof community.ar;
export const communityDict: Record<Locale, CommunityDict> = community;

/* M4 copy (docs/plans/M4.md decision 17): asks and offers extras (A1). */
export type EngagementDict = typeof engagement.ar;
export const engagementDict: Record<Locale, EngagementDict> = engagement;

/* M4 copy (docs/plans/M4.md decision 17): careers import, Sync now, share from a link (A2). */
export type CareersDict = typeof careers.ar;
export const careersDict: Record<Locale, CareersDict> = careers;

/* M5 copy (docs/plans/M5.md decision 19): phone verification states (A2). */
export type ChannelsDict = typeof channels.ar;
export const channelsDict: Record<Locale, ChannelsDict> = channels;

/* M5 copy (docs/plans/M5.md decision 19): Mashbakni chat, states, referral draft and profile writer (A1). */
export type AssistantDict = typeof assistant.ar;
export const assistantDict: Record<Locale, AssistantDict> = assistant;

/* M5 copy (docs/plans/M5.md decision 19): manifest and offline page (A2). */
export type PwaDict = typeof pwa.ar;
export const pwaDict: Record<Locale, PwaDict> = pwa;
