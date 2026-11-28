import { Lock } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/shell/page";
import { Avatar } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { CountedTextarea } from "@/components/ui/CountedTextarea";
import type { Locale } from "@/i18n/config";
import type { EngagementDict, MemberDict } from "@/i18n/member";
import { displayName, fmtRelative } from "@/lib/format";
import type { AskReply, AskWithAuthor } from "@/lib/types";
import { replyAsk, setAskStatus } from "@/server/actions/asks";

/* One ask or offer with its private replies (M6; docs/plans/M4.md decision 1, task A1.3), ported from
   H/06-source-code/src/app/[locale]/app/asks/[id]/page.tsx. The author sees every reply with "Connect"; another member
   sees only the reply form (open post, not replied yet) or "You replied". getAsk returns only the replies RLS lets the
   viewer read, so another member's reply never reaches this markup. */
export function AskThread({ ask: a, replies, viewerId, locale, A, E }: {
  ask: AskWithAuthor; replies: AskReply[]; viewerId: string; locale: Locale; A: MemberDict["asks"]; E: EngagementDict["asks"];
}) {
  const mine = !!a.author && a.member_id === viewerId;
  const b = `/${locale}/app`;
  const hidden = <input type="hidden" name="locale" value={locale} />;
  const name = a.author ? displayName(a.author, locale) : E.noName;
  const head = (
    <>
      <Avatar src={a.author?.avatar_url ?? null} name={name} size={44} />
      <span className="min-w-0">
        <span className="row-title block" dir="auto">{name}</span>
        <span className="row-sub block">{a.author?.headline && <><span dir="auto">{a.author.headline}</span> · </>}{fmtRelative(a.created_at, locale)}</span>
      </span>
    </>
  );
  return (
    <>
      <article>
        {a.author ? <Link href={`${b}/members/${a.member_id}`} className="flex min-h-11 items-center gap-3">{head}</Link>
          : <div className="flex min-h-11 items-center gap-3">{head}</div>}
        <div className="mt-4 flex items-center gap-2">
          <span className={`badge ${a.kind === "ask" ? "badge-amber" : "badge-mint"}`}>{a.kind === "ask" ? A.asks : A.offers}</span>
          {a.status === "closed" && <span className="badge badge-gray">{A.closed}</span>}
        </div>
        <h1 className="mt-2 break-words t-h1" dir="auto">{a.title}</h1>
        {a.body && <p className="mt-3 whitespace-pre-line break-words text-[16px] leading-8 text-ink-2" dir="auto">{a.body}</p>}
        {!!a.tags.length && <div className="mt-3 flex flex-wrap gap-1.5">{a.tags.map((t) => <span key={t} className="chip max-w-full truncate" dir="auto">{t}</span>)}</div>}
        {mine && (
          <form action={setAskStatus} className="mt-4">
            {hidden}<input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value={a.status === "open" ? "closed" : "open"} />
            <SubmitButton className="btn btn-outline btn-sm max-sm:h-11">{a.status === "open" ? A.close : A.reopen}</SubmitButton>
          </form>
        )}
      </article>

      <section className="mt-8" aria-labelledby="ask-replies">
        <h2 id="ask-replies" className="t-h2">{mine ? `${A.repliesTitle} (${replies.length})` : A.reply}</h2>
        <p className="t-small mb-4 mt-1 flex items-center gap-1"><Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />{A.privateReplies}</p>
        {mine ? (replies.length === 0 ? <EmptyState title={A.noReplies} /> : (
          <ul className="space-y-5" data-testid="ask-replies">
            {replies.map((r) => {
              const rn = r.author ? displayName(r.author, locale) : E.noName;
              return (
                <li key={r.id}>
                  <p className="bubble whitespace-pre-line break-words bg-white text-[16px] leading-7 text-ink-2 ring-1 ring-line" dir="auto">{r.message}</p>
                  <div className="mt-3 flex items-center gap-3 px-1">
                    <Avatar src={r.author?.avatar_url ?? null} name={rn} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="row-title block text-[14px]" dir="auto">{rn}</span>
                      {r.author?.headline && <span className="row-sub block" dir="auto">{r.author.headline}</span>}
                    </span>
                    {r.author && <Link href={`${b}/members/${r.member_id}`} className="btn btn-secondary btn-sm max-sm:h-11">{A.connect}</Link>}
                  </div>
                </li>
              );
            })}
          </ul>
        )) : a.my_reply ? <p className="rounded-xl bg-mint-soft p-4 text-center text-[16px] text-green-deep">{A.youReplied}</p>
          : a.status === "open" && a.author && (
            <form action={replyAsk} className="space-y-3">
              {hidden}<input type="hidden" name="ask_id" value={a.id} />
              <CountedTextarea name="message" required min={2} max={1500} rows={4} placeholder={A.replyPh} aria-label={A.reply} dir="auto" />
              <SubmitButton className="btn btn-primary btn-lg w-full sm:w-auto">{A.reply}</SubmitButton>
            </form>
          )}
      </section>
    </>
  );
}
