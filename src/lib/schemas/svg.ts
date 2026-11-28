// Admin-provided SVG icons (docs/plans/M2.md decision 18, review R11). One allow-list sanitizer used when a setting is
// saved (src/lib/schemas/settings.ts) and again when it is rendered (src/components/site/SafeSvg.tsx). The input is
// tokenised with a strict grammar; anything outside it (comments, CDATA, doctype, processing instructions, unknown
// elements or attributes, links, event handlers, url() references, unknown entities) rejects the whole icon. The
// output is re-serialised from the tokens with every value escaped, so the browser never parses the original text.

const ELEMENTS = new Set([
  "svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "defs", "lineargradient", "radialgradient",
  "stop", "title",
]);
const ATTRIBUTES = new Set([
  "xmlns", "viewbox", "width", "height", "fill", "fill-rule", "fill-opacity", "clip-rule", "stroke", "stroke-width",
  "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset", "stroke-opacity", "opacity",
  "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "points", "transform", "offset", "stop-color",
  "stop-opacity", "gradientunits", "gradienttransform", "id", "class", "aria-hidden", "role", "focusable", "preserveaspectratio",
  "vector-effect",
]);
/** The only xmlns value accepted. */
const SVG_NS = "http://www.w3.org/2000/svg";
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const escapeAttr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeText = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Decodes the five XML entities; null on any other "&" (numeric references can hide characters). */
function decode(v: string): string | null {
  let bad = false;
  const out = v.replace(/&([a-z]*);?/gi, (m, name: string) => {
    const ch = ENTITIES[name.toLowerCase()];
    if (!ch || !m.endsWith(";")) bad = true;
    return ch ?? "";
  });
  return bad ? null : out;
}

/** An attribute value that can still reference something else or run code. */
function unsafeValue(name: string, v: string): boolean {
  const compact = v.replace(/[\s\u0000-\u001f]/g, "").toLowerCase();
  if (/url\(|javascript:|vbscript:|data:|expression\(/.test(compact)) return true;
  if (name === "xmlns") return v !== SVG_NS;
  return false;
}

const TAG = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[a-zA-Z_:][a-zA-Z0-9_:.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/;
const ATTR = /\s+([a-zA-Z_:][a-zA-Z0-9_:.-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/g;

/** The sanitised SVG markup, or null when the input is not a plain, safe SVG icon. "" stays "". */
export function sanitizeSvg(input: string | null | undefined): string | null {
  if (input == null) return null;
  const src = input.trim();
  if (src === "") return "";
  if (src.length > 20_000) return null;
  const out: string[] = [];
  const stack: string[] = [];
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    if (rest[0] !== "<") {
      const end = rest.indexOf("<");
      const raw = end === -1 ? rest : rest.slice(0, end);
      const text = decode(raw);
      if (text === null) return null;
      // Text only inside <title>; whitespace between elements is dropped.
      if (text.trim()) {
        if (stack[stack.length - 1] !== "title") return null;
        out.push(escapeText(text));
      }
      i += raw.length;
      continue;
    }
    const m = TAG.exec(rest);
    if (!m) return null; // comments, CDATA, doctype, processing instructions, malformed tags
    const [whole, closing, rawName, attrs, selfClose] = m;
    const name = rawName.toLowerCase();
    if (!ELEMENTS.has(name)) return null;
    if (stack.length === 0 && (closing || name !== "svg" || out.length)) return null; // exactly one root <svg>
    if (closing) {
      if (attrs.trim() || selfClose || stack.pop() !== name) return null;
      out.push(`</${rawName}>`);
    } else {
      const kept: string[] = [];
      const seen = new Set<string>();
      for (const a of attrs.matchAll(ATTR)) {
        const an = a[1].toLowerCase();
        if (!ATTRIBUTES.has(an) || seen.has(an)) return null;
        seen.add(an);
        const value = decode(a[2] ?? a[3] ?? "");
        if (value === null || unsafeValue(an, value)) return null;
        kept.push(` ${a[1]}="${escapeAttr(value)}"`);
      }
      out.push(`<${rawName}${kept.join("")}${selfClose ? "/" : ""}>`);
      if (!selfClose) stack.push(name);
    }
    i += whole.length;
    if (stack.length === 0 && i < src.length && src.slice(i).trim()) return null; // nothing after the root
    if (stack.length === 0) break;
  }
  return stack.length === 0 && out.length ? out.join("") : null;
}

/** True for "" (no icon) or a plain, safe SVG icon. */
export const isSafeSvgMarkup = (v: string) => sanitizeSvg(v) !== null;
