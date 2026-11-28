// Link allow-list for model output (docs/plans/M5.md decision 13, CL-13): [label](href) becomes label unless href is one
// of the links written into the prompt (allowedLinks). External links are dropped the same way (they are never allowed).
// One pass over the text, each character handled once (lesson i); at most HOLD characters are held back after "[".

/** Characters held back after "[" before the text is let through. */
export const HOLD = 400;

type State = "text" | "label" | "close" | "href";

/** A streaming filter: push() returns what may be emitted now, end() what is left. */
export function createLinkFilter(allowed: Set<string>) {
  let state: State = "text";
  let held = ""; // from "[" up to here
  let label = "";
  let href = "";

  // Too long to be a link: let the text through without its "[", so no markdown link can form from it later.
  const overflow = () => { const s = held.slice(1); reset(); return s; };
  const reset = () => { state = "text"; held = ""; label = ""; href = ""; };
  const giveUp = () => { const s = held; reset(); return s; };

  function step(ch: string): string {
    switch (state) {
      case "text":
        if (ch === "[") { state = "label"; held = "["; return ""; }
        return ch;
      case "label":
        if (ch === "[") { const s = giveUp(); state = "label"; held = "["; return s; }
        if (ch === "\n") return giveUp() + ch;
        held += ch;
        if (ch === "]") { state = "close"; return ""; }
        label += ch;
        return held.length > HOLD ? overflow() : "";
      case "close":
        if (ch === "(") { state = "href"; held += ch; return ""; }
        return giveUp() + step(ch); // "[label]" without a link; ch starts afresh (it may be "[")
      case "href":
        if (ch === ")") {
          const out = allowed.has(href) ? `[${label}](${href})` : label;
          reset();
          return out;
        }
        if (ch === " " || ch === "\n" || ch === "\t" || ch === "\r") return giveUp() + ch; // not a link (no spaces in our paths)
        held += ch;
        href += ch;
        return held.length > HOLD ? overflow() : "";
    }
  }

  return {
    push(chunk: string): string {
      let out = "";
      for (const ch of chunk) out += step(ch);
      return out;
    },
    end(): string {
      return giveUp();
    },
  };
}

/** Pure, linear. */
export function filterLinks(text: string, allowed: Set<string>): string {
  const f = createLinkFilter(allowed);
  return f.push(text) + f.end();
}

/** Single-pass state machine; holds back at most HOLD characters after "[". */
export function linkFilterStream(allowed: Set<string>): TransformStream<string, string> {
  const f = createLinkFilter(allowed);
  return new TransformStream<string, string>({
    transform(chunk, controller) {
      const out = f.push(chunk);
      if (out) controller.enqueue(out);
    },
    flush(controller) {
      const out = f.end();
      if (out) controller.enqueue(out);
    },
  });
}
