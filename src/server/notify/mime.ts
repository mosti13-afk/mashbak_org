// Pure MIME builder for Graph sendMail in MIME format (docs/plans/M4.md decision 13): multipart/alternative with the
// text and HTML parts, UTF-8 and base64, CRLF line ends, RFC 2047 encoded subject, plus extra headers such as
// List-Unsubscribe. Header values lose CR and LF, so no input can add a header of its own.

const CRLF = "\r\n";
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

/** base64 wrapped at 76 characters. */
function base64Lines(s: string): string {
  return (Buffer.from(s, "utf8").toString("base64").match(/.{1,76}/g) ?? [""]).join(CRLF);
}

/** RFC 2047 encoded words (UTF-8, B), at most 45 bytes each so every word stays under 75 characters; folded. */
export function encodeHeaderWord(value: string): string {
  const v = oneLine(value);
  if (/^[\x20-\x7e]*$/.test(v)) return v;
  const words: string[] = [];
  let chunk = "";
  for (const ch of v) {
    if (Buffer.byteLength(chunk + ch, "utf8") > 45) {
      words.push(chunk);
      chunk = "";
    }
    chunk += ch;
  }
  if (chunk) words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${Buffer.from(w, "utf8").toString("base64")}?=`).join(`${CRLF} `);
}

export function buildMime(m: {
  from: string; to: string; subject: string; html: string; text: string; replyTo?: string | null; headers?: Record<string, string>;
}): string {
  const boundary = `mashbak-${Buffer.from(`${m.to}|${m.subject}|${m.text.length}|${m.html.length}`).toString("hex").slice(0, 24)}-alt`;
  const head: string[] = [
    `From: ${oneLine(m.from)}`,
    `To: ${oneLine(m.to)}`,
    ...(m.replyTo ? [`Reply-To: ${oneLine(m.replyTo)}`] : []),
    `Subject: ${encodeHeaderWord(m.subject)}`,
    "MIME-Version: 1.0",
  ];
  for (const [name, value] of Object.entries(m.headers ?? {})) {
    if (/^[A-Za-z0-9-]+$/.test(name)) head.push(`${name}: ${oneLine(value)}`);
  }
  head.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
  const part = (type: string, body: string) =>
    [`--${boundary}`, `Content-Type: ${type}; charset=UTF-8`, "Content-Transfer-Encoding: base64", "", base64Lines(body)].join(CRLF);
  return [head.join(CRLF), "", part("text/plain", m.text), part("text/html", m.html), `--${boundary}--`, ""].join(CRLF);
}
