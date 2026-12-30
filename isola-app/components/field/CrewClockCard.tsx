"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { locale, useT } from "@/lib/crewLang";
import { noSignal } from "@/lib/crewSaved";
import { Check, PencilLine } from "lucide-react";
import { cn } from "@/lib/utils";

// In-app clock for a logged-in crew member. No PIN — it uses their own login.
type Status = { open: { id: string; job_id: string | null; job_name: string | null; clock_in: string } | null; jobs: { id: string; job_name: string }[]; today_hours: number };

const t12 = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" });
function elapsed(from: string) {
  const ms = Math.max(0, Date.now() - new Date(from).getTime());
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
const ERR: Record<string, string> = {
  already_in: "You're already clocked in.",
  job_not_in_progress: "That job isn't open for time right now. Ask Mike.",
  not_in: "You're not clocked in.",
};

// v10: jobs are big buttons instead of a drop-down; today's jobs (todayIds) come first. Nothing is picked
// for you unless only one job is open, same as before. On a job's own page (jobId) there is nothing to pick:
// it clocks in to that job, and only shows when that job is open for time (or you're on the clock).
export default function CrewClockCard({ onChange, todayIds = [], jobId }: { onChange?: () => void; todayIds?: string[]; jobId?: string }) {
  const supabase = useMemo(() => createClient(), []);
  const { t } = useT();
  const [st, setSt] = useState<Status | null>(null);
  const [pick, setPick] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [, tick] = useState(0);
  const [thm, setThm] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [down, setDown] = useState(false); // the clock couldn't be read; never guess whether they're on it

  // THM partner (Tyler) doesn't clock in, so no time clock for him
  useEffect(() => { supabase.rpc("crew_is_thm").then(({ data }) => setThm(!!data)); }, []);

  async function load() {
    const { data, error } = await supabase.rpc("crew_clock_status");
    if (error) { setDown(true); return; }
    setDown(false);
    const s = data as Status;
    setSt(s);
    if (jobId) setPick(s.jobs.some((x) => x.id === jobId) ? jobId : "");
    else if (!pick && s.jobs.length === 1) setPick(s.jobs[0].id);
  }
  useEffect(() => { load(); window.addEventListener("online", load); return () => window.removeEventListener("online", load); /* eslint-disable-next-line */ }, []);
  useEffect(() => {
    if (!st?.open) return;
    const iv = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(iv);
  }, [st?.open]);

  function flash(m: string) { setMsg(m); setTimeout(() => setMsg(""), 5000); }

  async function clockIn() {
    if (!pick) { flash(t("Pick the job first.")); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("crew_clock_in", { p_job: pick, p_note: note.trim() || null });
    setBusy(false);
    const r: any = data;
    if (error || !r?.ok) { flash(error ? t(noSignal(error) ? "No signal. Check your clock when you're back on." : "Couldn't clock in.") : t(ERR[r?.error] ?? "Couldn't clock in.")); load(); return; }
    setNote(""); flash(t("Clocked in")); load(); onChange?.();
  }

  async function clockOut() {
    setBusy(true);
    const { data, error } = await supabase.rpc("crew_clock_out", { p_note: note.trim() || null });
    setBusy(false);
    const r: any = data;
    if (error || !r?.ok) { flash(error ? t(noSignal(error) ? "No signal. Check your clock when you're back on." : "Couldn't clock out.") : t(ERR[r?.error] ?? "Couldn't clock out.")); load(); return; }
    setNote(""); flash(t("Clocked out — {n} hrs", { n: Number(r.hours).toFixed(2) })); load(); onChange?.();
  }

  if (thm) return null;
  if (down && !st) return (
    <section aria-label="My time clock" className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-card p-3">
      <p role="status" className="min-w-0 flex-1 text-[15px] text-neutral-200">{t("The clock needs signal. Clock in when you have a bar.")}</p>
      <button type="button" onClick={load} className="min-h-[44px] shrink-0 rounded-lg border border-white/[0.14] px-3 text-[14px] font-semibold text-white">{t("Try again")}</button>
    </section>
  );
  if (!st) return <div className={cn("mt-3 rounded-xl skeleton", jobId ? "h-20" : "h-32")} />;
  const open = st.open;
  if (jobId && !open && !msg && !st.jobs.some((x) => x.id === jobId)) return null;
  const isToday = (id: string) => todayIds.includes(id);
  const jobs = [...st.jobs].sort((a, b) => Number(isToday(b.id)) - Number(isToday(a.id)));
  const field = "h-12 w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 text-[16px] text-white placeholder:text-neutral-500 focus:border-neutral-400 focus:outline-none";

  return (
    <section aria-label="My time clock" className={cn("mt-3 rounded-xl border p-3", open ? "border-emerald-500/50 bg-emerald-500/[0.07]" : "border-brand/50 bg-card")}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold text-white">{t(open ? "On the clock" : !jobId && jobs.length > 1 ? "Which job are you on?" : "Time clock")}</h2>
        <div className="text-[13px] tabular-nums text-neutral-400">{t("{n} hrs today", { n: Number(st.today_hours).toFixed(2) })}</div>
      </div>
      {msg ? <div role="status" className="mt-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-[14px] text-neutral-200">{msg}</div> : null}

      {open ? (
        <>
          <div className="my-2 flex items-center gap-3">
            <div className="shrink-0 text-3xl font-bold tabular-nums leading-none text-white">{elapsed(open.clock_in)}</div>
            <div className="min-w-0 flex-1 text-right">
              <div className="truncate text-[15px] font-semibold text-white">{open.job_name ?? t("No job tagged")}</div>
              <div className="text-[13px] text-neutral-400">{t("since {n}", { n: t12(open.clock_in) })}</div>
            </div>
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("What did you get done? (optional)")} className={field} />
          <button onClick={clockOut} disabled={busy} className="mt-2 w-full min-h-[56px] rounded-xl bg-red-600 text-lg font-bold text-white disabled:opacity-50">
            {busy ? "…" : t("Clock out")}
          </button>
        </>
      ) : (
        <>
          {jobId ? null : !jobs.length ? <p className="mt-2 text-[14px] text-amber-300">{t("No jobs are open for time right now. Ask Mike.")}</p>
            : jobs.length <= 5 ? (
              <div role="radiogroup" aria-label="Job" className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-border">
                {jobs.map((j) => {
                  const on = pick === j.id;
                  return (
                    <button key={j.id} type="button" role="radio" aria-checked={on} onClick={() => setPick(j.id)}
                      className={cn("flex min-h-[50px] w-full items-center gap-3 px-3 text-left", on ? "bg-brand/15" : "bg-white/[0.02]")}>
                      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", on ? "border-brand bg-brand text-neutral-950" : "border-neutral-500 text-transparent")}><Check size={14} strokeWidth={3.5} /></span>
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-white">{j.job_name}</span>
                      {isToday(j.id) ? <span className="shrink-0 text-[13px] font-semibold text-brand">{t("Today")}</span> : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Job" className={cn("mt-2", field)}>
                <option value="">{t("Which job?")}</option>
                {jobs.map((j) => <option key={j.id} value={j.id}>{j.job_name}{isToday(j.id) ? ` (${t("today")})` : ""}</option>)}
              </select>
            )}
          {noteOpen || note ? <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Note (optional)")} className={cn("mt-2", field)} /> : null}
          <div className="mt-2 flex gap-2">
            <button onClick={clockIn} disabled={busy || !pick} className="min-h-[56px] flex-1 rounded-xl bg-emerald-600 text-lg font-bold text-white disabled:opacity-40">
              {busy ? "…" : t("Clock in")}
            </button>
            <button type="button" onClick={() => setNoteOpen(!noteOpen)} aria-label={t("Add a note")} aria-expanded={noteOpen}
              className="flex min-h-[56px] w-14 shrink-0 items-center justify-center rounded-xl border border-white/[0.14] text-neutral-200"><PencilLine size={20} /></button>
          </div>
        </>
      )}
    </section>
  );
}
