"use client";

import Script from "next/script";
import { useCallback, useRef } from "react";
import { googleNonce, googleSignIn } from "@/app/actions";
import type { Locale } from "@/i18n/config";

// Google Identity Services, popup mode, ID token flow (docs/plans/M2.md decision 2). Google draws the button itself
// (its brand rules do not allow a custom button in this flow, risk R2); the credential goes to googleSignIn through a
// hidden form, so the server action's redirect and Next's Origin check apply as for every other form.

type IdConfig = {
  client_id: string; nonce: string; ux_mode: "popup"; auto_select: boolean; itp_support: boolean;
  callback: (r: { credential?: string }) => void;
};
type ButtonConfig = { type: "standard"; theme: "outline"; size: "large"; shape: "pill"; text: "continue_with"; locale: string; width: number };
type Gsi = { accounts: { id: { initialize(c: IdConfig): void; renderButton(el: HTMLElement, c: ButtonConfig): void } } };

export function GoogleButton({ clientId, locale, next, nonce }: { clientId: string; locale: Locale; next?: string | null; nonce?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const credential = useRef<HTMLInputElement>(null);

  const init = useCallback(async () => {
    const google = (window as unknown as { google?: Gsi }).google;
    const el = box.current;
    if (!google || !el || !clientId) return;
    const nonce = await googleNonce();
    google.accounts.id.initialize({
      client_id: clientId, nonce, ux_mode: "popup", auto_select: false, itp_support: true,
      callback: (r) => {
        if (!r.credential || !credential.current) return;
        credential.current.value = r.credential;
        form.current?.requestSubmit();
      },
    });
    google.accounts.id.renderButton(el, {
      type: "standard", theme: "outline", size: "large", shape: "pill", text: "continue_with",
      locale: locale === "he" ? "iw" : locale, width: Math.min(400, Math.max(200, el.clientWidth)),
    });
  }, [clientId, locale]);

  if (!clientId) return null;
  return (
    <>
      <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" nonce={nonce} onReady={() => void init()} />
      <div ref={box} data-testid="google-signin" className="flex min-h-11 w-full justify-center" />
      <form ref={form} action={googleSignIn} hidden>
        <input type="hidden" name="locale" value={locale} />
        <input ref={credential} type="hidden" name="credential" />
        {next && <input type="hidden" name="next" value={next} />}
      </form>
    </>
  );
}
