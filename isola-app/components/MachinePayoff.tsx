"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { withTimeout, firstError } from "@/lib/load";
import { money, fmtDate, todayISO, jobLabel } from "@/lib/format";
import { showError, showToast } from "@/components/Toaster";
import { ask } from "@/components/Dialogs";
import { PageHeader, Stat, ListSkeleton, LoadError, Progress } from "@/components/ui/bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import MoneyInput from "@/components/MoneyInput";
import JobPicker from "@/components/JobPicker";
import { Plus, Pencil, Trash2, Tractor } from "lucide-react";

/* ============================================================
   KUBOTA PAYOFF (v8.0, 11/30/26)

   Mike's rule: the regular $1,013/mo (payment + insurance) lives in
   daily overhead. On top of that, every job that uses the machine
   carries a $500 machine charge that goes to Isola, and that money
   goes to EXTRA payments on the loan.

   This screen keeps that honest:
     charges collected − extra payments made = money set aside but
     not yet sent to Kubota.
   Payoff date is projected two ways: regular payments only, and
   regular + the extra-payment pace of the last 6 months (or the
   charge pace, if no extras are logged yet).
   ============================================================ */

const months = (n: number) => {
  if (!isFinite(n) || n <= 0) return "—";
  const d = new Date(); d.setMonth(d.getMonth() + Math.ceil(n));
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
};

// months to pay off balance B at monthly rate r with monthly payment P
function payoffMonths(B: number, aprPct: number, P: number): number {
  if (!(B > 0) || !(P > 0)) return NaN;
  const r = (aprPct || 0) / 100 / 12;
  if (r === 0) return B / P;
  if (P <= B * r) return Infinity;
  return -Math.log(1 - (r * B) / P) / Math.log(1 + r);
}

