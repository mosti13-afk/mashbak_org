"use client";

import clsx from "clsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { count } from "@/i18n/count";
import type { Locale } from "@/i18n/config";
import type { PagesDict } from "@/i18n/pages";
import { CELL, FACE, GH, GW, IMG_H, IMG_W, PHONE_PHOTO, keySide, keyStyle, paintLcd, useKeyTones } from "./oldPhone";
import { EMPTY, EXAMPLE, KEYMAP, KEY_NAMES, deleteLast, isKey, press, pressPlan, typed, type Typing } from "@/lib/keypad";

/*
 * «كم كبسة لتكتب اسمك؟» (conference campaign, Mustafa 21 Dec 2026): a photographed old phone whose number keys type
 * Arabic the multi-tap way, and the screen counts the presses. Ported from the campaign page
 * (keypad-page.zip in the project's design folder): the key boxes are measured on the photo, the screen is drawn
 * small and enlarged into LCD squares, each press plays its DTMF tone. The keypad is Arabic in every locale; the
 * words around it follow the page's language.
 */

type S = PagesDict["clicks"];

export function KeypadGame({ S, locale }: { S: S; locale: Locale }) {
  const [typing, setTyping] = useState<Typing>(() => typed(EXAMPLE));
  const [example, setExample] = useState(true); // the opening example stays until the first real press
  const [lit, setLit] = useState<string | null>(null);
  const [cursorOn, setCursorOn] = useState(true);
  const lcd = useRef<HTMLCanvasElement>(null);
  const grid = useRef<HTMLCanvasElement | null>(null);
  const demoRun = useRef(0);
  const demoOn = useRef(false); // a visitor's press during the demo starts their own word
  const game = useRef<HTMLDivElement>(null);
  const pauseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const litTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [fontsReady, setFontsReady] = useState(0);

  const { unlock: unlockAudio, beep } = useKeyTones();

  /** One press, from a visitor or from the demo. A pause of CYCLE_MS ends the letter in hand. */
  const hit = useCallback((key: string, fresh: boolean) => {
    setLit(key);
    clearTimeout(litTimer.current);
    litTimer.current = setTimeout(() => setLit(null), 130);
    beep(key);
    if (!KEYMAP[key]) return;
    setTyping((s) => press(fresh ? EMPTY : s, key, Date.now()));
    clearTimeout(pauseTimer.current);
    pauseTimer.current = setTimeout(() => setTyping((s) => ({ ...s, lastKey: null })), 1100);
  }, [beep]);

  /** Stops a running demo; true when one was running. */
  const stopDemo = useCallback(() => {
    demoRun.current++;
    const was = demoOn.current;
    demoOn.current = false;
    return was;
  }, []);

  const userPress = useCallback((key: string) => {
    const fresh = stopDemo() || example;
    unlockAudio();
    navigator.vibrate?.(8); // a small tick under the finger where the phone supports it
    hit(key, fresh);
    if (example && KEYMAP[key]) setExample(false);
  }, [hit, example, stopDemo, unlockAudio]);

  const del = useCallback(() => {
    stopDemo();
    setExample(false);
    setTyping(deleteLast);
  }, [stopDemo]);

  const clear = () => {
    stopDemo();
    setExample(false);
    setTyping(EMPTY);
  };

  const demo = async () => {
    unlockAudio();
    const run = ++demoRun.current;
    demoOn.current = true;
    setExample(false);
    setTyping(EMPTY);
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (const [key, times] of pressPlan(EXAMPLE)) {
      for (let i = 0; i < times; i++) {
        if (run !== demoRun.current) return;
        hit(key, false);
        await wait(210);
      }
      if (run !== demoRun.current) return;
      setTyping((s) => ({ ...s, lastKey: null })); // letter done, move on to the next one
      await wait(330);
    }
    if (run === demoRun.current) demoOn.current = false;
  };

  // Number keys and Backspace on a real keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; // a held key is one press
      // Typing in a field, or a key on another control of the page (the header menu, a link), is not for the phone.
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest("input, textarea, select, [contenteditable]")) return;
      if (t?.closest("a, button, [role=button], [role=menu], [role=dialog]") && !game.current?.contains(t)) return;
      if (isKey(e.key)) userPress(e.key);
      else if (e.key === "Backspace") del();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [userPress, del]);

  useEffect(() => {
    const runs = demoRun; // cleared on leaving: a running demo stops
    const blink = setInterval(() => setCursorOn((c) => !c), 450);
    document.fonts?.load(`19px ${FACE}`).then(() => setFontsReady((n) => n + 1), () => {});
    return () => {
      clearInterval(blink);
      clearTimeout(pauseTimer.current);
      clearTimeout(litTimer.current);
      runs.current++;
    };
  }, []);

  // The screen: drawn small on a hidden grid, then each dark grid pixel becomes one LCD square.
  useEffect(() => {
    const out = lcd.current;
    if (!out) return;
    const g = (grid.current ??= Object.assign(document.createElement("canvas"), { width: GW, height: GH })).getContext("2d", { willReadFrequently: true });
    if (!g) return;
    g.clearRect(0, 0, GW, GH);
    g.fillStyle = "#000";
    g.textBaseline = "alphabetic";
    g.direction = "rtl";
    g.textAlign = "right";
    g.font = `12px ${FACE}`;
    g.fillText(count("ar", "press", typing.count), GW - 3, 12); // count, word and divider share the right edge
    for (let i = 0; i < 4; i++) { const h = 3 + 2 * i; g.fillRect(3 + i * 4, 12 - h, 3, h + 1); } // four signal bars
    g.fillRect(3, 16, GW - 6, 1);
    let word = typing.text.trimStart();
    let size = 18;
    for (; size > 11; size--) { g.font = `${size}px ${FACE}`; if (g.measureText(word).width <= GW - 11) break; }
    g.font = `${size}px ${FACE}`;
    while (word.length > 1 && g.measureText(word).width > GW - 11) word = word.slice(1); // very long: keep the end in view
    const base = 40; // one baseline for the text and the cursor
    if (word) g.fillText(word, GW - 3, base);
    if (cursorOn) { // the cursor stands on the text line, as tall as the letters
      const w = word ? g.measureText(word).width : 0, h = Math.round(size * 0.72);
      g.fillRect(Math.max(3, Math.round(word ? GW - 6 - w : GW - 5)), base - h, 2, h + 2);
    }
    paintLcd(g, out);
  }, [typing, cursorOn, fontsReady]);

  const name = typing.text.trim();
  const inHand = typing.lastKey && typing.lastKey !== "0" ? [...KEYMAP[typing.lastKey]] : [];
  const keyLabel = (k: string) => {
    const letters = KEYMAP[k];
    if (!letters) return S.keyPlain.replace("{n}", k);
    return S.key.replace("{n}", k).replace("{letters}", k === "0" ? S.space : [...letters].join(" "));
  };

  return (
    <div ref={game} className="kp-game" data-testid="keypad-game">
      <div className="flex flex-col gap-2 [grid-area:head] md:gap-[18px] md:pt-6">
        <h1 className="m-0">
          {locale === "ar" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/media/how-many-clicks/headline.png" alt={S.title} width={872} height={679} className="block h-auto w-full max-w-[150px] md:max-w-[300px] lg:max-w-[374px]" />
          ) : (
            <span className="block text-balance text-[24px] font-extrabold leading-tight text-navy md:text-[34px] lg:text-[40px]">{S.title}</span>
          )}
        </h1>
        <p className="m-0 min-h-[2.8em] font-extrabold text-[19px] leading-[1.4] text-green-deep [overflow-wrap:anywhere] md:text-[22px] lg:text-[26px]" aria-live="polite" data-testid="keypad-result">
          {name ? (
            <>
              <bdi className="text-navy" dir="rtl">{name}</bdi>: {count(locale, "press", typing.count)}{example ? `. ${S.yourTurn}` : ""}
            </>
          ) : S.prompt}
        </p>
      </div>

      <div className="flex min-h-11 flex-wrap items-center gap-1.5 [grid-area:strip] max-md:-my-1 max-md:justify-center" dir="rtl" aria-hidden data-testid="keypad-letters">
        {inHand.map((ch, i) => (
          <span key={i} className={clsx("grid h-10 min-w-9 place-items-center rounded-lg border-2 text-[20px] font-extrabold leading-none", i === typing.cycle ? "border-navy bg-navy text-white" : "border-mint text-navy")}>{ch}</span>
        ))}
      </div>

      <div className="[grid-area:hint]">
        <p className="m-0 text-[15px] leading-[1.7] text-ink md:max-w-[34ch] md:text-[16px]">{S.hint}</p>
        {/* Only where a keyboard is likely: a mouse or trackpad, not a touch screen. */}
        <p className="m-0 hidden text-[15px] leading-[1.7] text-ink [@media(hover:hover)_and_(pointer:fine)]:block md:text-[16px]">{S.keyboard}</p>
      </div>

      {/* On a phone the buttons sit under the keys, two in a row and the demo below them. Arabic labels in Ooredoo measured about 2 px low
          in the 44 px button (Mustafa's alignment rule, 21 Dec 2026). */}
      <div className={clsx("grid grid-cols-2 gap-2 [grid-area:controls] md:flex md:flex-wrap md:gap-2.5", locale === "ar" && "[&_.btn]:pb-[3px]")}>
        <button type="button" className="btn btn-outline" onClick={del}>{S.del}</button>
        <button type="button" className="btn btn-outline" onClick={clear}>{S.clear}</button>
        <button type="button" className="btn btn-secondary max-md:col-span-2" onClick={demo} data-testid="keypad-demo">{S.demo}</button>
      </div>

      <div className="kp-frame [grid-area:phone]">
        <div className="kp-phone">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={PHONE_PHOTO} alt={S.phoneAlt} width={IMG_W} height={IMG_H} className="kp-photo" draggable={false} fetchPriority="high" />
          <canvas ref={lcd} width={GW * CELL} height={GH * CELL} className="kp-lcd" aria-hidden />
          {KEY_NAMES.map((k) => (
            <button
              key={k}
              type="button"
              aria-label={keyLabel(k)}
              data-key={k}
              className={clsx("kp-key", keySide(k), lit === k && "kp-on")}
              style={keyStyle(k)}
              onClick={() => userPress(k)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
