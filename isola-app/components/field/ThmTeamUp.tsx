"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Truck, Construction, HardHat, Package, Camera, Check, Clock } from "lucide-react";
import ThmBrand from "@/components/field/ThmBrand";
import ThmStatement from "@/components/field/ThmStatement";
import { readReceipt } from "@/components/ThmSubmit";
import { showToast } from "@/components/Toaster";

/* Isola × THM Team Up — Tyler's own page in the crew app.
   Top: the running tab (crew_thm_statement — same numbers Mike sees, no job prices or costs).
   Middle: "Log it" — truck, machine, labor or materials on an Isola-held THM job (crew_thm_log).
   Bottom: everything he's logged, with status. Nothing he logs counts until Mike approves it on /thm. */

type Kind = "truck" | "machine" | "labor" | "material";
type Unit = "hours" | "days" | "flat";
type Job = { id: string; name: string; location: string | null; status: string };
type Log = { id: string; job: string; kind: string; what: string | null; unit: Unit; qty: number; rate: number; amount: number; date: string | null; status: string; vendor: string | null; receipt: boolean };
type Rcpt = { b64: string; name: string; mime: string } | null;

const KINDS: { k: Kind; label: string; icon: typeof Truck; ph: string }[] = [
  { k: "truck", label: "Truck", icon: Truck, ph: "e.g. F-550, dump truck" },
  { k: "machine", label: "Machine", icon: Construction, ph: "e.g. Excavator, MT-100, delivery" },
  { k: "labor", label: "Labor", icon: HardHat, ph: "e.g. Tyler, operator" },
  { k: "material", label: "Materials", icon: Package, ph: "e.g. 6 bags concrete, 4in pipe" },
];
const UNITS: { u: Unit; label: string }[] = [{ u: "hours", label: "Hours" }, { u: "days", label: "Days" }, { u: "flat", label: "Flat" }];

