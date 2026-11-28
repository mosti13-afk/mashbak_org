/**
 * Messages that carry what one member wrote to another (or a private reply), SEC-05 (16 Nov 2026). The send log keeps
 * their channel, template, recipient and delivery, but Admin does not show their subject or text once the send is
 * final: the team runs delivery without reading members' private words. Pending rows keep the text for retries.
 * (Clearing the stored text after the final status is the outbox's part: see the review notes, package A.)
 */
export const PRIVATE_TEMPLATES: readonly string[] = ["connection_request", "job_application", "job_application_update", "ask_reply", "contact_reply"];

export function hidesLogText(template: string | null | undefined, status: string): boolean {
  return !!template && PRIVATE_TEMPLATES.includes(template) && status !== "pending";
}
