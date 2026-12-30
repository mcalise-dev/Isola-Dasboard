"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { locale, setLang, useT } from "@/lib/crewLang";

const elapsed = (from: string) => {
  const ms = Date.now() - new Date(from).getTime();
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${h}h ${String(m).padStart(2, "0")}m`;
};

export default function ClockApp() {
  const { t: tr } = useT();
  const [pin, setPin] = useState("");
  const [state, setState] = useState<any>(null);
  const [jobId, setJobId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [tick, setTick] = useState(0);
  const [flash, setFlash] = useState("");
  const [owed, setOwed] = useState<any>(null);
  const [showOwed, setShowOwed] = useState(false);

  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 30000); return () => clearInterval(t); }, []);

  async function loadState(p: string) {
    const supabase = createClient();
    const { data } = await supabase.rpc("crew_state", { p_pin: p });
    if (!data?.ok) { setErr(data?.error === "locked" ? "Too many wrong PINs. The clock is locked here for 15 minutes — call Mike if you're stuck." : "That PIN didn't work."); setState(null); return false; }
    setErr(""); setState(data);
    const { data: o } = await supabase.rpc("crew_owed", { p_pin: p });
    setOwed(o?.ok ? o : null);
    return true;
  }

  async function signIn() {
    if (pin.length < 3) return;
    setBusy(true); await loadState(pin); setBusy(false);
  }

  async function punchIn() {
    if (!jobId) { setErr("Pick the job you're working on."); return; }
    setBusy(true); setErr("");
    const supabase = createClient();
    const { data } = await supabase.rpc("crew_punch_in", { p_pin: pin, p_job_id: jobId, p_note: note });
    setBusy(false);
    if (!data?.ok) { setErr("Couldn't clock in — try again."); return; }
    setNote(""); setFlash(tr("Clocked in")); setTimeout(() => setFlash(""), 2500);
    loadState(pin);
  }

  async function punchOut() {
    setBusy(true); setErr("");
    const supabase = createClient();
    const { data } = await supabase.rpc("crew_punch_out", { p_pin: pin, p_note: note });
    setBusy(false);
    if (!data?.ok) { setErr("Couldn't clock out — try again."); return; }
    setNote("");
    setFlash(tr("Clocked out — {n} hrs logged", { n: Number(data.hours).toFixed(2) }));
    setTimeout(() => setFlash(""), 4000);
    loadState(pin);
  }

  if (!state) return (
    <Shell>
      <h1 className="text-lg font-bold text-white text-center">{tr("Time Clock")}</h1>
      <p className="text-center text-sm text-neutral-400 mt-1">{tr("Enter your PIN")}</p>
      <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric" type="password" placeholder="••••"
        onKeyDown={(e) => e.key === "Enter" && signIn()}
        className="mt-5 w-full bg-neutral-900 border border-neutral-700 rounded-xl px-4 py-4 text-center text-3xl tracking-[0.5em] text-white focus:outline-none focus:border-neutral-400" />
      {err ? <p className="mt-3 text-center text-sm text-red-400">{tr(err)}</p> : null}
      <button onClick={signIn} disabled={busy || pin.length < 3}
        className="mt-4 w-full rounded-xl bg-brand text-black py-3.5 font-bold disabled:opacity-40">
        {busy ? "…" : tr("Continue")}
      </button>
    </Shell>
  );

  const open = state.open;
  const openJob = open ? state.jobs.find((j: any) => j.id === open.job_id) : null;

  return (
    <Shell>
      <div className="flex items-center justify-between">
        <div>
          <div className="text-lg font-bold text-white">{state.worker.name}</div>
          <div className="text-[13px] text-neutral-400">{tr("{n} hrs today", { n: Number(state.today_hours).toFixed(2) })}</div>
        </div>
        <button onClick={() => { setState(null); setPin(""); setOwed(null); setShowOwed(false); }} className="min-h-[44px] px-1 text-sm text-neutral-400 underline underline-offset-2">{tr("Switch")}</button>
      </div>

      {flash ? <div className="mt-4 rounded-xl border border-emerald-600/50 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300 text-center">{flash}</div> : null}

      {open ? (
        <div className="mt-5">
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-4 text-center">
            <div className="text-sm font-semibold text-amber-300">{tr("On the clock")}</div>
            <div className="mt-0.5 text-4xl font-bold text-white tabular-nums">{elapsed(open.clock_in)}</div>
            <div className="mt-1 text-[15px] text-white">{openJob?.label ?? "—"}</div>
            <div className="text-[13px] text-neutral-400">
              {tr("since {n}", { n: new Date(open.clock_in).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" }) })}
            </div>
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr("What did you get done? (optional)")}
            className="mt-3 w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 min-h-[48px] text-base text-white placeholder:text-neutral-500 focus:outline-none focus:border-neutral-500" />
          <button onClick={punchOut} disabled={busy}
            className="mt-3 w-full rounded-xl bg-red-600 text-white py-4 text-base font-bold disabled:opacity-50">
            {busy ? "…" : tr("Clock out")}
          </button>
        </div>
      ) : (
        <div className="mt-5">
          <div className="mb-1.5 text-[15px] font-semibold text-white">{tr("Pick a job")}</div>
          <div className={`max-h-[46vh] overflow-y-auto ${state.jobs.length ? "rounded-xl border border-border bg-card divide-y divide-border" : ""}`}>
            {state.jobs.length === 0 ? <p className="text-sm text-neutral-400">{tr("No active jobs right now.")}</p> : null}
            {state.jobs.map((j: any) => (
              <button key={j.id} onClick={() => setJobId(j.id)}
                aria-pressed={jobId === j.id} className={`flex min-h-[54px] w-full items-center gap-3 px-3.5 py-2 text-left ${jobId === j.id ? "bg-brand/[0.1]" : ""}`}>
                <span className={`h-5 w-5 shrink-0 rounded-full ${jobId === j.id ? "border-[6px] border-brand" : "border-2 border-neutral-500"}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-white">{j.label}</span>
                  {j.location ? <span className="block truncate text-[13px] text-neutral-400">{j.location}</span> : null}
                </span>
              </button>
            ))}
          </div>
          {err ? <p className="mt-3 text-sm text-red-400">{tr(err)}</p> : null}
          <button onClick={punchIn} disabled={busy || !jobId}
            className="mt-4 w-full rounded-xl bg-emerald-600 text-white py-4 text-base font-bold disabled:opacity-40">
            {busy ? "…" : tr("Clock in")}
          </button>
        </div>
      )}
      {owed ? (
        <div className="mt-4 rounded-xl border border-border bg-card">
          <button onClick={() => setShowOwed((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-left">
            <span className="text-[15px] font-semibold text-white">{tr("Balance owed")}</span>
            <span className="text-lg font-bold tabular-nums text-white">
              ${Number(owed.total).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              <span className="ml-1.5 text-xs font-normal text-neutral-500">{tr(showOwed ? "hide" : "details")}</span>
            </span>
          </button>
          {showOwed ? (
            <div className="border-t border-white/[0.08] px-4 py-2.5">
              {owed.items.length === 0 ? <p className="text-sm text-neutral-400">{tr("You're paid up.")}</p> : (
                <div className="space-y-1.5">
                  {owed.items.map((it: any, i: number) => (
                    <div key={i} className="flex items-baseline gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate text-white">{it.job}</span>
                      <span className="shrink-0 text-xs text-neutral-400">{it.date}</span>
                      <span className="w-20 shrink-0 text-right tabular-nums text-neutral-200">${Number(it.amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
      <p className="mt-4 text-center text-[13px] text-neutral-500">{tr("Hours post straight to the job when you clock out.")}</p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { lang } = useT();
  return (
    <div className="min-h-screen bg-black px-4 py-5">
      <div className="mx-auto max-w-sm">
        <div className="relative mb-4 flex min-h-[44px] items-center justify-center gap-2">
          <img src="/isola-badge.png" alt="" className="h-9 w-9 rounded-full" />
          <span className="font-bold tracking-tight text-white">Isola</span>
          <button onClick={() => setLang(lang === "es" ? "en" : "es")} className="absolute right-0 min-h-[44px] px-1 text-sm font-semibold text-neutral-300">{lang === "es" ? "English" : "Español"}</button>
        </div>
        {children}
      </div>
    </div>
  );
}
