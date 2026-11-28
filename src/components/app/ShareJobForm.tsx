"use client";

import { Link2, Loader2 } from "lucide-react";
import { useState } from "react";
import { SubmitButton } from "@/components/ui/client";
import { KeptForm } from "@/components/ui/KeptForm";
import type { JobPreview } from "@/lib/types";
import { createJob } from "@/server/actions/jobs";

// Share a job (A4, A5; docs/plans/M4.md decision 7), ported from H/06-source-code/src/components/app/ShareJobForm.tsx:
// paste a job link, "Fetch details" reads the page through POST /api/jobs/preview and prefills the fields (they stay
// editable and remount with the prefill); the hidden external_url keeps the fetched link. Manual entry always works.

type Copy = Record<"link" | "fetch" | "fetching" | "fetched" | "failed" | "badUrl" | "rate" | "manual" | "jobTitle" | "company" | "location" | "type" | "mode" | "managerial" | "description" | "requirements" | "apply" | "publish" | "note", string>;
type State = "idle" | "loading" | "ok" | "fail" | "url" | "rate";

export function ShareJobForm({ locale, copy, types, modes, defaultCompany, error }: {
  locale: string; copy: Copy; types: Record<string, string>; modes: Record<string, string>; defaultCompany: string; error?: boolean;
}) {
  const [url, setUrl] = useState("");
  const [state, setState] = useState<State>("idle");
  const [p, setP] = useState<JobPreview | null>(null);
  const [k, setK] = useState(0); // remount the fields after a prefill

  async function load() {
    const link = url.trim();
    if (!/^https:\/\/\S+$/i.test(link)) { setState("url"); return; }
    setState("loading");
    try {
      const r = await fetch("/api/jobs/preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: link }) });
      const j = (await r.json()) as { ok: boolean; job?: JobPreview; error?: string };
      if (j.ok && j.job) { setP({ ...j.job, url: link }); setK((x) => x + 1); setState("ok"); }
      else setState(j.error === "url" ? "url" : j.error === "rate" ? "rate" : "fail");
    } catch {
      setState("fail");
    }
  }

  const notice = state === "ok" ? copy.fetched : state === "fail" ? copy.failed : state === "url" ? copy.badUrl : state === "rate" ? copy.rate : "";
  return (
    <div className="space-y-4">
      <div className="rounded-[20px] bg-white p-4 ring-1 ring-line sm:p-5">
        <label htmlFor="job-link" className="mb-1.5 block text-[16px] font-bold text-ink">{copy.link}</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <span className="relative min-w-0 flex-1">
            <Link2 className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" aria-hidden />
            <input id="job-link" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void load(); } }}
              type="url" inputMode="url" autoCapitalize="none" autoComplete="url" spellCheck={false} maxLength={600} dir="ltr"
              placeholder="https://careers.company.com/jobs/123" className="input ps-10" />
          </span>
          <button type="button" onClick={load} disabled={state === "loading"} className="btn btn-secondary h-12 shrink-0">
            {state === "loading" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}{state === "loading" ? copy.fetching : copy.fetch}
          </button>
        </div>
        <p aria-live="polite" data-testid="share-notice" className={`text-[14px] ${notice ? "mt-2" : ""} ${state === "ok" ? "text-green-deep" : "text-danger-deep"}`}>{notice}</p>
      </div>
      <p className="text-center text-[14px] text-ink-2">{copy.manual}</p>
      {/* KeptForm (BUG-04): a refused job comes back with the up to 6,000 characters already typed */}
      <KeptForm key={k} keep="share-job" restore={!!error && k === 0} action={createJob} className="grid gap-4 rounded-[20px] bg-white p-4 ring-1 ring-line sm:grid-cols-2 sm:p-6">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="external_url" value={p?.url ?? ""} />
        <label className="min-w-0 sm:col-span-2"><span className="label">{copy.jobTitle}</span><input name="title" required minLength={2} maxLength={140} defaultValue={p?.title.slice(0, 140) ?? ""} className="input" dir="auto" /></label>
        <label className="min-w-0"><span className="label">{copy.company}</span><input name="company" required maxLength={120} defaultValue={p?.company ?? defaultCompany} className="input" dir="auto" autoComplete="organization" /></label>
        <label className="min-w-0"><span className="label">{copy.location}</span><input name="location" maxLength={120} defaultValue={p?.location ?? ""} className="input" dir="auto" /></label>
        <label className="min-w-0"><span className="label">{copy.type}</span>
          <select name="job_type" className="select" defaultValue={p?.job_type ?? "full_time"}>{Object.entries(types).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="min-w-0"><span className="label">{copy.mode}</span>
          <select name="work_mode" className="select" defaultValue={p?.work_mode ?? "hybrid"}>{Object.entries(modes).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="flex min-h-11 items-center gap-2 text-[16px] text-ink sm:col-span-2"><input type="checkbox" name="is_managerial" defaultChecked={p?.is_managerial ?? false} className="h-5 w-5 accent-navy" />{copy.managerial}</label>
        <label className="min-w-0 sm:col-span-2"><span className="label">{copy.description}</span><textarea name="description" required minLength={10} maxLength={6000} rows={7} defaultValue={p?.description ?? ""} className="textarea" dir="auto" /></label>
        <label className="min-w-0 sm:col-span-2"><span className="label">{copy.requirements}</span><textarea name="requirements" maxLength={4000} rows={3} className="textarea" dir="auto" /></label>
        {!p && <label className="min-w-0 sm:col-span-2"><span className="label">{copy.apply}</span><input name="apply_url" type="url" inputMode="url" autoCapitalize="none" maxLength={400} className="input" dir="ltr" placeholder="https://" /></label>}
        <p className="text-[14px] text-ink-2 sm:col-span-2">{copy.note}</p>
        <div className="sm:col-span-2"><SubmitButton className="btn btn-primary btn-lg w-full sm:w-auto">{copy.publish}</SubmitButton></div>
      </KeptForm>
    </div>
  );
}
