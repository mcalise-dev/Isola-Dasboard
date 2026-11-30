"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { withTimeout, firstError } from "@/lib/load";
import { money, jobLabel, fmtDate } from "@/lib/format";
import { fixedDraws, stageDue } from "@/lib/draws";
import { askText } from "@/components/Dialogs";
import { showError, showToast } from "@/components/Toaster";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileDiff, Receipt, RotateCcw } from "lucide-react";

/* ============================================================
   READY TO BILL (v8.0, 11/30/26)

   Progress billing, so money doesn't wait for the end of the job.
   A draw becomes "ready" when the job reaches its stage:
     deposit  → Booked or later
     midpoint → In progress or later
     balance  → Complete
   Draws apply when the job's terms spell out a deposit, or when a
   fixed-price job of $10k+ has no terms set (the 33/33/balance
   default). Smaller jobs bill on completion and already show under
   "Complete but not invoiced". Approved change orders not yet on an
   invoice are listed too.

   Nothing here sends anything. "Mark invoiced" just records the
   QuickBooks invoice # once Mike (or Claude, on his say-so) has
   made the DRAFT. THM-held contracts and T&M jobs are left out —
   they bill their own way.
   ============================================================ */

const STAGES = [
  { key: "deposit", label: "Deposit", pct: 33, from: ["booked", "progress", "complete"] },
  { key: "midpoint", label: "Midpoint", pct: 33, from: ["progress", "complete"] },
  { key: "balance", label: "Balance", pct: 34, from: ["complete"] },
] as const;

type Item = { id: string; kind: "draw" | "co"; job: any; stage?: string; label: string; amount: number; coId?: string };

