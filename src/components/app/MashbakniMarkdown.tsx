import Link from "next/link";
import type { ReactNode } from "react";

// Mashbakni answers as safe markdown (docs/plans/M5.md decision 13, lesson i): paragraphs, "-" / "*" / "1." lists,
// **bold** and links whose href starts with /ar/, /en/ or /he/ (rendered with next/link). Everything else is plain
// text; HTML is never interpreted. A single pass with bounded look-ahead (no backtracking regex); a message longer than
// MAX_MARKDOWN characters renders as plain text. Replaces the reference's regex Markdown in Mashbakni.tsx.
//
// Presentation (Mostafa, 14 Nov 2026: answers that mix Arabic and English "feel like homework", "need to be better
// formatted, aligned, organized"; the words were fine). What changed is how an answer is drawn, never its text:
//  - every block (paragraph, heading, list line) gets its own reading direction from the letters it is made of
//    (dirOf), and stays aligned to the side of the bubble (.bidi), so an English job title inside an Arabic answer
//    reads left to right and an Arabic sentence that opens with an English name still reads right to left;
//  - a list line that opens with a name (a link or bold) and a separator is drawn as a small card: the name on its own
//    line, the reason under it in smaller text (leadOf);
//  - "# heading" lines are small headings instead of ordinary lines; a drafted message (« ») stands apart as a quote;
//  - lists have a mint dot or a numbered badge instead of browser bullets.

export const MAX_MARKDOWN = 8000;
/** Look-ahead for "]" and ")" after "[": the same 400 as the server's link filter. */
const LOOK = 400;

export type Inline = { t: "text"; v: string } | { t: "bold"; v: string } | { t: "link"; v: string; href: string };
export type Block = { t: "p"; lines: Inline[][] } | { t: "h"; line: Inline[] } | { t: "ul" | "ol"; items: Inline[][] } | { t: "plain"; v: string };

const INTERNAL = /^\/(ar|en|he)\/[^\s()<>"'`\\]*$/;
const LIST = /^\s{0,3}([-*•]|\d{1,3}[.)])\s+/;

/** Inline tokens of one line: each position is visited once; "]" and ")" are searched at most LOOK characters ahead. */
export function inline(s: string): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const flush = () => { if (text) { out.push({ t: "text", v: text }); text = ""; } };
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "*" && s[i + 1] === "*") {
      const end = s.indexOf("**", i + 2);
      if (end > i + 2) {
        flush();
        // "**[Name](/ar/app/members/ID)**": a link that was also made bold is a link (links are bold already)
        const inner = s.slice(i + 2, end);
        const parts = inner[0] === "[" && inner.endsWith(")") ? inline(inner) : null;
        out.push(parts && parts.length === 1 && parts[0].t === "link" ? parts[0] : { t: "bold", v: inner });
        i = end + 2;
        continue;
      }
      if (end === -1) { text += s.slice(i); break; } // no closing "**" anywhere after: the rest is text (stays linear)
      text += "**"; i += 2; continue; // "****"
    }
    if (ch === "[") {
      const close = s.slice(i + 1, i + 1 + LOOK).indexOf("]");
      if (close >= 0 && s[i + 2 + close] === "(") {
        const start = i + 3 + close;
        const end = s.slice(start, start + LOOK).indexOf(")");
        if (end >= 0) {
          const label = s.slice(i + 1, i + 1 + close);
          const href = s.slice(start, start + end);
          if (label && !label.includes("[") && INTERNAL.test(href)) {
            flush();
            out.push({ t: "link", v: label, href });
            i = start + end + 1;
            continue;
          }
        }
      }
    }
    text += ch;
    i++;
  }
  flush();
  return out;
}

