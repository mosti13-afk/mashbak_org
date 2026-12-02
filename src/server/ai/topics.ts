import "server-only";
import { AI_TOPICS, topicOf, type AiTopic } from "@/lib/ai-topic";
import { withService } from "@/server/db";

// PLAN D113: one more for this week's count of the question's topic. The text is read here and nowhere kept; the row
// has no member. A failure never reaches the member's answer: the caller does not wait for it to matter.

/** Counts the topic of one chat question (the Asia/Jerusalem week). Returns the topic, or null when counting failed. */
export async function countTopic(question: string): Promise<AiTopic | null> {
  const topic = topicOf(question);
  try {
    await withService((c) => c.query(
      `insert into ai_topics_weekly (week, topic, n) values (date_trunc('week', now() at time zone 'Asia/Jerusalem')::date, $1, 1)
       on conflict (week, topic) do update set n = ai_topics_weekly.n + 1`,
      [topic],
    ));
    return topic;
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "ai topic count failed", error: e instanceof Error ? e.message : String(e) }));
    return null;
  }
}

/** Questions per topic over the last `weeks` weeks (this one included), most asked first; topics nobody asked about are left out. */
export async function topicCounts(weeks = 4): Promise<{ topic: AiTopic; n: number }[]> {
  const rows = (await withService((c) => c.query<{ topic: AiTopic; n: number }>(
    `select topic, sum(n)::int as n from ai_topics_weekly
      where week > date_trunc('week', now() at time zone 'Asia/Jerusalem')::date - 7 * $1::int group by topic having sum(n) > 0 order by n desc, topic`,
    [Math.min(Math.max(Math.trunc(weeks), 1), 53)],
  ))).rows;
  return rows.filter((r) => (AI_TOPICS as readonly string[]).includes(r.topic));
}
