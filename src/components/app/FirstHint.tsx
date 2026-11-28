import { cookies } from "next/headers";
import { HINTS_COOKIE } from "@/lib/hints";
import { FirstHintBox } from "./FirstHintBox";

// One line that says what a section is for, the first time a member opens it (member experience review, 13 Nov 2026:
// it replaces the six-step tour that ran before the member had seen anything). Since the review of 16 Nov 2026 only
// the Members page keeps one (UX-12), and "Got it" is kept in a cookie read here on the server (PERF-11): the line is
// in the first HTML or not at all, so the page no longer jumps down after it loads.
export async function FirstHint({ id, text, ok }: { id: string; text: string; ok: string }) {
  const seen = ((await cookies()).get(HINTS_COOKIE)?.value ?? "").split(",").includes(id);
  if (seen) return null;
  return <FirstHintBox id={id} text={text} ok={ok} />;
}
