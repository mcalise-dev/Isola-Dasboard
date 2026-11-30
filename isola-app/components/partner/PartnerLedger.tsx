"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fmtDate } from "@/lib/format";
import { isTestCopy } from "@/lib/testCopy";
import { Button } from "@/components/ui/button";
import { showError, showToast } from "@/components/Toaster";
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Plus, Trash2, X } from "lucide-react";

/* v98 running balance between Isola and a job partner (Mike 11/30: "once we complete jobs …
   let there be a running balance of what is owed and what was paid and have it be recorded,
   and when it was paid").
   - A job goes on it when it's complete (or its final split is set): what Isola owes the partner
     on it (their split + their approved lines). Jobs still going are not on it.
   - Mike records each payment here (which way, amount, date, how, note).
   - The partner sees the same ledger read-only on their dashboard: the balance, the amount per
     finished job and the payments with dates. Never prices, costs or the split math. */

export type LRow = {
  kind: "job" | "payment"; date: string | null; job_id: string | null; label: string;
  direction: "to_partner" | "from_partner" | null; note: string | null;
  amount: number; change: number; balance: number; id: string | null;
};
export type Ledger = { owed: number; paid_to_partner: number; paid_by_partner: number; balance: number; rows: LRow[] };

const usd = (n: number) => (n < 0 ? "-$" : "$") + Math.abs(Number(n || 0)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const todayNY = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

// oldest first, running balance (+ = Isola owes the partner); same math as partner_ledger_data
export function rebuild(rows: LRow[]): Ledger {
  const sorted = [...rows].sort((a, b) =>
    (a.date ?? "9999").localeCompare(b.date ?? "9999") || (a.kind === b.kind ? 0 : a.kind === "job" ? -1 : 1));
  let bal = 0, owed = 0, out = 0, inn = 0;
  const done = sorted.map((r) => {
    const change = r.kind === "job" ? Number(r.amount) : r.direction === "to_partner" ? -Number(r.amount) : Number(r.amount);
    if (r.kind === "job") owed += Number(r.amount); else if (r.direction === "to_partner") out += Number(r.amount); else inn += Number(r.amount);
    bal = Math.round((bal + change) * 100) / 100;
    return { ...r, change, balance: bal };
  });
  return { owed, paid_to_partner: out, paid_by_partner: inn, balance: bal, rows: done };
}

// Sample numbers, only on a test copy before the database has the ledger
export const SAMPLE_LEDGER: Ledger = rebuild([
  { kind: "job", date: "2026-11-20", job_id: null, label: "Sample job (test copy)", direction: null, note: null, amount: 2500, change: 0, balance: 0, id: "s1" },
  { kind: "payment", date: "2026-11-25", job_id: null, label: "", direction: "to_partner", note: "Check · sample", amount: 1000, change: 0, balance: 0, id: "s2" },
]);

/* The balance and the ledger lines. `you` = the partner's own view ("Isola owes you"). */
export function LedgerView({ ledger, name, you = false, onDelete }: {
  ledger: Ledger; name: string; you?: boolean; onDelete?: (r: LRow) => void;
}) {
  const b = Number(ledger.balance || 0);
  const head = Math.abs(b) < 0.005 ? "All square"
    : b > 0 ? (you ? "Isola owes you" : `You owe ${name}`)
    : (you ? "You owe Isola" : `${name} owes you`);
  const them = you ? "you" : name;
  const rows = [...ledger.rows].reverse(); // newest first

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-4">
        <div className="text-[11px] font-bold uppercase tracking-widest text-neutral-400">Balance{you ? " with Isola" : ` with ${name}`}</div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <div className="text-3xl font-extrabold tabular-nums text-white">{usd(Math.abs(b))}</div>
          <div className={`text-sm font-semibold ${Math.abs(b) < 0.005 ? "text-emerald-300" : "text-brand"}`}>{head}</div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-neutral-400">
          <div>Finished jobs: <span className="font-semibold tabular-nums text-neutral-200">{usd(ledger.owed)}</span></div>
          <div>Paid to {them}: <span className="font-semibold tabular-nums text-neutral-200">{usd(ledger.paid_to_partner)}</span></div>
          {Number(ledger.paid_by_partner) > 0 ? (
            <div>Paid by {them}: <span className="font-semibold tabular-nums text-neutral-200">{usd(ledger.paid_by_partner)}</span></div>
          ) : null}
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="px-4 py-4 text-sm text-neutral-400">
          Nothing yet. A job goes on here once it's finished, and every payment shows with its date.
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((r, i) => {
            const job = r.kind === "job";
            const out = r.direction === "to_partner";
            const title = job ? r.label
              : out ? (you ? "Isola paid you" : `You paid ${name}`)
              : (you ? "You paid Isola" : `${name} paid you`);
            const sub = [r.date ? fmtDate(r.date) : null, job ? "job finished" : null, !job && r.label ? r.label : null, r.note].filter(Boolean).join(" · ");
            const Icon = job ? CheckCircle2 : out ? ArrowUpRight : ArrowDownLeft;
            return (
              <li key={r.id ?? `${r.kind}-${r.job_id}-${i}`} className="flex items-center gap-3 px-4 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05]">
                  <Icon size={15} className={job ? "text-neutral-300" : "text-emerald-300"} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-white">{title}</div>
                  <div className="truncate text-xs text-neutral-400">{sub}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className={`text-sm font-bold tabular-nums ${job ? "text-white" : "text-emerald-300"}`}>{job ? "+" : "−"}{usd(Math.abs(r.change)).replace("-", "")}</div>
                  <div className="text-[11px] tabular-nums text-neutral-500">bal {usd(r.balance)}</div>
                </div>
                {onDelete && !job && r.id ? (
                  <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => onDelete(r)} aria-label="Delete payment"><Trash2 size={14} /></Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* Mike's tab: the ledger plus a form to record a payment. */
export default function PartnerLedger({ code, name, reload = 0 }: { code: string; name: string; reload?: number }) {
  const sb = useMemo(() => createClient(), []);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [test, setTest] = useState(false);
  const [local, setLocal] = useState<LRow[]>([]);
  const [jobs, setJobs] = useState<{ id: string; job_name: string | null }[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const blank = { direction: "to_partner" as "to_partner" | "from_partner", amount: "", date: todayNY(), method: "", note: "", job_id: "" };
  const [f, setF] = useState(blank);

  async function load() {
    const t = isTestCopy(); setTest(t);
    const [{ data, error }, js] = await Promise.all([
      sb.rpc("partner_ledger", { p_code: code }),
      sb.from("jobs").select("id,job_name").eq("partner", code).neq("status", "lost").order("created_at", { ascending: false }),
    ]);
    setJobs((js.data as any[]) ?? []);
    if (!error && data) return setLedger(data as Ledger);
    setLedger(t ? SAMPLE_LEDGER : { owed: 0, paid_to_partner: 0, paid_by_partner: 0, balance: 0, rows: [] });
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [code, reload]);

  const shown = useMemo(() => (ledger ? (local.length ? rebuild([...ledger.rows, ...local]) : ledger) : null), [ledger, local]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const amount = Math.round(Number(String(f.amount).replace(/[^0-9.]/g, "")) * 100) / 100;
    if (!(amount > 0)) return showError("Enter the amount.");
    if (!f.date) return showError("Pick the date it was paid.");
    const jobName = jobs.find((j) => j.id === f.job_id)?.job_name ?? "";
    const note = [f.method.trim(), f.note.trim()].filter(Boolean).join(" · ") || null;
    if (test) {
      setLocal((l) => [...l, { kind: "payment", date: f.date, job_id: f.job_id || null, label: jobName, direction: f.direction,
        note, amount, change: 0, balance: 0, id: "local-" + Date.now() }]);
      setF(blank); setOpen(false);
      return showToast("Recorded on the test copy only, not saved");
    }
    setBusy(true);
    const { error } = await sb.from("partner_payments").insert({
      partner: code, paid_date: f.date, amount, direction: f.direction,
      method: f.method.trim() || null, note: f.note.trim() || null, job_id: f.job_id || null,
    });
    setBusy(false);
    if (error) return showError("Couldn't record it: " + error.message);
    showToast("Payment recorded");
    setF(blank); setOpen(false); load();
  }
  async function del(r: LRow) {
    if (!confirm(`Delete this ${usd(r.amount)} payment from ${r.date ? fmtDate(r.date) : "the ledger"}? ${name} will stop seeing it too.`)) return;
    if (test || String(r.id).startsWith("local-") || String(r.id).startsWith("s")) {
      if (String(r.id).startsWith("local-")) setLocal((l) => l.filter((x) => x.id !== r.id));
      return;
    }
    const { error } = await sb.from("partner_payments").delete().eq("id", r.id!);
    if (error) return showError("Couldn't delete: " + error.message);
    load();
  }

  if (!shown) return <div className="text-sm text-neutral-500">Loading the balance…</div>;
  const inp = "w-full rounded-lg border border-input bg-black/40 px-3 py-2.5 text-[15px] text-white placeholder:text-neutral-500 focus:border-brand focus:outline-none";
  const lbl = "mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-400";

  return (
    <section className="space-y-3">
      {test ? (
        <div className="rounded-xl border border-brand/50 bg-brand/10 px-4 py-3 text-sm font-semibold text-brand">
          Test copy. {ledger === SAMPLE_LEDGER ? "Sample numbers. " : ""}Payments you record here aren't saved.
        </div>
      ) : null}
      <LedgerView ledger={shown} name={name} onDelete={del} />

      {open ? (
        <form onSubmit={save} className="space-y-3 rounded-xl border border-brand/40 bg-card p-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-white">Record a payment</div>
            <button type="button" onClick={() => setOpen(false)} className="text-neutral-400 hover:text-white" aria-label="Close"><X size={18} /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {([["to_partner", `You paid ${name}`], ["from_partner", `${name} paid you`]] as const).map(([k, t]) => (
              <button key={k} type="button" onClick={() => setF({ ...f, direction: k })}
                className={`rounded-lg border px-3 py-2.5 text-sm font-semibold ${f.direction === k ? "border-brand bg-brand/15 text-white" : "border-border text-neutral-300"}`}>{t}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className={lbl}>Amount</label>
              <input className={inp} inputMode="decimal" placeholder="$0.00" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
            <div><label className={lbl}>Date paid</label>
              <input className={inp} type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
          </div>
          <div><label className={lbl}>How</label>
            <input className={inp} list="pay-methods" placeholder="Check #, cash, Zelle…" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} />
            <datalist id="pay-methods">{["Check", "Cash", "Zelle", "Venmo", "ACH", "Wire"].map((m) => <option key={m} value={m} />)}</datalist></div>
          <div><label className={lbl}>For which job (optional)</label>
            <select className={inp} value={f.job_id} onChange={(e) => setF({ ...f, job_id: e.target.value })}>
              <option value="">Not tied to one job</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.job_name || "Job"}</option>)}
            </select></div>
          <div><label className={lbl}>Note ({name} can see this)</label>
            <input className={inp} placeholder="Optional" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Record payment"}</Button>
        </form>
      ) : (
        <Button variant="outline" onClick={() => setOpen(true)}><Plus size={14} /> Record a payment</Button>
      )}
      <p className="text-xs text-neutral-500">
        A job goes on the balance once it's finished: {name}'s split plus their approved lines. Jobs still going and entries waiting for your OK aren't on it yet.
        {" "}{name} sees this balance and these payments on their dashboard, but never prices, costs or the split math.
      </p>
    </section>
  );
}
