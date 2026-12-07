# Security incident procedure (mashbak.org)

The privacy policy (version 2.1, PLAN D117) promises "a written procedure for handling security incidents, including reporting to the Privacy Protection Authority and to the people affected when the law requires it". This is that procedure. It sits under Co-Impact's own data security procedure: where the two differ, Co-Impact's wins, and the reporting decision is always Co-Impact's.

## People

| Role | Who | Does |
|---|---|---|
| Incident owner | The product owner | Opens the incident, keeps the record, informs Co-Impact management |
| Technical lead | The developer | Contains, investigates, fixes, restores |
| Legal and data protection | Co-Impact's legal and data protection staff | Decide whether and how to report to the Privacy Protection Authority and to the people affected |

Names and phone numbers are in the incident record template on Co-Impact's drive (this repository is public). Each one names a stand-in when away. Claude may help with steps 2 to 4 only when the product owner or the developer asks, and never reports to anyone outside Co-Impact on its own.

## What counts

Any event that put members' or applicants' information at risk, or may have: someone reached data they should not have (an admin page, another member's CV, phone or private profile parts), a secret was exposed (a key in a log, a screenshot, a chat or a commit), an admin account or a mailbox was taken over, data was lost or changed and could not be restored, a provider (Google Cloud, Microsoft 365, Meta, Dualhook, Twilio, Anthropic, Google Workspace) reports an incident that touches our data, or a message went to the wrong people.

Where it is noticed: the alert emails (5xx, error logs, uptime; to the developer and mashbak@co-impact.org.il), a member's or admin's report to info@mashbak.org, the admin audit log, the WhatsApp inbox, or a provider's notice.

## Steps

1. **Open (within the hour of noticing).** The product owner or the developer writes down in the incident record (below): what was seen, when, by whom, and which systems and people may be involved. Tell the other one at once.
2. **Contain (as soon as possible, same day).** Pick what fits; each step is reversible:
   - A leaked secret: create a new key at the provider (Microsoft, Meta, Dualhook, Twilio, Anthropic, Google), add it as a new version in Secret Manager (`--project mashbak-514315`, by a hidden prompt), deploy (deploys read the `:latest` version, so later pushes keep it), then revoke the old key at the provider and disable the old version. For the WhatsApp webhook path key, change the webhook URL in Dualhook after the deploy (`docs/PLAN.md` D90).
   - A bad release: send traffic back to the previous revision (`deploy/README.md`, "Rollback (code)").
   - Sign everyone out: as the owner login `mashbak_prod_owner` (the web login cannot, under row-level security), `update users set session_version = session_version + 1;` (one member: the same with `where id = …`).
   - Stop WhatsApp sending: deploy with `WHATSAPP_PAUSED=1` (PLAN D89); members then get those messages by email. A push to `main` deploys again without the pause (the GitHub deploy does not carry it), so hold merges to `main` until it is lifted, or add `WHATSAPP_PAUSED: 1` to the deploy workflow's environment in a reviewed commit.
   - A taken-over admin: remove the role in Admin, sign the account out, change the Google or Microsoft password and second factor.
   - Data lost or changed: restore Cloud SQL to a point in time (backups daily, 7 days of point-in-time recovery) into a new instance, compare, then copy back what is needed.
3. **Investigate (within 2 days).** From Cloud Logging (request logs, about 30 days), the admin audit log, `message_log`, and the provider's own logs: what information, how many people, since when, whether it was copied or only reachable, and whether it is still reachable.
4. **Fix.** Close the cause in code or configuration on a branch, with a regression test, through the review gate (`docs/WORKFLOW.md` section 4), then deploy.
5. **Decide on reporting (as early as the facts allow, the same day for anything serious).** The product owner gives the record to Co-Impact's legal and data protection staff. They decide, by the Protection of Privacy Law as amended by Amendment 13 and the Protection of Privacy (Data Security) Regulations, whether to report to the Privacy Protection Authority and whether and how to tell the people affected. A serious incident is reported without delay, as the regulations require. Messages to members go out only with the product owner's yes, in Arabic, Hebrew and English, through the usual channels (BCC for any email to many people).
6. **Close.** Write in the record what happened, what was done, what changed so it does not happen again, and the reporting decision. Add a line to `docs/PLAN.md` (decisions or risks) when the fix changes the product.

## Incident record

One file per incident, kept by the product owner in Co-Impact's drive (not in this repository, since it may hold personal information). Fields: number and date; who noticed and how; systems and providers involved; information involved and number of people; timeline (noticed, contained, fixed, closed); containment and fix; reporting decision, by whom and when; what was sent to members; lessons. Records are kept for at least three years.

## Practice

Once a year, and after a big change to the platform, walk through one made-up incident with the product owner, the developer and the legal colleagues, and update this file.

## Passing a CV to a partner company or an employer

The privacy policy (section "Sharing") promises that a CV goes to a partner company or an employer only with the member's consent, for one job and one employer. The member gives or refuses that consent once in the app (PLAN D118): Home asks a member who has a CV, and the private "CV and phone" part of the profile has a switch to change it at any time. The answer and its time are on the profile (`cv_share`, `cv_share_at`). The team does it this way:

1. Before passing a member's CV, open the member in Admin > Members. The "CV" card shows the consent and since when. Pass the CV only when it says "Agreed". "Not agreed" or "Not answered yet" means no; for a member who has not answered, the team may ask once in writing (WhatsApp in the Admin inbox, or email from info@mashbak.org) and keeps that yes the same way.
2. Open the CV from the same card, so the copy sent is the current one.
3. Send it to the company's named contact for that job only, never as a list or a file of several members.
4. Note the transfer (date, member, job, company, who sent it) in the team's tracker on Co-Impact's drive or monday, and keep the note three years. A member may ask which employers received their CV: the answer comes from this tracker.
5. A member who switches the consent off is not passed on again; transfers already made stay with the employer under its own policy, as the privacy policy says.
