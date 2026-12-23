"use client";

import { Check, QrCode, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { TablesDict } from "@/i18n/event-tables";
import { fmtTime } from "@/lib/format";
import { confirmTicket, scanTicket } from "@/server/actions/door-scan";
import { giveTable } from "@/server/actions/event-tables";
import { buzz } from "@/lib/haptics";

/* The door scanner (PLAN D97; Mostafa, 23 Nov 2026). One button opens the camera inside the page; it stays open from one
   ticket to the next: a code is read, the name is shown, the helper confirms (Enter works), and the camera reads again.
   The browser's own QR reader is used where it exists (Chrome on Android); elsewhere (Safari on iPhone) the picture is
   read by jsQR, loaded only when the scanner opens. The camera is released when the scanner closes or the tab is
   hidden. Nothing is checked in without the confirm button, and every answer comes from the server.
   The camera is allowed on the two scanner pages only (next.config.ts). The policy belongs to the document as first
   loaded, so a helper who reached this page by an in-app link is reloaded onto it with ?scan=1, and the scanner opens. */

export interface ScannerLabels {
  scan: string; hint: string; starting: string; denied: string; looking: string; failed: string; another: string; byName: string;
  close: string; confirm: string; ok: string; dup: string; bad: string; waitlist: string; counted: string;
  tables: TablesDict["door"];
}

/** The ticket's table (PLAN D127): undefined while the event has no tables to show, null when this person has none. */
type Table = number | null | undefined;

type State =
  | { s: "starting" | "scanning" | "looking" | "nocamera" | "bad" | "failed" }
  | { s: "found"; code: string; name: string; table: Table }
  | { s: "ok"; code: string; name: string; table: Table }
  | { s: "waitlist"; name: string }
  | { s: "dup"; code: string; name: string; at: string | null; table: Table };

type Detector = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> };
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };
type Reader = (video: HTMLVideoElement) => Promise<string | null>;

/** How long the ticket just handled is ignored while it is still in front of the camera. */
const SAME_TICKET_MS = 6000;
const READ_EVERY_MS = 160;
const AFTER_OK_MS = 1400;
/** What a ticket can hold: the door link or the bare 16-character code. Anything else in front of the camera (a poster's
 *  QR, a Wi-Fi code) is passed over without asking the server and without stopping the camera (review of D97). */