/** Blocks: blank lines separate paragraphs; a run of list lines is one list (ordered by its first line). */
export function parseMarkdown(text: string): Block[] {
  const src = text.replace(/\r\n?/g, "\n");
  if (src.length > MAX_MARKDOWN) return [{ t: "plain", v: src }];
  const blocks: Block[] = [];
  let para: Inline[][] = [];
  let list: { t: "ul" | "ol"; items: Inline[][] } | null = null;
  const end = () => {
    if (para.length) blocks.push({ t: "p", lines: para });
    if (list) blocks.push(list);
    para = []; list = null;
  };
  for (const raw of src.split("\n")) {
    const heading = /^#{1,6}\s+/.exec(raw);
    const line = heading ? raw.slice(heading[0].length) : raw;
    if (!line.trim()) { end(); continue; }
    if (heading) { end(); blocks.push({ t: "h", line: inline(line.replace(/\s+#+\s*$/, "")) }); continue; }
    const m = LIST.exec(line);
    if (m) {
      const t = /\d/.test(m[1]) ? "ol" : "ul";
      if (para.length) { blocks.push({ t: "p", lines: para }); para = []; }
      if (!list || list.t !== t) { if (list) blocks.push(list); list = { t, items: [] }; }
      list.items.push(inline(line.slice(m[0].length)));
    } else {
      if (list) { blocks.push(list); list = null; }
      para.push(inline(line));
    }
  }
  end();
  return blocks;
}

const textOf = (parts: Inline[]) => parts.map((p) => p.v).join("");

/** Reading direction of a block, by the letters it is made of and not by its first letter: an Arabic sentence that
    opens with an English name is still an Arabic sentence. Right to left when Arabic or Hebrew letters are at least
    a third of the letters (the first 600 characters decide). */
export function dirOf(text: string): "rtl" | "ltr" {
  let rtl = 0;
  let ltr = 0;
  for (let i = 0; i < text.length && i < 600; i++) {
    const c = text.charCodeAt(i);
    if ((c >= 0x590 && c <= 0x8ff) || (c >= 0xfb1d && c <= 0xfdff) || (c >= 0xfe70 && c <= 0xfefc)) rtl++;
    else if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 0xc0 && c <= 0x24f)) ltr++;
  }
  return rtl > 0 && rtl * 2 >= ltr ? "rtl" : "ltr";
}

/** A list line that opens with a name (a link or bold) followed by a separator: the name and the rest. Null for any
    other line, and for a name with nothing after it. */
export function leadOf(parts: Inline[]): { title: Inline; rest: Inline[] } | null {
  const [first, second, ...more] = parts;
  if (!first || first.t === "text" || !second || second.t !== "text") return null;
  const sep = /^\s*[:\uFF1A\u060C,;\-\u2013\u2014]\s*/.exec(second.v);
  if (!sep) return null;
  const v = second.v.slice(sep[0].length);
  const rest: Inline[] = v ? [{ t: "text", v }, ...more] : more;
  return rest.length ? { title: first, rest } : null;
}

function Inlines({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) =>
    p.t === "text" ? <span key={i}>{p.v}</span>
    : p.t === "bold" ? <strong key={i} className="font-bold text-ink"><bdi>{p.v}</bdi></strong>
    : <Link key={i} href={p.href} className="font-bold text-navy underline decoration-mint/70 decoration-1 underline-offset-4 hover:decoration-2"><bdi>{p.v}</bdi></Link>,
  );
}

export function MashbakniMarkdown({ text }: { text: string }) {
  const blocks = parseMarkdown(text);
  const nodes: ReactNode[] = blocks.map((b, bi) => {
    if (b.t === "plain") return <p key={bi} className="whitespace-pre-wrap">{b.v}</p>;
    if (b.t === "h") {
      return <h3 key={bi} dir={dirOf(textOf(b.line))} className="bidi mb-1.5 mt-4 text-[14px] font-bold leading-6 text-navy first:mt-0"><Inlines parts={b.line} /></h3>;
    }
    if (b.t === "p") {
      const all = b.lines.map(textOf).join(" ");
      // A drafted message (the prompt wraps it in « ») stands apart from the explanation around it
      const quote = all.trimStart().startsWith("«");
      return (
        <p key={bi} dir={dirOf(all)} className={quote ? "bidi my-3 rounded-[20px] border-s-[3px] border-mint bg-white px-3.5 py-2.5 first:mt-0 last:mb-0" : "bidi my-3 first:mt-0 last:mb-0"}>
          {b.lines.map((l, li) => <span key={li}>{li > 0 && <br />}<Inlines parts={l} /></span>)}
        </p>
      );
    }
    const Tag = b.t;
    return (
      <Tag key={bi} role="list" className="my-3 space-y-2 first:mt-0 last:mb-0">
        {b.items.map((it, ii) => {
          const lead = leadOf(it);
          const mark = b.t === "ol"
            ? <span aria-hidden className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-mint-soft text-[12px] font-bold text-navy" dir="ltr">{ii + 1}</span>
            : <span aria-hidden className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-mint" />;
          return lead ? (
            <li key={ii} className="flex gap-2.5 rounded-[20px] bg-white px-3.5 py-2.5 ring-1 ring-line">
              {b.t === "ol" && mark}
              <span className="min-w-0 flex-1">
                <span dir={dirOf(lead.title.v)} className="bidi block"><Inlines parts={[lead.title]} /></span>
                <span dir={dirOf(textOf(lead.rest))} className="bidi mt-0.5 block text-[14px] leading-6 text-ink-2"><Inlines parts={lead.rest} /></span>
              </span>
            </li>
          ) : (
            <li key={ii} className="flex gap-2.5">
              {mark}
              <span dir={dirOf(textOf(it))} className="bidi block min-w-0 flex-1"><Inlines parts={it} /></span>
            </li>
          );
        })}
      </Tag>
    );
  });
  return <>{nodes}</>;
}
