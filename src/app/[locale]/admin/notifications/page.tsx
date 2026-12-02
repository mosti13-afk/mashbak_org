import { randomUUID } from "node:crypto";
import { fieldsOf } from "@/lib/fields";
import { Mail, MessageCircle, Smartphone } from "lucide-react";
import Link from "next/link";
import { BroadcastForm } from "@/components/admin/BroadcastForm";
import { AiUsageCard } from "@/components/admin/AiUsageCard";
import { BroadcastHistory } from "@/components/admin/BroadcastHistory";
import { CampaignForm } from "@/components/admin/CampaignForm";
import { CampaignHistory } from "@/components/admin/CampaignHistory";
import { InboxRefresh, InboxReply } from "@/components/admin/InboxReply";
import { ChannelCards, type AiState } from "@/components/admin/ChannelCards";
import { ConfirmButton } from "@/components/admin/DeleteButton";
import { L10nFields } from "@/components/admin/L10nFields";
import { StackTable } from "@/components/admin/StackTable";
import { TestSendForm } from "@/components/admin/TestSendForm";
import { Check, Field, Notice, PageHeader, Tabs } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { EmptyState } from "@/components/shell/page";
import { adminDict, fmtA } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { localeMeta, locales } from "@/i18n/config";
import { adminTitle } from "@/lib/admin-meta";
import { hidesLogText } from "@/lib/private-log";
import { repo } from "@/lib/data";
import { labelFor } from "@/lib/dropdowns";
import { fmtDate, fmtDateTime, fmtRelative, fmtTime } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import type { AiUsageSummary, DeliveryStatus, MessageLogRow, MessageStatus } from "@/lib/types";
import { resetNotificationTemplate, saveNotificationTemplate } from "@/server/actions/admin";
import { aiStatus } from "@/server/ai/budget";
import { channelStatus } from "@/server/notify";
import { listCampaigns } from "@/server/notify/campaign";
import { audienceOptions } from "@/server/notify/campaign-audience";
import { templateCatalog } from "@/server/notify/meta-templates";
import { listThreads, markRead, threadItems, unreadCount } from "@/server/notify/inbox";
import { canReply } from "@/server/notify/inbox-rules";
import { META_TEMPLATES } from "@/server/notify/whatsapp-templates";
import { TEMPLATES, TEMPLATE_KEYS, TEMPLATE_VARS, templateLabel, waName, type TemplateKey } from "@/server/notify/templates";

// Admin notifications, email part (D8, D3 email part, CL-15), ported from H/06-source-code/src/app/[locale]/admin/notifications/page.tsx.
// The reference's inline copy moved to admin.json (decision 12). M4 (docs/plans/M4.md decision 11, task A1.4): the broadcast card,
// its history and the last weekly digest line on the overview tab. M5 (docs/plans/M5.md decision 18, task A2.3; D3, D8):
// real channel states (ChannelCards), Mashbakni usage (AiUsageCard), a test on every channel (TestSendForm), delivery
// status and WhatsApp template parameters in the log, the approved Meta template name on the templates tab.
const CHANNELS = ["email", "whatsapp", "sms"] as const;
const STATUSES: MessageStatus[] = ["pending", "sent", "failed", "skipped", "simulated"];
const statusTone: Record<MessageStatus, string> = { sent: "badge-mint", failed: "badge-red", simulated: "badge-amber", pending: "badge-navy", skipped: "badge-gray" };
const deliveryTone: Record<DeliveryStatus, string> = { sent: "badge-gray", delivered: "badge-navy", read: "badge-mint", failed: "badge-red" };
const META = new Set<string>(META_TEMPLATES);
/** A failing usage query never breaks the admin page (the cards show "not available"). */
const safe = <T,>(p: Promise<T>, what: string): Promise<T | null> =>
  p.catch((e: unknown) => {
    console.error(JSON.stringify({ severity: "ERROR", message: `admin notifications: ${what} failed`, error: e instanceof Error ? e.message : String(e) }));
    return null;
  });