export default function ReadyToBill() {
  const supabase = useMemo(() => createClient(), []);
  const [data, setData] = useState<{ jobs: any[]; fin: any[]; pays: any[]; bills: any[]; cos: any[] } | null>(null);
  const [busy, setBusy] = useState("");

  async function load() {
    try {
      const [j, f, p, b, c] = await withTimeout(Promise.all([
        supabase.from("jobs").select("id,job_name,customer,location,job,status,terms,billing_type,contract_holder,invoiced_date,paid_date").in("status", ["booked", "progress", "complete"]),
        supabase.from("job_financials").select("job_id,contract_base,contract_total,paid_to_date"),
        supabase.from("payments").select("job_id,stage,amount"),
        supabase.from("draw_bills").select("id,job_id,stage,amount,qbo_ref,billed_on"),
        supabase.from("change_orders").select("id,job_id,co_number,title,amount,status,billed"),
      ]));
      const e = firstError(j, f, p, b, c);
      if (e) throw new Error(e);
      setData({ jobs: j.data ?? [], fin: f.data ?? [], pays: p.data ?? [], bills: b.data ?? [], cos: c.data ?? [] });
    } catch {
      setData({ jobs: [], fin: [], pays: [], bills: [], cos: [] });
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  if (!data) return null;

  const fin = new Map(data.fin.map((f) => [f.job_id, f]));
  const items: Item[] = [];
  const billedDraws: { job: any; bill: any }[] = [];

  for (const job of data.jobs) {
    if (job.contract_holder === "thm" || job.billing_type === "tm" || job.paid_date) continue;
    const f = fin.get(job.id);
    const base = Number(f?.contract_base || 0);
    const total = Number(f?.contract_total || 0);
    if (!(base > 0)) continue;
    const terms = String(job.terms ?? "");
    const usesDraws = /deposit/i.test(terms) || (!terms.trim() && base >= 10000);
    if (!usesDraws) continue;
    const fx = fixedDraws(terms);
    for (const s of STAGES) {
      const bill = data.bills.find((b) => b.job_id === job.id && b.stage === s.key);
      if (bill) { billedDraws.push({ job, bill }); continue; }
      if (!(s.from as readonly string[]).includes(job.status)) continue;
      // balance on a complete job that's already marked invoiced is handled by the job itself
      if (s.key === "balance" && job.invoiced_date) continue;
      const due = stageDue(s.key, s.key === "balance" ? total : base, s.pct, fx);
      const got = data.pays.filter((p) => p.job_id === job.id && p.stage === s.key).reduce((a, p) => a + Number(p.amount || 0), 0);
      const left = Math.round((due - got) * 100) / 100;
      if (left > 0.5) items.push({ id: `${job.id}:${s.key}`, kind: "draw", job, stage: s.key, label: s.label, amount: left });
    }
  }
  const jobsById = new Map(data.jobs.map((j) => [j.id, j]));
  for (const c of data.cos) {
    if (c.status !== "approved" || c.billed) continue;
    const job = jobsById.get(c.job_id);
    // job paid off (or not live) → the CO money already came in with it
    if (!job || job.paid_date) continue;
    items.push({ id: `co:${c.id}`, kind: "co", job, label: `CO #${c.co_number} · ${c.title}`, amount: Number(c.amount || 0), coId: c.id });
  }

  if (!items.length && !billedDraws.length) return null;
  const total = items.reduce((a, i) => a + i.amount, 0);

  async function markInvoiced(it: Item) {
    const ref = await askText({ title: `Invoiced — ${jobLabel(it.job)}`, body: `${it.label} · ${money(it.amount)}. QuickBooks invoice number (leave blank if you don't have it yet).`, placeholder: "e.g. 2026-ISOLA-071", initial: "" });
    if (ref == null) return;
    setBusy(it.id);
    const res = it.kind === "co"
      ? await supabase.from("change_orders").update({ billed: true, billed_at: new Date().toISOString().slice(0, 10), notes: ref.trim() ? `QB ${ref.trim()}` : undefined, updated_at: new Date().toISOString() }).eq("id", it.coId!)
      : await supabase.from("draw_bills").insert({ job_id: it.job.id, stage: it.stage, amount: it.amount, qbo_ref: ref.trim() || null });
    setBusy("");
    if (res.error) return showError("Couldn't save: " + res.error.message);
    showToast("Marked invoiced"); load();
  }
  async function undo(bill: any) {
    setBusy(bill.id);
    const { error } = await supabase.from("draw_bills").delete().eq("id", bill.id);
    setBusy("");
    if (error) return showError("Couldn't undo: " + error.message);
    showToast("Moved back to ready"); load();
  }

  return (
    <Card className={items.length ? "border-sky-500/40" : undefined}>
      <CardHeader className="items-baseline">
        <CardTitle className="flex items-center gap-2"><Receipt size={16} /> Ready to bill{items.length ? ` · ${items.length}` : ""}</CardTitle>
        {items.length ? <span className="ml-auto text-lg font-semibold tabular-nums text-sky-300">{money(total)}</span> : null}
      </CardHeader>
      <CardContent className="space-y-1.5">
        {items.map((it) => (
          <div key={it.id} className="flex min-h-[48px] items-center justify-between gap-3 rounded-lg border border-border bg-neutral-950 px-3 py-2">
            <Link href={`/billing?job=${it.job.id}`} className="min-w-0 flex-1 hover:underline">
              <div className="truncate text-sm font-semibold text-white">{jobLabel(it.job)}</div>
              <div className="truncate text-xs text-neutral-400">{it.kind === "co" ? <><FileDiff size={12} className="mr-1 inline" />{it.label}</> : `${it.label} draw`}</div>
            </Link>
            <span className="shrink-0 tabular-nums text-white">{money(it.amount)}</span>
            <Button size="sm" variant="outline" className="h-9 shrink-0" disabled={busy === it.id} onClick={() => markInvoiced(it)}>Mark invoiced</Button>
          </div>
        ))}
        {!items.length ? <p className="text-sm text-neutral-500">Nothing waiting — every draw that's due is on an invoice.</p> : (
          <p className="pt-1 text-xs text-neutral-500">Tell Claude &quot;draft the ready-to-bill invoices&quot; and it makes them as QuickBooks drafts — nothing goes to a customer until you send it.</p>
        )}
        {billedDraws.length ? (
          <details className="pt-1">
            <summary className="cursor-pointer text-xs text-neutral-500">Draws already invoiced · {billedDraws.length}</summary>
            <div className="mt-1 space-y-1">
              {billedDraws.map(({ job, bill }) => (
                <div key={bill.id} className="flex items-center justify-between gap-2 text-xs text-neutral-400">
                  <span className="truncate">{jobLabel(job)} · {bill.stage} · {money(Number(bill.amount))}{bill.qbo_ref ? ` · #${bill.qbo_ref}` : ""} · {fmtDate(bill.billed_on)}</span>
                  <Button size="sm" variant="ghost" className="h-8 px-2 text-xs text-neutral-500" disabled={busy === bill.id} onClick={() => undo(bill)}><RotateCcw size={12} /> Undo</Button>
                </div>
              ))}
            </div>
          </details>
        ) : null}
      </CardContent>
    </Card>
  );
}
