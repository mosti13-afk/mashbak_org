"use client"; // error boundaries are Client Components

import { usePathname } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import copy from "@/i18n/messages/error-page.json";

/* An error in the locale layout itself. This file replaces the layout, so it brings its own document and its own
   styles (the app's stylesheet is not loaded here): plain inline styles, the logo and the three texts. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  const first = (usePathname() ?? "").split("/")[1] ?? "";
  const locale: Locale = isLocale(first) ? first : "ar";
  const t = copy[locale];
  return (
    <html lang={locale} dir={locale === "en" ? "ltr" : "rtl"}>
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#fff", color: "#13222e", fontFamily: "system-ui, 'Segoe UI', Tahoma, Arial, sans-serif" }}>
        <title>{t.title}</title>
        <main style={{ padding: "24px 16px", textAlign: "center", maxWidth: 480 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/nav_logo.png" alt="مشبك، Mashbak" width={108} height={56} style={{ height: 56, width: "auto" }} />
          <h1 style={{ margin: "20px 0 8px", fontSize: 20, lineHeight: 1.4 }}>{t.title}</h1>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.75, color: "#4a5a66" }}>{t.text}</p>
          <button type="button" onClick={() => retry()}
            style={{ marginTop: 20, minHeight: 44, padding: "0 20px", border: 0, borderRadius: 12, background: "#0a476d", color: "#fff", fontSize: 16, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>
            {t.retry}
          </button>
        </main>
      </body>
    </html>
  );
}
