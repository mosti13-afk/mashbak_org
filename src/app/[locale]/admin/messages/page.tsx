import { DeleteButton } from "@/components/admin/DeleteButton";
import { EmptyState } from "@/components/shell/page";
import { Notice, PageHeader, Tabs } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { adminDict, fmtA } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { adminTitle } from "@/lib/admin-meta";
import { localeMeta, locales } from "@/i18n/config";
import { repo } from "@/lib/data";
import { fmtDate, fmtRelative } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import { deleteSpamMessages, markMessageReplied, markMessageSpam, replyToMessage, unmarkMessageSpam } from "@/server/actions/admin";

// Admin contact messages (D9), ported from H/06-source-code/src/app/[locale]/admin/messages/page.tsx. Unreplied first; the reply
// language defaults to the language the message was sent in (ContactMessage.locale).
// Spam (D63, Mostafa 14 Nov 2026): two lists, the inbox and Spam. A message is marked alone or together with every
// unanswered message from the same sender name; Spam can be emptied (behind a dialog) and a message can come back.
const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

// ADM-19 (16 Nov 2026): "Contact form", so it is not confused with WhatsApp and email
export const generateMetadata = adminTitle((_t, o) => o.nav.messages);

export default async function AdminMessages({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const q = await searchParams;
  const A = adminDict[locale];
  const R = A.messages;
  const all = await repo.listMessages();
  const spam = all.filter((m) => m.spam_at).sort((a, z) => z.created_at.localeCompare(a.created_at));
  const box = sp(q.box) === "spam" ? "spam" : "inbox";
  const msgs = box === "spam" ? spam : all.filter((m) => !m.spam_at).sort((a, z) => Number(!!a.replied_at) - Number(!!z.replied_at) || z.created_at.localeCompare(a.created_at));
  // How many unanswered inbox messages each sender name has: two or more offers "all from this name"
  const sameName = new Map<string, number>();
  for (const m of all) if (!m.spam_at && !m.replied_at) sameName.set(nameKey(m.name), (sameName.get(nameKey(m.name)) ?? 0) + 1);
  const b = `/${locale}/admin/messages`;
  const count = (v: string | undefined) => Number(v) || 0;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={opsDict[locale].nav.messages} />
      {sp(q.replied) && <Notice>{R.sentNotice}</Notice>}
      {sp(q.marked) && <Notice>{R.markedNotice}</Notice>}
      {sp(q.error) && <Notice tone="red">{A.ui.error}</Notice>}
      {sp(q.spam) !== undefined && <Notice>{fmtA(R.spamNotice, { n: count(sp(q.spam)) })}</Notice>}
      {sp(q.restored) && <Notice>{R.restoredNotice}</Notice>}
      {sp(q.deleted) !== undefined && <Notice>{fmtA(R.deletedNotice, { n: count(sp(q.deleted)) })}</Notice>}
      <Tabs items={[
        { href: b, label: R.inbox, active: box === "inbox" },
        { href: `${b}?box=spam`, label: R.spamTab, active: box === "spam", count: spam.length || undefined },
      ]} />
      {box === "spam" && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3" data-testid="spam-head">
          <p className="max-w-xl text-sm leading-6 text-ink-2">{R.spamHint}</p>
          {spam.length > 0 && (
            <DeleteButton action={deleteSpamMessages} fields={{ locale }} label={R.deleteSpam} title={R.deleteSpam}
              body={fmtA(R.deleteSpamBody, { n: spam.length })} cancel={t.common.cancel} />
          )}
        </div>
      )}
      {msgs.length === 0 ? <EmptyState title={box === "spam" ? R.noSpam : t.common.none} /> : (
        <ul className="space-y-3">
          {msgs.map((m) => (
            <li key={m.id} className={`card min-w-0 p-4 sm:p-5 ${m.replied_at || m.spam_at ? "bg-sky" : ""}`} data-testid="contact-message">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-bold"><span dir="auto">{m.name}</span> {m.subject && <span className="font-bold text-ink-2">· <span dir="auto">{m.subject}</span></span>}</p>
                  {/* UI-03: the gap on the parent; a margin on a dir="ltr" child lands on the wrong side */}
                  <p className="flex flex-wrap items-baseline gap-x-3">
                    <a href={`mailto:${m.email}`} className="break-all text-[14px] font-bold text-navy hover:underline" dir="ltr">{m.email}</a>
                    {m.phone && <span className="text-[14px] text-ink-2" dir="ltr">{m.phone}</span>}
                  </p>
                </div>
                <time dateTime={m.created_at} title={fmtDate(m.created_at, locale)} className="shrink-0 text-xs text-ink-2">{fmtRelative(m.created_at, locale)}</time>
              </div>
              <p className="mt-3 whitespace-pre-line break-words text-ink-2" dir="auto">{m.message}</p>
              <div className="mt-4 text-end">
                {m.spam_at ? (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {m.spam_auto && <span className="badge badge-gray">{R.auto}</span>}
                    <form action={unmarkMessageSpam}>
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={m.id} />
                      <SubmitButton className="btn btn-outline btn-sm max-lg:h-11">{R.notSpam}</SubmitButton>
                    </form>
                  </div>
                ) : m.replied_at ? <span className="badge badge-mint">{t.admin.messages.replied}</span> : (
                  <div className="space-y-3 text-start">
                    <form action={replyToMessage} className="space-y-2">
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={m.id} />
                      <label className="block">
                        <span className="sr-only">{R.send}</span>
                        <textarea name="reply" rows={3} required minLength={2} maxLength={5000} className="textarea min-h-0" placeholder={R.ph} dir="auto" />
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-sm text-ink-2">
                          {R.lang}
                          <select name="lang" defaultValue={m.locale} className="select w-auto">
                            {locales.map((l) => <option key={l} value={l}>{localeMeta[l].label}</option>)}
                          </select>
                        </label>
                        <SubmitButton className="btn btn-primary btn-sm max-lg:h-11">{R.send}</SubmitButton>
                      </div>
                    </form>
                    <div className="flex flex-wrap items-center justify-end gap-x-1 gap-y-2">
                      {(sameName.get(nameKey(m.name)) ?? 0) > 1 && (
                        <form action={markMessageSpam} data-testid="spam-all">
                          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="all" value="1" />
                          <SubmitButton className="btn btn-ghost btn-sm max-lg:h-11 whitespace-normal text-start text-[#8f1e18]">
                            <span dir="auto">{fmtA(R.spamAll, { name: m.name.trim().slice(0, 40), n: sameName.get(nameKey(m.name)) ?? 0 })}</span>
                          </SubmitButton>
                        </form>
                      )}
                      <form action={markMessageSpam} data-testid="spam-one">
                        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={m.id} />
                        <SubmitButton className="btn btn-ghost btn-sm max-lg:h-11 text-[#8f1e18]">{R.spam}</SubmitButton>
                      </form>
                      <form action={markMessageReplied}>
                        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={m.id} />
                        <SubmitButton className="btn btn-ghost btn-sm max-lg:h-11">{t.admin.messages.markReplied}</SubmitButton>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
