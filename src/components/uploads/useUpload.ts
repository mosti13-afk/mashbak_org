"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type UploadState = "idle" | "uploading" | "error";

/** Sends one file (or a DELETE) to an upload route, then refreshes the server components (docs/plans/M3.md decision 9). */
export function useUpload(endpoint: string) {
  const router = useRouter();
  const [state, setState] = useState<UploadState>("idle");
  const [url, setUrl] = useState<string | null>(null);

  async function send(method: "POST" | "DELETE", file?: File, extra?: Record<string, string>) {
    setState("uploading");
    try {
      let body: FormData | undefined;
      if (file) {
        body = new FormData();
        body.set("file", file);
        for (const [k, v] of Object.entries(extra ?? {})) body.set(k, v);
      }
      const res = await fetch(endpoint, { method, body, credentials: "same-origin" });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string | null };
      if (!res.ok || !json.ok) throw new Error("upload");
      setUrl(json.url ?? null);
      setState("idle");
      router.refresh();
      return true;
    } catch {
      setState("error");
      return false;
    }
  }

  return { state, url, upload: (f: File, extra?: Record<string, string>) => send("POST", f, extra), remove: () => send("DELETE") };
}
