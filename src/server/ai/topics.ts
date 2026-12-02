import "server-only";
import { AI_TOPICS, topicOf, type AiTopic } from "@/lib/ai-topic";
import { withService } from "@/server/db";

// PLAN D113: one more for today's count of the question's topic. The text is read here and nowhere kept; the row has
// no member. A failure never reaches the member's answer: the caller does not wait for it to matter.

/** Counts the topic of one chat question (the Asia/Jerusalem day). Returns the topic, or null when counting failed. */
export async function countTopic(question: string): Promise<AiTopic | null> {
  const topic = topicOf(question);
  try {
    await withService((c) => c.query(
      `insert into ai_topics_daily (day, topic, n) values ((now() at time zone 'Asia/Jerusalem')::date, $1, 1)
       on conflict (day, topic) do update set n = ai_topics_daily.n + 1`,
      [topic],
    ));
    return topic;
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "ai topic count failed", error: e instanceof Error ? e.message : String(e) }));
    return null;
  }
}

/** Questions per topic over the last `days` days, most asked first; topics nobody asked about are left out. */
export async function topicCounts(days = 30): Promise<{ topic: AiTopic; n: number }[]> {
  const rows = (await withService((c) => c.query<{ topic: AiTopic; n: number }>(
    `select topic, sum(n)::int as n from ai_topics_daily
      where day > (now() at time zone 'Asia/Jerusalem')::date - $1::int group by topic having sum(n) > 0 order by n desc, topic`,
    [Math.min(Math.max(Math.trunc(days), 1), 366)],
  ))).rows;
  return rows.filter((r) => (AI_TOPICS as readonly string[]).includes(r.topic));
}