export default function MachinePayoff() {
  const supabase = useMemo(() => createClient(), []);
  const [m, setM] = useState<any>(null);
  const [rows, setRows] = useState<any[] | null>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState<null | { kind: "job_charge" | "extra_payment"; entry_date: string; amount: string; job_id: string; notes: string }>(null);
  const [loan, setLoan] = useState<null | { loan_balance: string; balance_as_of: string; loan_payment: string; apr: string }>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setErr(null);
    try {
      const [e, j] = await withTimeout(Promise.all([
        supabase.from("equipment").select("*").ilike("name", "%SL1000%").limit(1),
        supabase.from("jobs").select("id,job_name,customer,location,job,status,paid_date"),
      ]));
      const bad = firstError(e, j);
      if (bad) throw new Error(bad);
      const mach = (e.data ?? [])[0];
      if (!mach) throw new Error("Kubota SL1000 isn't in the equipment list.");
      const l = await supabase.from("machine_ledger").select("*").eq("equipment_id", mach.id).order("entry_date", { ascending: false });
      if (l.error) throw new Error(l.error.message);
      setM(mach); setJobs(j.data ?? []); setRows(l.data ?? []);
    } catch (e: any) {
      setErr(e?.message === "timeout" ? "No response — check your signal." : e?.message ?? String(e));
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const header = <PageHeader title="Kubota payoff" sub="Machine charges in, extra payments out, and when the SL1000 is paid off" />;
  if (err) return <div>{header}<LoadError message={err} onRetry={load} /></div>;
  if (!rows || !m) return <div>{header}<ListSkeleton /></div>;

  const charges = rows.filter((r) => r.kind === "job_charge");
  const extras = rows.filter((r) => r.kind === "extra_payment");
  const sum = (a: any[]) => a.reduce((s, r) => s + Number(r.amount || 0), 0);
  const collected = sum(charges), extraPaid = sum(extras);
  const setAside = collected - extraPaid;

  const asOf = m.balance_as_of as string | null;
  const extrasSince = asOf ? sum(extras.filter((r) => r.entry_date > asOf)) : 0;
  const B = Number(m.loan_balance || 0);
  const estBal = B > 0 ? Math.max(0, B - extrasSince) : 0;
  const P = Number(m.loan_payment || 0);
  const apr = Number(m.apr || 0);

  const sixAgo = (() => { const d = new Date(); d.setMonth(d.getMonth() - 6); return d.toISOString().slice(0, 10); })();
  const extra6 = sum(extras.filter((r) => r.entry_date >= sixAgo)) / 6;
  const charge6 = sum(charges.filter((r) => r.entry_date >= sixAgo)) / 6;
  const pace = extra6 > 0 ? extra6 : charge6;

  const nRegular = payoffMonths(estBal, apr, P);
  const nFast = payoffMonths(estBal, apr, P + pace);
  const saved = isFinite(nRegular) && isFinite(nFast) ? nRegular - nFast : NaN;
  const paidPct = B > 0 ? ((B - estBal) / B) * 100 : 0;

  async function saveEntry() {
    if (!form) return;
    const amt = Number(form.amount);
    if (!(amt > 0)) return showError("Enter an amount.");
    if (form.kind === "job_charge" && !form.job_id) return showError("Pick the job that used the machine.");
    setBusy(true);
    const { error } = await supabase.from("machine_ledger").insert({ equipment_id: m.id, kind: form.kind, amount: amt, entry_date: form.entry_date, job_id: form.job_id || null, notes: form.notes.trim() || null });
    setBusy(false);
    if (error) return showError("Couldn't save: " + error.message);
    showToast(form.kind === "job_charge" ? "Machine charge logged" : "Extra payment logged"); setForm(null); load();
  }
  async function saveLoan() {
    if (!loan) return;
    setBusy(true);
    const n = (v: string) => (v.trim() === "" ? null : Number(v.replace(/[$,%\s]/g, "")));
    const { error } = await supabase.from("equipment").update({ loan_balance: n(loan.loan_balance), balance_as_of: loan.balance_as_of || null, loan_payment: n(loan.loan_payment), apr: n(loan.apr) }).eq("id", m.id);
    setBusy(false);
    if (error) return showError("Couldn't save: " + error.message);
    showToast("Loan updated"); setLoan(null); load();
  }
  async function del(r: any) {
    if (!(await ask({ title: "Delete this entry?", confirm: "Delete", danger: true }))) return;
    const { error } = await supabase.from("machine_ledger").delete().eq("id", r.id);
    if (error) return showError("Couldn't delete: " + error.message);
    showToast("Deleted"); load();
  }
  const jobName = (id: string | null) => { const j = jobs.find((x) => x.id === id); return j ? jobLabel(j) : ""; };

  return (
    <div className="space-y-5 pb-28">
      {header}

      {!B ? (
        <Card className="border-amber-500/40">
          <CardContent className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center">
            <p className="flex-1 text-sm text-neutral-300">Add the loan balance, monthly loan payment (without insurance) and rate so the payoff date can be worked out.</p>
            <Button onClick={() => setLoan({ loan_balance: "", balance_as_of: todayISO(), loan_payment: "", apr: "" })}>Add loan details</Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Est. balance" value={B ? money(estBal) : "—"} hint={asOf ? `${money(B)} on ${fmtDate(asOf)}${extrasSince ? ` − ${money(extrasSince)} extra` : ""}` : "not set"} />
        <Stat label="Charges collected" value={money(collected)} hint={`${charges.length} jobs × machine`} />
        <Stat label="Extra paid" value={money(extraPaid)} tone={extraPaid ? "ok" : undefined} hint={`${extras.length} payments`} />
        <Stat label="Set aside, not sent" value={money(setAside)} tone={setAside > 0 ? "warn" : undefined} hint={setAside > 0 ? "send it to Kubota" : "all caught up"} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Tractor size={16} /> Payoff</CardTitle>
          <Button variant="ghost" size="sm" className="ml-auto h-9" onClick={() => setLoan({ loan_balance: m.loan_balance != null ? String(m.loan_balance) : "", balance_as_of: m.balance_as_of ?? todayISO(), loan_payment: m.loan_payment != null ? String(m.loan_payment) : "", apr: m.apr != null ? String(m.apr) : "" })}><Pencil size={14} /> Loan details</Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {B && P ? (
            <>
              <Progress value={paidPct} tone="ok" className="h-2" />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-neutral-950 px-3 py-2">
                  <div className="text-xs text-neutral-500">Regular payments only ({money(P)}/mo)</div>
                  <div className="text-lg font-semibold text-white">{nRegular === Infinity ? "Payment doesn't cover interest" : months(nRegular)}</div>
                </div>
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.05] px-3 py-2">
                  <div className="text-xs text-neutral-500">With extras at {money(Math.round(pace))}/mo {extra6 > 0 ? "(last 6 mo of extra payments)" : "(machine-charge pace)"}</div>
                  <div className="text-lg font-semibold text-emerald-300">{pace > 0 ? months(nFast) : "Log charges to see it"}</div>
                </div>
              </div>
              {isFinite(saved) && saved >= 1 ? <p className="text-sm text-neutral-300">The machine charges pay it off about <span className="font-semibold text-white">{Math.round(saved)} months sooner</span>.</p> : null}
              <p className="text-xs text-neutral-500">{apr ? `${apr}% APR.` : "No rate entered — treated as 0%, so dates run a little early."} Update the balance from a Kubota statement now and then to keep it true.</p>
            </>
          ) : <p className="text-sm text-neutral-500">Needs the balance and the monthly loan payment.</p>}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setForm({ kind: "job_charge", entry_date: todayISO(), amount: String(m.job_charge || 500), job_id: "", notes: "" })}><Plus size={16} /> Machine charge</Button>
        <Button variant="outline" onClick={() => setForm({ kind: "extra_payment", entry_date: todayISO(), amount: setAside > 0 ? String(setAside) : "", job_id: "", notes: "" })}><Plus size={16} /> Extra payment</Button>
      </div>

      {form ? (
        <Card>
          <CardHeader><CardTitle>{form.kind === "job_charge" ? "Machine charge on a job" : "Extra payment to Kubota"}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {form.kind === "job_charge" ? <Field label="Job"><JobPicker jobs={jobs} value={form.job_id} onChange={(id) => setForm({ ...form, job_id: id })} /></Field> : null}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date"><Input type="date" value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} /></Field>
              <Field label="Amount"><MoneyInput value={form.amount} onChange={(v: string) => setForm({ ...form, amount: v })} /></Field>
            </div>
            <Field label="Note"><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={form.kind === "extra_payment" ? "check # / confirmation" : "optional"} /></Field>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>
              <Button onClick={saveEntry} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {loan ? (
        <Card>
          <CardHeader><CardTitle>Loan details</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Balance"><MoneyInput value={loan.loan_balance} onChange={(v: string) => setLoan({ ...loan, loan_balance: v })} /></Field>
              <Field label="As of"><Input type="date" value={loan.balance_as_of} onChange={(e) => setLoan({ ...loan, balance_as_of: e.target.value })} /></Field>
              <Field label="Monthly loan payment (no insurance)"><MoneyInput value={loan.loan_payment} onChange={(v: string) => setLoan({ ...loan, loan_payment: v })} /></Field>
              <Field label="Rate (APR %)"><Input inputMode="decimal" value={loan.apr} onChange={(e) => setLoan({ ...loan, apr: e.target.value })} placeholder="e.g. 6.9" /></Field>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setLoan(null)}>Cancel</Button>
              <Button onClick={saveLoan} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle>History</CardTitle></CardHeader>
        <CardContent className="space-y-1">
          {rows.length === 0 ? <p className="text-sm text-neutral-500">Nothing logged yet. Add a machine charge each time a job uses the SL1000.</p> : rows.map((r) => (
            <div key={r.id} className="flex min-h-[44px] items-center justify-between gap-2 border-b border-border/60 py-1 text-sm last:border-0">
              <div className="min-w-0">
                <div className="truncate text-neutral-200">{r.kind === "job_charge" ? `Machine charge · ${jobName(r.job_id) || "job"}` : "Extra payment to Kubota"}</div>
                <div className="truncate text-xs text-neutral-500">{fmtDate(r.entry_date)}{r.notes ? ` · ${r.notes}` : ""}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span className={r.kind === "extra_payment" ? "tabular-nums text-emerald-300" : "tabular-nums text-white"}>{r.kind === "extra_payment" ? "−" : "+"}{money(Number(r.amount))}</span>
                <Button variant="ghost" size="icon" aria-label="Delete" className="text-neutral-500 hover:text-red-300" onClick={() => del(r)}><Trash2 size={15} /></Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
