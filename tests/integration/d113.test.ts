import { afterAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { countTopic, topicCounts } from "@/server/ai/topics";
import { service } from "./helpers";

// PLAN D113: Mashbakni's questions are counted by topic for the team. The count has no text and no member.
afterAll(async () => {
  await closePools();
});

describe("topics of questions to Mashbakni (D113)", () => {
  it("the table holds a week, a topic and a number, nothing that points to a member or a question", async () => {
    const cols = (await service<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'ai_topics_weekly' order by ordinal_position",
    )).rows.map((r) => r.column_name);
    expect(cols).toEqual(["week", "topic", "n"]);
  });

  it("each question adds one to this week's count of its topic", async () => {
    const before = Object.fromEntries((await topicCounts(1)).map((r) => [r.topic, r.n]));
    expect(await countTopic("كيف أستعد لمحادثة عن الراتب؟")).toBe("salary");
    expect(await countTopic("How do I negotiate my salary?")).toBe("salary");
    expect(await countTopic("شكرًا")).toBe("other");
    const after = Object.fromEntries((await topicCounts(1)).map((r) => [r.topic, r.n]));
    expect(after.salary).toBe((before.salary ?? 0) + 2);
    expect(after.other).toBe((before.other ?? 0) + 1);
    // The week is the Monday of the week in Israel, so a count does not line up with one member's day
    const weeks = (await service<{ dow: number }>("select distinct extract(isodow from week)::int as dow from ai_topics_weekly")).rows.map((r) => r.dow);
    expect(weeks).toEqual([1]);
    // Most asked first
    const list = await topicCounts(4);
    expect(list.map((r) => r.n)).toEqual([...list.map((r) => r.n)].sort((a, z) => z - a));
  });

  it("members of the app role cannot write the count", async () => {
    const can = (await service<{ ok: boolean }>("select has_table_privilege('mashbak_app', 'public.ai_topics_weekly', 'INSERT') as ok")).rows[0].ok;
    expect(can).toBe(false);
  });
});