// ADM-19 (16 Nov 2026): named for what it holds, WhatsApp and email
export const generateMetadata = adminTitle((_t, o) => o.nav.notifications);

export default async function AdminNotifications({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const viewer = await requireAdmin(locale);
  const q = await searchParams;
  const L = adminDict[locale].notifications;
  const U = adminDict[locale].ui;
  const tab = (["inbox", "campaign", "templates", "log"] as const).find((x) => x === sp(q.tab)) ?? "overview";
  const b = `/${locale}/admin/notifications`;
  const [failed, unread] = await Promise.all([repo.listMessageLog({ status: "failed", limit: 100 }), safe(unreadCount(), "unreadCount")]);
  const hidden = <input type="hidden" name="locale" value={locale} />;

  return (
    <>
      <PageHeader title={opsDict[locale].nav.notifications} />
      <Tabs items={[
        { href: b, label: L.overview, active: tab === "overview" },
        { href: `${b}?tab=inbox`, label: L.inbox.tab, active: tab === "inbox", count: unread || undefined },
        { href: `${b}?tab=campaign`, label: L.campaign.tab, active: tab === "campaign" },
        { href: `${b}?tab=templates`, label: L.templates, active: tab === "templates" },
        { href: `${b}?tab=log`, label: L.log, active: tab === "log", count: failed.length || undefined },
      ]} />
      {sp(q.tested) && <Notice>{L.tested}</Notice>}
      {sp(q.saved) && <Notice>{L.saved}</Notice>}
      {sp(q.reset) && <Notice>{L.resetDone}</Notice>}
      {sp(q.sent) && <Notice>{fmtA(L.sent, { n: Number(sp(q.sent)) || 0 })}</Notice>}
      {sp(q.error) && <Notice tone="red">{sp(q.error) === "broadcast" ? L.errorBroadcast : U.error}</Notice>}

      {tab === "overview" && <Overview />}
      {tab === "inbox" && <Inbox />}
      {tab === "campaign" && <Campaign />}
      {tab === "templates" && <Templates />}
      {tab === "log" && <Log />}
    </>
  );

  async function Overview() {
    const st = channelStatus();
    const [members, dropdowns, broadcasts, digest, ai, usage] = await Promise.all([
      repo.listAllMembers(), repo.listDropdowns(), repo.listBroadcasts(20), repo.lastDigest(),
      safe(aiStatus(), "aiStatus"), safe<AiUsageSummary>(repo.aiUsageSummary(), "aiUsageSummary"),
    ]);
    const aiState: AiState = st.ai === "on" ? (ai?.paused || usage?.paused ? "paused" : "on") : st.ai;
    const sectorName = (key: string) => fmtA(L.sectorOpt, { name: labelFor(dropdowns, "WORK_SECTOR", key, locale) });
    const sectors = [...new Set(members.filter((m) => m.status === "active").flatMap((m) => fieldsOf(m)))]
      .map((key) => ({ value: `sector:${key}`, label: sectorName(key) }))
      .sort((a, z) => a.label.localeCompare(z.label, locale));
    const audienceLabel = (a: string) => (a === "all" ? L.all : a === "mentors" ? L.mentors : a.startsWith("sector:") ? sectorName(a.slice(7)) : a);
    return (
      <div className="space-y-5">
        <ChannelCards L={L} st={st} ai={aiState} />
        {st.ai !== "off" && <AiUsageCard L={L} s={usage} flagged={ai ? { refused: ai.refused, failed: ai.failed } : null} />}

        <p className="text-sm text-ink-2" data-testid="last-digest">
          {digest ? fmtA(L.lastDigest, { date: fmtDate(digest.started_at, locale), n: digest.queued }) : L.noDigest}
        </p>

        <div className="grid items-start gap-5 lg:grid-cols-2 [&>*]:min-w-0">
          <BroadcastForm locale={locale} L={L} cancel={t.common.cancel} close={t.common.close} nonce={randomUUID()}
            audiences={[{ value: "all", label: L.all }, { value: "mentors", label: L.mentors }, ...sectors]} />
          <TestSendForm locale={locale} L={L} templates={TEMPLATE_KEYS} email={viewer.email} nonce={randomUUID()} />
        </div>

        <BroadcastHistory rows={broadcasts} locale={locale} L={L} audienceLabel={audienceLabel} />
      </div>
    );
  }

  // Phone-list WhatsApp campaign (PLAN D79): any approved Meta template to a pasted or uploaded list of numbers.
  // WhatsApp inbox (PLAN D83): conversations on the left (all of the page on a phone), the open one on the right with
  // its messages, the template messages the site sent, and the reply box (free text only within 24 hours).
  async function Inbox() {
    const I = L.inbox;
    const raw = sp(q.phone);
    const phone = raw && /^\+?[0-9]{8,15}$/.test(raw.replace(/\s/g, "")) ? `+${raw.replace(/\D/g, "")}` : null;
    if (phone) await safe(markRead(phone), "markRead");
    const [threads, items] = await Promise.all([safe(listThreads(), "listThreads"), phone ? safe(threadItems(phone), "threadItems") : null]);
    const list = threads ?? [];
    const open = phone ? list.find((t) => t.phone === phone) ?? null : null;
    const label = (kind: string, body: string | null) => body ?? (I.kinds as Record<string, string>)[kind] ?? I.kinds.other;
    const when = (iso: string) => `${fmtDate(iso, locale)} ${fmtTime(iso, locale)}`;
    return (
      <div className="space-y-4" data-testid="inbox">
        <InboxRefresh />
        <div>
          <h2 className="font-bold">{I.title}</h2>
          <p className="mt-1 text-sm leading-6 text-ink-2">{I.intro}</p>
        </div>
        {list.length === 0 ? (
          <div data-testid="inbox-empty"><EmptyState title={I.empty} text={I.emptyHint} /></div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
            <ul className={`card divide-y divide-line overflow-hidden ${phone ? "max-lg:hidden" : ""}`} data-testid="inbox-threads">
              {list.map((t) => (
                <li key={t.phone}>
                  <Link href={`${b}?tab=inbox&phone=${encodeURIComponent(t.phone)}`} data-testid="inbox-thread"
                    className={`flex min-h-16 items-start gap-3 px-4 py-3 hover:bg-sky ${t.phone === phone ? "bg-sky" : ""}`}>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-bold">{t.memberName ?? t.name ?? <span dir="ltr">{t.phone}</span>}</span>
                        {t.unread > 0 && <span className="badge badge-mint py-0 font-bold" aria-label={`${t.unread} ${I.unread}`}>{t.unread}</span>}
                      </span>
                      <span className="block truncate text-[14px] text-ink-2">{t.lastKind === "reaction" ? fmtA(I.reacted, { emoji: t.last ?? "" }) : label(t.lastKind, t.last)}</span>
                    </span>
                    <span className="shrink-0 text-[12px] text-ink-2">{fmtRelative(t.lastAt, locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <section className={`card flex min-h-[420px] flex-col p-4 ${phone ? "" : "max-lg:hidden"}`} data-testid="inbox-conversation">
              {!phone ? <p className="m-auto text-sm text-ink-2">{I.pick}</p> : (
                <>
                  <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line pb-3">
                    <Link href={`${b}?tab=inbox`} className="text-sm font-bold text-navy hover:underline lg:hidden">{I.back}</Link>
                    <span className="font-bold">{open?.memberName ?? open?.name ?? ""}</span>
                    <span className="text-sm text-ink-2" dir="ltr">{phone}</span>
                    {open?.memberId && <Link href={`/${locale}/app/members/${open.memberId}`} className="badge badge-mint">{I.member}</Link>}
                  </div>
                  <ol className="flex-1 space-y-2 overflow-y-auto" data-testid="inbox-messages">
                    {(items ?? []).map((m) => (
                      <li key={m.id} className={`flex ${m.direction === "out" ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[85%] rounded-[16px] px-3 py-2 text-[15px] leading-6 ${m.direction === "out" ? "bg-navy text-white" : "bg-sky text-ink"}`} data-testid={`inbox-${m.direction}`}>
                          {m.kind === "template" ? <span className="italic">{fmtA(I.template, { name: m.template ?? "" })}</span>
                            : m.kind === "reaction" ? <span>{fmtA(I.reacted, { emoji: m.body ?? "" })}</span>
                            : <span className="whitespace-pre-wrap break-words" dir="auto">{label(m.kind, m.body)}</span>}
                          {!["text", "template", "reaction"].includes(m.kind) && <span className="mt-0.5 block text-[12px] opacity-75">{(I.kinds as Record<string, string>)[m.kind]} · {I.mediaHint}</span>}
                          <span className={`mt-0.5 block text-[12px] ${m.direction === "out" ? "text-white/80" : "text-ink-2"}`}>
                            {when(m.at)}{m.direction === "out" ? ` · ${m.by ?? I.you}${m.status ? ` · ${(I.statuses as Record<string, string>)[m.status] ?? m.status}` : ""}` : ""}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <div className="mt-3 border-t border-line pt-3">
                    <InboxReply locale={locale} phone={phone} open={canReply(open?.lastIn ? new Date(open.lastIn) : null)} L={I} />
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    );
  }

  // WhatsApp send page (PLAN D86): the approved Meta templates in a dropdown, member audiences, preview, test, send.
  async function Campaign() {
    const [rows, catalog, options] = await Promise.all([
      safe(listCampaigns(20), "listCampaigns"), templateCatalog({ fresh: sp(q.refresh) === "1" }), safe(audienceOptions(locale), "audienceOptions"),
    ]);
    return (
      <div className="space-y-6">
        <CampaignForm locale={locale} L={L.campaign} simulated={channelStatus().whatsapp === "simulated"} nonce={randomUUID()} phone={viewer.phone ?? ""}
          catalog={catalog} readAtLabel={catalog.readAt ? fmtDateTime(catalog.readAt, locale, { day: "numeric", month: "long" }) : undefined}
          options={options ?? { events: [], groups: [], members: [] }} refreshHref={`${b}?tab=campaign&refresh=1`} />
        <CampaignHistory rows={rows ?? []} locale={locale} L={L.campaign} inboxHref={`${b}?tab=inbox`} />
      </div>
    );
  }

  async function Templates() {
    const rows = await repo.listTemplateOverrides();
    return (
      <div className="space-y-3">
        {TEMPLATE_KEYS.map((k) => {
          const def = TEMPLATES[k];
          const row = rows.find((r) => r.key === k);
          const emailOn = row ? row.email_enabled : true;
          const waOn = row ? row.whatsapp_enabled : !!def.wa;
          return (
            <details key={k} id={k} className="card scroll-mt-24 overflow-hidden">
              <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-2 p-4">
                <span className="min-w-0 flex-1 break-words font-bold" dir="auto">{def.subject[locale]}</span>
                <code className="text-xs text-ink-2" dir="ltr">{k}</code>
                {row && <span className="badge badge-mint">{adminDict[locale].settings.custom}</span>}
                {emailOn && <span className="badge badge-navy" title={L.emailOn}><Mail className="h-3 w-3" aria-label={L.emailOn} /></span>}
                {def.wa && waOn && <span className="badge badge-mint" title={L.waOn}><MessageCircle className="h-3 w-3" aria-label={L.waOn} /></span>}
              </summary>
              <form action={saveNotificationTemplate} className="space-y-3 border-t border-line p-4 sm:p-5">
                {hidden}<input type="hidden" name="key" value={k} />
                <div className="flex flex-wrap gap-5">
                  <Check name="email_enabled" label={L.emailOn} defaultChecked={emailOn} />
                  {def.wa && <Check name="whatsapp_enabled" label={L.waOn} defaultChecked={waOn} />}
                </div>
                <p className="flex items-start gap-1.5 text-xs leading-5 text-ink-2" data-testid="meta-note">
                  <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-deep" aria-hidden />
                  {META.has(k)
                    ? <span>{L.metaApproved.split("{name}")[0]}<code dir="ltr" className="break-all">{waName(k)}</code>{L.metaApproved.split("{name}")[1]}</span>
                    : <span>{L.metaNone}</span>}
                </p>
                {def.wa && (
                  <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
                    <Field label={L.waName}><input name="wa_name" defaultValue={row?.whatsapp_template?.name ?? ""} placeholder={waName(k)} pattern="[a-z0-9_]{0,60}" className="input" dir="ltr" autoCapitalize="none" /></Field>
                    <Field label={L.waLang}>
                      <select name="wa_lang" defaultValue={row?.whatsapp_template?.lang ?? ""} className="select">
                        <option value="">-</option>
                        {locales.map((l) => <option key={l} value={l}>{localeMeta[l].label}</option>)}
                      </select>
                    </Field>
                  </div>
                )}
                <p className="text-xs text-ink-2">{L.vars}: <span dir="ltr">{TEMPLATE_VARS[k as TemplateKey].map((v) => `{${v}}`).join(" ")}</span> · {L.overrideHint}</p>
                <L10nFields name="subject" labels={[`${L.subject} (AR)`, "EN", "HE"]} value={row?.subject} placeholders={def.subject} maxLength={200} />
                <L10nFields name="body" labels={[`${L.body} (AR)`, "EN", "HE"]} value={row?.body} placeholders={def.body} textarea rows={5} maxLength={5000} />
                <details className="rounded-xl bg-sky p-3 text-sm text-ink-2">
                  <summary className="min-h-11 cursor-pointer content-center font-bold">{L.default}</summary>
                  <p className="mt-2 whitespace-pre-line break-words" dir="auto">{def.body[locale]}</p>
                </details>
                <SubmitButton className="btn btn-primary">{L.save}</SubmitButton>
              </form>
              {row && (
                <div className="px-4 pb-4 text-end sm:px-5">
                  <ConfirmButton action={resetNotificationTemplate} fields={{ locale, key: k }} label={L.reset} title={`${L.reset}?`} body={k} cancel={t.common.cancel} />
                </div>
              )}
            </details>
          );
        })}
      </div>
    );
  }

  async function Log() {
    const channel = CHANNELS.find((c) => c === sp(q.channel));
    const status = STATUSES.find((s) => s === sp(q.status));
    const template = TEMPLATE_KEYS.find((k) => k === sp(q.template));
    const beforeRaw = sp(q.before);
    const before = beforeRaw && !Number.isNaN(Date.parse(beforeRaw)) ? beforeRaw : undefined;
    const limit = 50;
    const log = await repo.listMessageLog({ limit, before, channel, status, template });
    const filters = { tab: "log", ...(channel ? { channel } : {}), ...(status ? { status } : {}), ...(template ? { template } : {}) };
    const older = log.length === limit ? `${b}?${new URLSearchParams({ ...filters, before: log.at(-1)!.created_at })}` : null;
    const icon = (r: MessageLogRow) =>
      r.channel === "email" ? <Mail className="h-4 w-4 text-navy" aria-hidden /> : r.channel === "sms" ? <Smartphone className="h-4 w-4 text-navy" aria-hidden /> : <MessageCircle className="h-4 w-4 text-green-deep" aria-hidden />;
    return (
      <>
        <form className="card mb-4 grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] [&>*]:min-w-0" aria-label={U.filter}>
          <input type="hidden" name="tab" value="log" />
          <label><span className="label">{L.channel}</span>
            <select name="channel" defaultValue={channel ?? ""} className="select"><option value="">{U.all}</option>{CHANNELS.map((c) => <option key={c} value={c}>{L.channels[c]}</option>)}</select>
          </label>
          <label><span className="label">{L.status}</span>
            <select name="status" defaultValue={status ?? ""} className="select"><option value="">{U.all}</option>{STATUSES.map((s) => <option key={s} value={s}>{L.statuses[s]}</option>)}</select>
          </label>
          <label><span className="label">{L.template}</span>
            <select name="template" defaultValue={template ?? ""} className="select"><option value="">{U.all}</option>{TEMPLATE_KEYS.map((k) => <option key={k} value={k}>{templateLabel(k, locale)}</option>)}</select>
          </label>
          <button className="btn btn-outline self-end">{U.filter}</button>
        </form>
        <StackTable
          cols={[L.when, L.channel, L.template, L.to, L.status, L.delivery, L.error]}
          empty={<EmptyState title={L.empty} />}
          rows={log.map((r) => {
            // SEC-05 (16 Nov 2026): a private message between members is not shown to the team once it was sent or failed
            const hide = hidesLogText(r.template, r.status);
            return {
            key: r.id,
            cells: [
              <time key="w" dateTime={r.created_at} title={`${fmtDate(r.created_at, locale)} ${fmtTime(r.created_at, locale)}`} className="whitespace-nowrap text-ink-2">{fmtRelative(r.created_at, locale)}</time>,
              <span key="c" className="flex items-center gap-1.5">{icon(r)}<span>{L.channels[r.channel]}</span>{r.provider && <span className="text-[12px] text-ink-2" dir="ltr">{r.provider}</span>}</span>,
              <div key="t" className="min-w-0">
                <span className="break-words text-[14px]" dir="auto" title={r.template ?? undefined}>{templateLabel(r.template, locale)}</span>
                {hide ? <p className="mt-1 max-w-xs text-[12px] leading-5 text-ink-2" data-testid="log-private">{opsDict[locale].log.private}</p>
                : (r.subject || r.body || r.payload) && (
                  <details className="mt-1">
                    <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold text-navy lg:min-h-0">{L.preview}</summary>
                    {r.payload && (
                      <div className="mt-2 max-w-md rounded-[14px] bg-mint-soft p-2.5 text-xs leading-5 text-ink" data-testid="wa-payload">
                        <p className="break-all font-bold" dir="ltr" style={{ textAlign: "start" }}>{r.payload.name} <span className="font-normal text-ink-2">({r.payload.lang})</span></p>
                        {r.payload.params.length > 0 && (
                          <>
                            <p className="mt-1 text-ink-2">{L.params}</p>
                            <ol className="mt-0.5 list-decimal space-y-0.5 ps-5">
                              {r.payload.params.map((x, i) => <li key={i} className="break-words" dir="auto">{x}</li>)}
                            </ol>
                          </>
                        )}
                      </div>
                    )}
                    {r.subject && <p className="mt-2 break-words text-xs font-bold text-ink" dir="auto">{r.subject}</p>}
                    {r.body && <p className="mt-1 max-w-md whitespace-pre-line break-words rounded-[14px] rounded-ss-[4px] bg-sky p-2.5 text-xs leading-5 text-ink" dir="auto">{r.body}</p>}
                  </details>
                )}
              </div>,
              <span key="r" className="break-all" dir="ltr">{r.recipient}</span>,
              <span key="s" className={`badge ${statusTone[r.status]}`}>{L.statuses[r.status]}</span>,
              r.delivery_status ? (
                <span key="d" className="flex flex-wrap items-center gap-1.5" data-testid="delivery">
                  <span className={`badge ${deliveryTone[r.delivery_status]}`}>{L.deliveryStatuses[r.delivery_status]}</span>
                  {r.delivery_at && <time dateTime={r.delivery_at} className="whitespace-nowrap text-xs text-ink-2">{fmtDate(r.delivery_at, locale)} {fmtTime(r.delivery_at, locale)}</time>}
                  {r.delivery_error && <span className="basis-full break-words text-xs text-ink-2" dir="ltr">{r.delivery_error.slice(0, 200)}</span>}
                </span>
              ) : null,
              r.error ? <p key="e" className="max-w-xs break-words text-[12px] text-ink-2" dir="ltr">{r.error.slice(0, 300)}</p> : null,
            ],
            };
          })}
        />
        {(older || before) && (
          <nav className="mt-4 flex flex-wrap gap-2">
            {before && <Link href={`${b}?${new URLSearchParams(filters)}`} className="btn btn-outline btn-sm max-lg:h-11">{U.newest}</Link>}
            {older && <Link href={older} className="btn btn-outline btn-sm max-lg:h-11">{U.older}</Link>}
          </nav>
        )}
      </>
    );
  }
}