const TICKETISH = /(?:^|[/=?&#\s])[0-9a-f]{4}\s?[0-9a-f]{4}\s?[0-9a-f]{4}\s?[0-9a-f]{4}\s*$/i;

/** False when this document was loaded with the camera switched off by its Permissions-Policy (Chromium tells; Safari
 *  has no such API and does not apply the header to the camera, so it answers true). */
function cameraAllowed(): boolean {
  const d = document as Document & { permissionsPolicy?: { allowsFeature(f: string): boolean }; featurePolicy?: { allowsFeature(f: string): boolean } };
  const p = d.permissionsPolicy ?? d.featurePolicy;
  try {
    return p ? p.allowsFeature("camera") : true;
  } catch {
    return true;
  }
}

async function makeReader(canvas: HTMLCanvasElement): Promise<Reader> {
  const BD = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  let native: Detector | null = null;
  try {
    const formats = BD ? await BD.getSupportedFormats?.() : null;
    if (BD && (!formats || formats.includes("qr_code"))) native = new BD({ formats: ["qr_code"] });
  } catch { /* no native reader */ }
  let jsqr: typeof import("jsqr").default | null = null;
  return async (video) => {
    if (native) {
      try {
        return (await native.detect(video))[0]?.rawValue ?? null;
      } catch {
        native = null; // some phones list the reader and then refuse the frame: read the picture ourselves from now on
      }
    }
    jsqr ??= (await import("jsqr")).default;
    // The centre square of the picture, at most 480 px a side: enough for a ticket held at arm's length
    const side = Math.min(video.videoWidth, video.videoHeight);
    if (!side) return null;
    const w = Math.min(480, side);
    canvas.width = w;
    canvas.height = w;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, w, w);
    return jsqr(ctx.getImageData(0, 0, w, w).data, w, w, { inversionAttempts: "dontInvert" })?.data || null;
  };
}

export function DoorScanner({ locale, eventId, labels, checked, total, byName, triggerClass = "btn btn-primary btn-lg w-full" }: {
  locale: Locale; eventId: string; labels: ScannerLabels; checked: number; total: number;
  /** Where "Search by name" leads: a field on this page to focus, or another page */
  byName: { focus: string } | { href: string };
  triggerClass?: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const asked = params.get("scan") === "1";
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const confirmBtn = useRef<HTMLButtonElement>(null);
  const stream = useRef<MediaStream | null>(null);
  /** Every start and every stop moves it on: a camera granted after its scanner closed, or a second start while the
   *  first is still asking, finds a newer number and lets its stream go at once (review of D97). */
  const generation = useRef(0);
  const againBtn = useRef<HTMLButtonElement>(null);
  const reader = useRef<Reader | null>(null);
  const last = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const changed = useRef(false);
  const [state, setState] = useState<State>({ s: "starting" });
  const [count, setCount] = useState({ checked, total });
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);

  const stopCamera = useCallback(() => {
    generation.current++;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  const startCamera = useCallback(async () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    const gen = ++generation.current;
    setState({ s: "starting" });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera API");
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      // Closed, hidden or started again while the phone was asking for permission: let this camera go
      if (gen !== generation.current || document.hidden || !dialog.current?.open || !video.current || !canvas.current) return s.getTracks().forEach((t) => t.stop());
      stream.current = s;
      video.current.srcObject = s;
      await video.current.play().catch(() => undefined);
      reader.current ??= await makeReader(canvas.current);
      if (gen === generation.current) setState({ s: "scanning" });
    } catch {
      if (gen !== generation.current) return;
      stopCamera();
      setState({ s: "nocamera" });
    }
  }, [stopCamera]);

  const open = useCallback((reloaded = false) => {
    if (!dialog.current || dialog.current.open) return;
    // Reached by an in-app link: this document may not use the camera, so load the page itself and open from there.
    // Once only: after that reload a refused camera shows "could not open the camera" (no reload loop), and replace()
    // leaves no extra step for Back (review of D97).
    if (!reloaded && !cameraAllowed()) {
      const u = new URL(window.location.href);
      u.searchParams.set("scan", "1");
      window.location.replace(u.toString());
      return;
    }
    last.current = { code: "", at: 0 };
    setCount({ checked, total }); // the page's own count, which may be newer than the last time the scanner was open
    dialog.current.showModal();
    void startCamera();
  }, [checked, total, startCamera]);

  // ?scan=1: opened by the reload above. Taken out of the address (the rest of it, such as ?tab=checkin, stays) so a
  // later reload does not open it again
  useEffect(() => {
    if (!asked) return;
    const rest = new URLSearchParams(params.toString());
    rest.delete("scan");
    router.replace(rest.size ? `${path}?${rest.toString()}` : path, { scroll: false });
    const t = setTimeout(() => open(true), 0); // after this render, once the dialog element is in place
    return () => clearTimeout(t);
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every way of closing (the button, Escape, "Search by name") ends here, through the dialog's own close event
  const onClosed = () => {
    stopCamera();
    setState({ s: "starting" }); // no read loop runs while closed, and nothing old shows when it opens again
    if (changed.current) {
      changed.current = false;
      router.refresh(); // the list and the count behind the scanner
    }
  };
  const close = () => dialog.current?.close();

  const lookUp = useCallback(async (raw: string) => {
    setState({ s: "looking" });
    try {
      setFull(false);
      const t = await scanTicket({ locale, eventId, raw });
      if (t.kind === "bad") return setState({ s: "bad" });
      last.current = { code: t.code, at: Date.now() };
      if (t.state === "waitlist") return setState({ s: "waitlist", name: t.name });
      if (t.state === "in") return setState({ s: "dup", code: t.code, name: t.name, at: t.at, table: t.table });
      setState({ s: "found", code: t.code, name: t.name, table: t.table });

    } catch {
      setState({ s: "failed" });
    }
  }, [locale, eventId]);

  // Someone without a table takes a free place, only on this button
  const seat = async (code: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await giveTable({ locale, eventId, code });
      if (r.no !== null) {
        changed.current = true;
        setState((cur) => ("table" in cur && cur.code === code ? { ...cur, table: r.no } : cur));
      } else if (r.full) setFull(true);
      else setState({ s: "failed" });
    } catch {
      setState({ s: "failed" });
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (code: string, table: Table) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await confirmTicket({ locale, eventId, raw: code });
      last.current = { code, at: Date.now() };
      if (r.kind === "bad") setState({ s: "bad" });
      else if (r.kind === "waitlist") setState({ s: "waitlist", name: r.name });
      else {
        changed.current = true;
        if (r.checked !== undefined && r.total !== undefined) setCount({ checked: r.checked, total: r.total });
        setState(r.kind === "ok" ? { s: "ok", code, name: r.name, table } : { s: "dup", code, name: r.name, at: null, table });
      }
    } catch {
      setState({ s: "failed" });
    } finally {
      setBusy(false);
    }
  };

  const tableName = (n: number) => labels.tables.table.replace("{n}", String(n));
  const again = () => {
    if (stream.current) setState({ s: "scanning" });
    else void startCamera();
  };

  // Read the picture while the scanner is waiting for a ticket
  useEffect(() => {
    if (state.s !== "scanning") return;
    let reading = false;
    const tick = async () => {
      const v = video.current;
      if (reading || !v || !reader.current || v.readyState < 2) return;
      reading = true;
      try {
        const raw = await reader.current(v);
        // The ticket just handled is still in front of the camera: wait for the next one
        if (raw && TICKETISH.test(raw) && !(last.current.code && raw.toLowerCase().replace(/\s+/g, "").includes(last.current.code) && Date.now() - last.current.at < SAME_TICKET_MS)) {
          clearInterval(timer);
          buzz("read");
          void lookUp(raw);
        }
      } catch { /* a frame that could not be read: the next one is 160 ms away */ } finally {
        reading = false;
      }
    };
    const timer = setInterval(() => void tick(), READ_EVERY_MS);
    return () => clearInterval(timer);
  }, [state.s, lookUp]);

  const noTable = "table" in state && state.table === null;
  // After a confirmed ticket the camera reads again on its own; the confirm button takes the focus so Enter confirms, and
  // after a refused ticket "Another ticket" does
  useEffect(() => {
    if (state.s === "found") confirmBtn.current?.focus();
    // D116 (UI-25): a refused ticket buzzes twice, so the helper at the door feels it without looking
    if (state.s === "dup" || state.s === "waitlist" || state.s === "bad" || state.s === "failed") { againBtn.current?.focus(); buzz("error"); }
    if (state.s !== "ok" || noTable) return; // without a table: stay, so the helper can give one
    const t = setTimeout(() => setState((cur) => (cur.s === "ok" ? { s: "scanning" } : cur)), AFTER_OK_MS);
    return () => clearTimeout(t);
  }, [state.s, noTable]);

  // A hidden tab lets the camera go; coming back asks for it again
  useEffect(() => {
    const onVisibility = () => {
      if (!dialog.current?.open) return;
      if (document.hidden) stopCamera();
      else if (!stream.current) void startCamera();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  const searchByName = () => {
    close();
    if ("href" in byName) return router.push(byName.href);
    const field = document.getElementById(byName.focus);
    field?.scrollIntoView({ block: "center" });
    field?.focus();
  };

  // The colours of Notice (components/ui): mint for done, red for refused, amber for "look at this"
  const tone = state.s === "ok" ? "bg-mint-soft text-green-deep" : state.s === "bad" || state.s === "failed" ? "bg-[#fdeceb] text-[#8f1e18]" : "bg-[#fdf6e3] text-sand-ink";
  return (
    <>
      <button type="button" className={triggerClass} onClick={() => open()} data-testid="door-scan">
        <QrCode className="h-5 w-5" aria-hidden />{labels.scan}
      </button>
      <dialog
        ref={dialog} aria-labelledby={titleId} onClose={onClosed} data-testid="door-scanner" data-state={state.s}
        className="m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-white p-0 text-ink backdrop:bg-navy-ink/40 sm:m-auto sm:h-auto sm:w-[min(92vw,460px)] sm:rounded-[var(--radius-card)] sm:border sm:border-line"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <h2 id={titleId} className="text-[16px] font-bold text-ink">{labels.scan}</h2>
              <p className="text-[14px] text-ink-2" data-testid="scan-count"><span dir="ltr">{count.checked} / {count.total}</span> {labels.counted}</p>
            </div>
            <button type="button" onClick={close} aria-label={labels.close} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-sky" data-testid="scan-close">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <div className="relative mx-auto aspect-square w-full max-w-[460px] shrink-0 overflow-hidden bg-navy-ink">
            <video ref={video} playsInline muted className="h-full w-full object-cover" />
            {state.s === "scanning" && <span aria-hidden className="pointer-events-none absolute inset-[14%] rounded-3xl border-2 border-white/80" />}
            <canvas ref={canvas} hidden />
          </div>
          <div className="flex min-h-[176px] flex-1 flex-col justify-center gap-3 px-4 py-4">
            {/* What the scanner says, read out as it changes; the buttons stay outside the live region */}
            <div role="status" aria-live="polite">
              {state.s === "starting" && <p className="text-center text-[16px] text-ink-2">{labels.starting}</p>}
              {state.s === "scanning" && <p className="text-center text-[16px] text-ink-2">{labels.hint}</p>}
              {state.s === "looking" && <p className="text-center text-[16px] text-ink-2">{labels.looking}</p>}
              {state.s === "nocamera" && <p className="text-center text-[16px] leading-7 text-ink-2" data-testid="scan-nocamera">{labels.denied}</p>}
              {state.s === "found" && <p className="break-words text-center text-[20px] font-bold leading-8 text-ink" dir="auto" data-testid="scan-name">{state.name}</p>}
              {"table" in state && (state.s === "found" ? state.table !== undefined : state.table === null) && (
                <p className="mt-1 text-center text-[20px] font-bold text-green-deep" data-testid="scan-table">{state.table ? tableName(state.table) : full ? labels.tables.full : labels.tables.none}</p>
              )}
              {(state.s === "ok" || state.s === "dup" || state.s === "waitlist" || state.s === "bad" || state.s === "failed") && (
                <p className={`flex items-start justify-center gap-2 rounded-[20px] px-4 py-3 text-center text-[16px] font-bold leading-7 ${tone}`} data-testid="scan-result">
                  {state.s === "ok" && <Check className="mt-1 h-5 w-5 shrink-0" aria-hidden />}
                  <span>
                    {state.s === "ok" && labels.ok}
                    {state.s === "dup" && <>{labels.dup}{state.at ? <> <span dir="ltr">{fmtTime(state.at, locale)}</span></> : null}</>}
                    {state.s === "waitlist" && labels.waitlist}
                    {state.s === "bad" && labels.bad}
                    {state.s === "failed" && labels.failed}
                    {"name" in state && <>: <span dir="auto">{state.name}</span></>}
                    {"table" in state && state.table ? <> · {tableName(state.table)}</> : null}
                  </span>
                </p>
              )}
            </div>
            {"table" in state && state.table === null && !full && <button type="button" disabled={busy} onClick={() => void seat(state.code)} className="btn btn-outline w-full" data-testid="scan-give-table">{labels.tables.give}</button>}
            {state.s === "found" && (
              <>
                <button ref={confirmBtn} type="button" disabled={busy} onClick={() => void confirm(state.code, state.table)} className="btn btn-primary btn-lg w-full" data-testid="scan-confirm">{labels.confirm}</button>
                <button type="button" disabled={busy} onClick={again} className="btn btn-ghost w-full">{labels.another}</button>
              </>
            )}
            {((state.s === "ok" && state.table === null) || state.s === "dup" || state.s === "waitlist" || state.s === "bad" || state.s === "failed") && (
              <button ref={againBtn} type="button" onClick={again} className="btn btn-primary btn-lg w-full" data-testid="scan-again">{labels.another}</button>
            )}
          </div>
          <div className="border-t border-line px-4 py-3">
            <button type="button" onClick={searchByName} className="btn btn-outline w-full" data-testid="scan-by-name">
              <Search className="h-4 w-4" aria-hidden />{labels.byName}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
