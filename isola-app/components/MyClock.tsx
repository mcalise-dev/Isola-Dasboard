"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { jobLabel } from "@/lib/format";
import { ask } from "@/components/Dialogs";
import { PencilLine } from "lucide-react";

const money = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const t12 = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const hrsBetween = (a: string, b?: string | null) =>
  ((b ? new Date(b).getTime() : Date.now()) - new Date(a).getTime()) / 3600000;

function bigElapsed(from: string) {
  const ms = Date.now() - new Date(from).getTime();
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// slim (v10): one line on the owner's Home and job screens. The note and "discard" sit behind the note button.
export default function MyClock({ jobId, compact, slim }: { jobId?: string; compact?: boolean; slim?: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [me, setMe] = useState<any>(null);
  const [openPunch, setOpenPunch] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [punchJob, setPunchJob] = useState<any>(null); // the job the open punch is on (may not be this page's job)
  const [today, setToday] = useState<any[]>([]);
  const [pick, setPick] = useState(jobId ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [rateVal, setRateVal] = useState("");
  const [, tick] = useState(0);

  // second-by-second while the clock is running
  useEffect(() => {
    if (!openPunch) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [openPunch]);

  async function load() {
    const { data: w } = await supabase.from("workers").select("*").eq("is_owner", true).maybeSingle();
    if (!w) { setLoading(false); return; }
    setMe(w); setRateVal(w.rate == null ? "" : String(w.rate));

    const [{ data: op }, { data: js }, { data: td }] = await Promise.all([
      supabase.from("time_clock").select("*").eq("worker_id", w.id).is("clock_out", null).order("clock_in", { ascending: false }).limit(1),
      jobId
        ? supabase.from("jobs").select("id,job_name,customer,location,job,status").eq("id", jobId).eq("status", "progress")
        : supabase.from("jobs").select("id,job_name,customer,location,job,status").eq("status", "progress").order("job_name"),
      supabase.from("time_clock").select("id,job_id,clock_in,clock_out").eq("worker_id", w.id).gte("clock_in", new Date(new Date().setHours(0, 0, 0, 0)).toISOString()).order("clock_in", { ascending: false }),
    ]);
    const punch = op?.[0] ?? null;
    setOpenPunch(punch);
    setJobs(js ?? []);
    if (punch?.job_id) {
      const known = (js ?? []).find((j: any) => j.id === punch.job_id);
      if (known) setPunchJob(known);
      else {
        const { data: pj } = await supabase.from("jobs").select("id,job_name,customer,location,job,status").eq("id", punch.job_id).maybeSingle();
        setPunchJob(pj ?? null);
      }
    } else setPunchJob(null);
    setToday(td ?? []);
    setLoading(false);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);
  useEffect(() => { if (jobId) setPick(jobId); }, [jobId]);

  async function clockIn() {
    if (!pick) { setFlash("Pick the job first."); setTimeout(() => setFlash(""), 2500); return; }
    if (!jobs.some((j) => j.id === pick)) { setFlash("That job isn't In Progress."); setTimeout(() => setFlash(""), 3000); return; }
    setBusy(true);
    const { error } = await supabase.from("time_clock").insert({ worker_id: me.id, job_id: pick, note: note.trim() || null });
    setBusy(false);
    if (error) { setFlash("Couldn't clock in: " + error.message); return; }
    setNote(""); setFlash("Clocked in"); setTimeout(() => setFlash(""), 2500);
    load();
  }

  async function clockOut() {
    setBusy(true);
    const hrs = Math.round(hrsBetween(openPunch.clock_in) * 100) / 100;
    const rate = me.rate == null ? null : Number(me.rate);
    const amount = rate == null ? 0 : (me.rate_type === "daily" ? rate : Math.round(hrs * rate * 100) / 100);
    let costId: string | null = null;

    if (openPunch.job_id && hrs > 0) {
      const { data: cost } = await supabase.from("job_costs").insert({
        job_id: openPunch.job_id, entry_date: openPunch.clock_in.slice(0, 10), category: "Labor",
        worker: me.name, hours: hrs, rate, amount, paid: true,
        notes: `Clocked ${t12(openPunch.clock_in)}–${t12(new Date().toISOString())}` +
               (note.trim() || openPunch.note ? " · " + (note.trim() || openPunch.note) : ""),
        status: "ok",
      }).select("id").single();
      costId = cost?.id ?? null;
    }

    await supabase.from("time_clock").update({
      clock_out: new Date().toISOString(), job_cost_id: costId,
      note: note.trim() || openPunch.note,
    }).eq("id", openPunch.id);

    setBusy(false); setNote("");
    setFlash(`Clocked out — ${hrs.toFixed(2)} hrs${rate ? " · " + money(amount) : ""} logged to the job`);
    setTimeout(() => setFlash(""), 5000);
    load();
  }

  async function saveRate() {
    const v = rateVal.trim() === "" ? null : Number(rateVal);
    await supabase.from("workers").update({ rate: v }).eq("id", me.id);
    setRateOpen(false); load();
  }

  async function scrap() {
    if (!(await ask({ title: "Throw this punch away?", body: "No time will be logged.", confirm: "Throw away", danger: true }))) return;
    await supabase.from("time_clock").delete().eq("id", openPunch.id);
    load();
  }

  if (loading && slim) return <div className="skeleton h-11 rounded-xl" aria-busy="true" />;
  if (loading) return <div className="space-y-2" aria-busy="true"><div className="skeleton h-16" /><div className="skeleton h-16" /><div className="skeleton h-16" /></div>;
  if (!me) return <p className="text-sm text-neutral-400">No owner record set up.</p>;

  const jobById = (id: string) => jobs.find((j) => j.id === id) ?? (punchJob?.id === id ? punchJob : undefined);
  // On a job page, only a punch on THIS job counts as running here. A punch on another
  // job is shown as a notice — never as this job's clock, and never with a Clock out button.
  const elsewhere = !!openPunch && !!jobId && openPunch.job_id !== jobId;
  const running = !!openPunch && !elsewhere;
  const todayHrs = today
    .filter((p) => !jobId || p.job_id === jobId)
    .reduce((a, p) => a + hrsBetween(p.clock_in, p.clock_out), 0);

  if (slim) {
    const notMine = !running && !elsewhere && !!pick && !jobs.some((j) => j.id === pick);
    const noteBtn = (
      <button type="button" onClick={() => setNoteOpen(!noteOpen)} aria-expanded={noteOpen} aria-label={running ? "Note or discard" : "Add a note"}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] text-neutral-300 hover:border-white/25 hover:text-white">
        <PencilLine size={17} />
      </button>
    );
    return (
      <div>
        {flash ? <div className="mb-2 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs text-neutral-200">{flash}</div> : null}
        {elsewhere ? (
          <p className="text-[13px] leading-snug text-neutral-300">
            You&apos;re clocked in on{" "}
            <a href={`/jobs/${openPunch.job_id}`} className="font-semibold text-white underline underline-offset-2">{punchJob ? jobLabel(punchJob) : "another job"}</a>{" "}
            since {t12(openPunch.clock_in)}. Clock out there before clocking in here.
          </p>
        ) : notMine ? (
          <p className="text-[13px] leading-snug text-amber-300/90">Mark this job In Progress to clock time on it.</p>
        ) : (
          <div className="flex items-center gap-2">
            {running ? (
              <div className="min-w-0 flex-1">
                <div className="text-xl font-semibold leading-tight tabular-nums text-white">{bigElapsed(openPunch.clock_in)}</div>
                <div className="truncate text-xs text-neutral-400">since {t12(openPunch.clock_in)}</div>
              </div>
            ) : null}
            <button onClick={running ? clockOut : clockIn} disabled={busy || (!running && !pick)}
              className={`h-11 rounded-xl px-5 text-[15px] font-semibold text-white disabled:opacity-40 ${running ? "bg-red-600" : "flex-1 bg-emerald-600"}`}>
              {busy ? "…" : running ? "Clock out" : "Clock in"}
            </button>
            {noteBtn}
          </div>
        )}
        {noteOpen && !elsewhere && !notMine ? (
          <div className="mt-2 flex items-center gap-3">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={running ? "What are you doing? (optional)" : "Note (optional)"}
              className="h-10 min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none" />
            {running ? <button onClick={scrap} className="shrink-0 text-xs text-neutral-400 underline">Discard punch</button> : null}
          </div>
        ) : null}
        {todayHrs > 0.004 ? <p className="mt-1.5 text-xs text-neutral-500">{todayHrs.toFixed(2)} hrs on this job today</p> : null}
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border ${running ? "border-emerald-500/50 bg-emerald-500/[0.07]" : "border-white/[0.08] bg-neutral-900/60"} p-3.5`}>
      <div className="flex items-center justify-between mb-2">
        <div className="text-sm font-semibold text-neutral-300">
          My time{compact ? " on this job" : ""}
        </div>
        <div className="text-xs text-neutral-400">{todayHrs.toFixed(2)} hrs today</div>
      </div>

      {flash ? <div className="mb-2 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-xs text-neutral-200">{flash}</div> : null}

      {elsewhere ? (
        <div className="rounded-lg border border-white/[0.08] bg-neutral-900 px-3 py-2.5 text-sm text-neutral-300">
          You&apos;re clocked in on{" "}
          <a href={`/jobs/${openPunch.job_id}`} className="font-semibold text-white underline underline-offset-2">
            {punchJob ? jobLabel(punchJob) : "another job"}
          </a>{" "}
          since {t12(openPunch.clock_in)}. Clock out there before clocking in here.
        </div>
      ) : running ? (
        <>
          <div className="text-center py-3">
            <div className="text-4xl font-extrabold text-white tabular-nums tracking-tight">{bigElapsed(openPunch.clock_in)}</div>
            <div className="mt-1 text-xs text-neutral-300 truncate">
              {openPunch.job_id ? (jobById(openPunch.job_id) ? jobLabel(jobById(openPunch.job_id)) : "job") : "no job tagged"}
            </div>
            <div className="text-xs text-neutral-400">started {t12(openPunch.clock_in)}</div>
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What are you doing? (optional)"
            className="w-full rounded-lg bg-neutral-900 border border-neutral-700 px-2.5 py-2 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-neutral-500" />
          <button onClick={clockOut} disabled={busy}
            className="mt-2 w-full rounded-xl bg-red-600 text-white py-3.5 text-base font-bold disabled:opacity-50">
            {busy ? "…" : "Clock out"}
          </button>
          <button onClick={scrap} className="mt-1.5 w-full text-xs text-neutral-500 underline">discard this punch</button>
        </>
      ) : (
        <>
          {!compact ? (
            <select value={pick} onChange={(e) => setPick(e.target.value)}
              className="w-full rounded-lg bg-neutral-900 border border-neutral-700 px-2.5 py-2 text-sm text-white focus:outline-none focus:border-neutral-500">
              <option value="">Tag a job — In Progress only…</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}
            </select>
          ) : null}
          {compact && pick && !jobs.some((j) => j.id === pick) ? (
            <p className="text-xs text-amber-300/90">
              This job isn&apos;t In Progress. Flip it to In Progress above and you can clock time onto it.
            </p>
          ) : (
            <>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)"
                className="mt-2 w-full rounded-lg bg-neutral-900 border border-neutral-700 px-2.5 py-2 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-neutral-500" />
              <button onClick={clockIn} disabled={busy || !pick}
                className="mt-2 w-full rounded-xl bg-emerald-600 text-white py-3.5 text-base font-bold disabled:opacity-40">
                {busy ? "…" : "Clock in"}
              </button>
            </>
          )}
        </>
      )}

      {!compact ? (
        <div className="mt-3 pt-3 border-t border-white/[0.08]">
          <div className="flex items-center justify-between">
            <span className="text-xs text-neutral-400">
              Your rate: {me.rate == null ? <span className="text-amber-300">not set — time logs at $0</span> : `$${me.rate}/${me.rate_type === "daily" ? "day" : "hr"}`}
            </span>
            <button onClick={() => setRateOpen(!rateOpen)} className="text-xs text-neutral-400 underline">{rateOpen ? "cancel" : "edit"}</button>
          </div>
          {rateOpen ? (
            <div className="flex gap-2 mt-2">
              <input value={rateVal} onChange={(e) => setRateVal(e.target.value)} inputMode="decimal" placeholder="Leave blank to track hours only"
                className="flex-1 rounded-lg bg-neutral-900 border border-neutral-700 px-2.5 py-1.5 text-xs text-white placeholder:text-neutral-500" />
              <button onClick={saveRate} className="rounded-lg border border-neutral-700 px-3 text-xs font-semibold text-neutral-300">Save</button>
            </div>
          ) : null}

          {today.filter((p) => p.clock_out).length ? (
            <div className="mt-2.5 space-y-1">
              <div className="text-sm font-semibold text-neutral-500">Today</div>
              {today.filter((p) => p.clock_out).map((p) => {
                const h = hrsBetween(p.clock_in, p.clock_out);
                const j = p.job_id ? jobById(p.job_id) : null;
                return (
                  <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-neutral-400 truncate">{j ? jobLabel(j) : "—"}</span>
                    <span className="shrink-0 text-neutral-300 tabular-nums">{t12(p.clock_in)}–{t12(p.clock_out)} · {h.toFixed(2)}h</span>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