const usd = (n: number) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const todayNY = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const num = (s: string) => Number(String(s).replace(/[^0-9.]/g, ""));
const fmtDay = (s: string | null) => {
  if (!s) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const inp = "w-full rounded-lg border border-white/15 bg-neutral-950 px-3 py-2.5 text-[15px] text-white placeholder:text-neutral-500 focus:border-white/60 focus:outline-none";
const lbl = "mb-1 block text-xs font-semibold uppercase tracking-wider text-neutral-400";

export default function ThmTeamUp() {
  const sb = useMemo(() => createClient(), []);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [preview, setPreview] = useState(false);
  const [dead, setDead] = useState("");
  const [logs, setLogs] = useState<Log[]>([]);
  const [kind, setKind] = useState<Kind>("truck");
  const [unit, setUnit] = useState<Unit>("flat");
  const [f, setF] = useState({ job: "", label: "", qty: "", rate: "", date: todayNY(), vendor: "", notes: "" });
  const [rcpt, setRcpt] = useState<Rcpt>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [stmtKey, setStmtKey] = useState(0);

  const loadLogs = () => sb.rpc("crew_thm_my_logs").then(({ data }) => setLogs((data as Log[]) ?? []));
  useEffect(() => {
    sb.rpc("crew_thm_log_jobs").then(({ data, error }) => {
      const d = data as { ok: boolean; error?: string; preview?: boolean; jobs?: Job[] } | null;
      if (error || !d?.ok) return setDead(d?.error || "Couldn't load your jobs. Pull down to refresh.");
      const list = d.jobs ?? [];
      setJobs(list);
      setPreview(!!d.preview);
      if (list.length === 1) setF((x) => ({ ...x, job: list[0].id }));
    });
    loadLogs();
    /* eslint-disable-next-line */
  }, [sb]);

  const isMat = kind === "material";
  const effUnit: Unit = isMat ? "flat" : unit;
  const qty = effUnit === "flat" ? 1 : num(f.qty);
  const rate = num(f.rate);
  const total = qty > 0 && rate > 0 ? Math.round(qty * rate * 100) / 100 : 0;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (preview) return setErr("Preview — only Tyler's login can send lines.");
    if (!f.job) return setErr("Pick the job.");
    if (isMat && !f.label.trim()) return setErr("Say what you bought.");
    if (effUnit !== "flat" && !(qty > 0)) return setErr(`Enter the ${effUnit}.`);
    if (!(rate > 0)) return setErr(isMat || effUnit === "flat" ? "Enter the amount." : "Enter the rate.");
    setBusy(true);
    const { data, error } = await sb.rpc("crew_thm_log", {
      p_job_id: f.job, p_kind: kind, p_label: f.label, p_unit: effUnit, p_qty: qty, p_rate: rate,
      p_date: f.date || null, p_notes: f.notes, p_vendor: isMat ? f.vendor : null,
      p_receipt_b64: rcpt?.b64 ?? null, p_receipt_mime: rcpt?.mime ?? null,
    });
    setBusy(false);
    if (error) return setErr("That didn't go through. Check your signal and try again.");
    if (!(data as { ok?: boolean })?.ok) return setErr((data as { error?: string })?.error || "That didn't go through.");
    fetch("/api/push/flush", { method: "POST", keepalive: true }).catch(() => {});
    showToast(`Sent ${usd(total)} to Mike`);
    setF({ ...f, label: "", qty: "", rate: "", vendor: "", notes: "", date: todayNY() });
    setRcpt(null);
    loadLogs();
    setStmtKey((k) => k + 1);
  }

  return (
    <div>
      <ThmBrand className="mb-4" />
      <div className="mb-5 text-center">
        <div className="text-[11px] font-bold uppercase tracking-[0.3em] text-brand">Isola × THM</div>
        <h1 className="text-3xl font-extrabold text-white">Team Up</h1>
        <p className="mt-1 text-sm text-neutral-400">Log what you put on the job. Mike OKs it, it goes on the tab.</p>
        {preview ? <p className="mt-2 inline-block rounded-full border border-amber-400/40 px-3 py-1 text-xs font-semibold text-amber-300">Preview — this is what Tyler sees</p> : null}
      </div>

      {/* 1 — the tab */}
      <ThmStatement key={stmtKey} owner={false} />

      {/* 2 — log it */}
      <h2 className="mt-8 text-[11px] font-bold uppercase tracking-widest text-neutral-400">Log it</h2>
      {dead ? <div className="mt-2 rounded-xl border border-white/10 p-4 text-sm text-neutral-300">{dead}</div>
        : !jobs ? <div className="mt-2 text-sm text-neutral-500">Loading…</div>
        : jobs.length === 0 ? <div className="mt-2 rounded-xl border border-white/10 p-4 text-sm text-neutral-300">No open Isola jobs to log on right now.</div>
        : (
        <form onSubmit={submit} className="mt-2 space-y-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <div className="grid grid-cols-4 gap-2">
            {KINDS.map(({ k, label, icon: Icon }) => (
              <button type="button" key={k} onClick={() => { setKind(k); setErr(""); if (k === "labor") setUnit("hours"); }}
                className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border text-xs font-semibold ${kind === k ? "border-brand bg-brand text-neutral-950" : "border-white/15 text-neutral-300"}`}>
                <Icon size={20} />{label}
              </button>
            ))}
          </div>

          <div>
            <label className={lbl}>Job</label>
            <select className={inp} value={f.job} onChange={set("job")}>
              <option value="">Pick the job…</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
            </select>
          </div>

          <div>
            <label className={lbl}>{isMat ? "What did you buy?" : "Which one / who"}</label>
            <input className={inp} value={f.label} onChange={set("label")} placeholder={KINDS.find((x) => x.k === kind)?.ph} />
          </div>

          {!isMat ? (
            <div>
              <label className={lbl}>Charged by</label>
              <div className="grid grid-cols-3 gap-2">
                {UNITS.map(({ u, label }) => (
                  <button type="button" key={u} onClick={() => setUnit(u)}
                    className={`min-h-[44px] rounded-lg border text-sm font-semibold ${unit === u ? "border-white bg-white text-neutral-950" : "border-white/15 text-neutral-300"}`}>{label}</button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            {effUnit !== "flat" ? (
              <div><label className={lbl}>{effUnit === "hours" ? "Hours" : "Days"}</label>
                <input className={inp} inputMode="decimal" value={f.qty} onChange={set("qty")} placeholder="0" /></div>
            ) : null}
            <div className={effUnit === "flat" ? "col-span-1" : ""}>
              <label className={lbl}>{isMat ? "Amount paid" : effUnit === "flat" ? "Amount" : `Rate per ${effUnit === "hours" ? "hour" : "day"}`}</label>
              <input className={inp} inputMode="decimal" value={f.rate} onChange={set("rate")} placeholder="$0.00" />
            </div>
            <div><label className={lbl}>Date</label>
              <input className={inp} type="date" value={f.date} onChange={set("date")} /></div>
          </div>

          {isMat ? (
            <div><label className={lbl}>Where (store)</label>
              <input className={inp} value={f.vendor} onChange={set("vendor")} placeholder="Home Depot, supply yard…" /></div>
          ) : null}

          <div><label className={lbl}>Notes</label>
            <input className={inp} value={f.notes} onChange={set("notes")} placeholder={kind === "labor" ? "e.g. 7:00–3:30" : "Optional"} /></div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-white/25 px-3 py-3 hover:border-white/60">
            <span className="flex items-center gap-2 text-sm font-semibold text-white"><Camera size={16} /> {isMat ? "Receipt photo" : "Photo (optional)"}</span>
            <span className={`truncate text-xs ${rcpt ? "font-semibold text-emerald-300" : "text-neutral-500"}`}>{rcpt ? "Attached" : "Take or choose"}</span>
            <input type="file" accept="image/*,application/pdf" className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0]; e.currentTarget.value = "";
                if (!file) return;
                if (file.size > 15_000_000) return setErr("That file is too big. Try a photo.");
                setErr("");
                setRcpt(await readReceipt(file));
              }} />
          </label>

          <div className="flex items-center justify-between rounded-lg bg-black/40 px-3 py-2.5">
            <span className="text-sm text-neutral-400">{effUnit === "flat" ? "Total" : `${qty || 0} ${effUnit} × ${usd(rate)}`}</span>
            <span className="text-lg font-extrabold tabular-nums text-white">{usd(total)}</span>
          </div>

          {err ? <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-300">{err}</div> : null}

          <button type="submit" disabled={busy || preview} className="w-full rounded-lg bg-white px-4 py-3 text-[15px] font-bold text-neutral-950 disabled:opacity-50">
            {busy ? "Sending…" : "Send to Mike"}
          </button>
          <p className="text-center text-xs text-neutral-500">It shows as waiting until Mike OKs it — then it counts on the tab.</p>
        </form>
      )}

      {/* 3 — what he's logged */}
      <h2 className="mt-8 text-[11px] font-bold uppercase tracking-widest text-neutral-400">What you've logged</h2>
      <div className="mt-2 overflow-hidden rounded-xl border border-white/10">
        {logs.length === 0 ? <div className="p-4 text-sm text-neutral-400">Nothing logged yet.</div> : logs.map((l) => {
          const ok = l.status === "approved";
          return (
            <div key={l.id} className="flex items-start gap-3 border-b border-white/[0.06] px-4 py-3 last:border-0">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-white">
                  {(l.kind === "material" ? "Materials" : l.kind.charAt(0).toUpperCase() + l.kind.slice(1)) + (l.what ? ` — ${l.what}` : "")}
                </div>
                <div className="text-xs text-neutral-400">
                  {[l.job, l.unit !== "flat" ? `${Number(l.qty)} ${l.unit} × ${usd(l.rate)}` : null, l.vendor, fmtDay(l.date)].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-sm font-bold tabular-nums text-white">{usd(l.amount)}</div>
                <div className={`flex items-center justify-end gap-1 text-xs font-semibold ${ok ? "text-emerald-300" : "text-amber-300"}`}>
                  {ok ? <Check size={12} /> : <Clock size={12} />}{ok ? "On the tab" : "Waiting on Mike"}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
