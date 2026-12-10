"use client";
// Payroll — everyone Mike owes, in one place (v10.1, 12/10/26):
//   1. Partners: THM (crew_thm_statement) and every partner in lib/partners (partner_statement) —
//      the same RPCs the Partnerships > THM / NF sub-tabs use, so the totals always match.
//   2. Crew & employees: every unpaid Labor cost plus crew material reimbursements, by person, then job.
//      Source of truth is job_costs.paid = false. Paying someone flips their lines to paid.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { money, fmtDate, jobLabel, todayISO } from "@/lib/format";
import { showError, showToast } from "@/components/Toaster";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PageHeader, SectionTitle, Stat, Empty, ListSkeleton } from "@/components/ui/bits";
import { ChevronDown, ChevronRight, HandCoins, Handshake, Plus, RotateCcw } from "lucide-react";
import { PARTNERS } from "@/lib/partners";

type PartnerOwed = { code: string; name: string; href: string; net: number; jobs: { name: string; total: number }[]; waiting: number };

type Line = { id: string; job_id: string | null; entry_date: string; worker: string | null; vendor: string | null; category: string | null; hours: number | null; rate: number | null; amount: number; notes: string | null; paid: boolean; updated_at: string };

const CREW_OWED = "category.eq.Labor,and(category.eq.Materials,worker.not.is.null)";
const isReimb = (l: Line) => l.category === "Materials";

const who = (l: Line) => (l.worker || l.vendor || "Unnamed").trim();

export default function OwedTab() {
  const sb = useMemo(() => createClient(), []);
  const [owed, setOwed] = useState<Line[] | null>(null);
  const [recent, setRecent] = useState<Line[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState("");
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ person: "", job_id: "", amount: "", note: "", date: todayISO() });
  const [crew, setCrew] = useState<string[]>([]);
  const [owners, setOwners] = useState<string[]>([]);
  const [partners, setPartners] = useState<PartnerOwed[] | null>(null);
  const [pays, setPays] = useState<any[]>([]);
  const [paying, setPaying] = useState<{ name: string; total: number } | null>(null);
  const [pf, setPf] = useState({ amount: "", date: todayISO(), method: "Check", ref: "", note: "" });

  const cols = "id,job_id,entry_date,worker,vendor,category,hours,rate,amount,notes,paid,updated_at";
  async function load() {
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const [o, r, j, w] = await Promise.all([
      // Labor, plus materials a crew member bought and gets reimbursed for (those carry a worker).
      // Vendor bills (rentals, materials, dump, fuel) have no worker and never belong on payroll.
      sb.from("job_costs").select(cols).eq("paid", false).or(CREW_OWED).gt("amount", 0).order("entry_date"),
      sb.from("job_costs").select(cols).eq("paid", true).or(CREW_OWED).gte("updated_at", since).order("updated_at", { ascending: false }).limit(40),
      sb.from("jobs").select("id,job_name,customer,location,job,status").order("job_name"),
      sb.from("workers").select("name").eq("active", true).eq("is_owner", false).order("name"),
    ]);
    if (o.error) { showError("Couldn't load: " + o.error.message); setOwed([]); return; }
    setOwed((o.data ?? []) as Line[]);
    setRecent(((r.data ?? []) as Line[]).filter((l) => l.worker || l.vendor));
    setJobs(j.data ?? []);
    setCrew((w.data ?? []).map((x: any) => x.name));
    // partners: same RPCs as the Partnerships tab (positive net = you owe them)
    const st = await Promise.all([
      sb.rpc("crew_thm_statement"),
      ...PARTNERS.map((p) => sb.rpc("partner_statement", { p_code: p.code })),
    ]);
    const openJobs = (d: any) => ((d?.jobs ?? []) as any[]).filter((j) => !j.settled && Number(j.total) !== 0).map((j) => ({ name: j.name, total: Number(j.total) }));
    const ps: PartnerOwed[] = [];
    if (st[0].data) ps.push({ code: "THM", name: "THM (Tyler)", href: "/partnerships/thm", net: Number((st[0].data as any).net || 0), jobs: openJobs(st[0].data), waiting: Number((st[0].data as any).waiting || 0) });
    PARTNERS.forEach((p, i) => {
      const d = st[i + 1].data as any;
      if (d) ps.push({ code: p.code, name: p.name, href: `/partnerships/${p.code.toLowerCase()}`, net: Number(d.net || 0), jobs: openJobs(d), waiting: Number(d.waiting || 0) });
    });
    setPartners(ps);
    const ow = await sb.from("workers").select("name").eq("is_owner", true);
    setOwners((ow.data ?? []).map((x: any) => String(x.name).trim()));
    const ph = await sb.from("crew_payments").select("*").order("paid_on", { ascending: false }).order("created_at", { ascending: false }).limit(200);
    setPays(ph.error ? [] : ph.data ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const jobName = (id: string | null) => {
    if (!id) return "No job (overhead)";
    const j = jobs.find((x) => x.id === id);
    return j ? jobLabel(j) : "Job";
  };

  // person -> job -> lines
  const people = useMemo(() => {
    const m = new Map<string, Line[]>();
    for (const l of owed ?? []) { const k = who(l); m.set(k, [...(m.get(k) ?? []), l]); }
    return [...m.entries()]
      .map(([name, lines]) => {
        const byJob = new Map<string, Line[]>();
        for (const l of lines) { const k = l.job_id ?? ""; byJob.set(k, [...(byJob.get(k) ?? []), l]); }
        return { name, lines, total: lines.reduce((a, l) => a + Number(l.amount || 0), 0), byJob: [...byJob.entries()] };
      })
      .sort((a, b) => b.total - a.total);
  }, [owed]);

  const crewTotal = people.reduce((a, p) => a + p.total, 0);
  const partnerTotal = (partners ?? []).reduce((a, p) => a + Math.max(p.net, 0), 0);
  const grand = crewTotal + partnerTotal;

  async function setPaid(ids: string[], paid: boolean) {
    const { error } = await sb.from("job_costs").update({ paid, updated_at: new Date().toISOString() }).in("id", ids);
    if (error) { showError("Save failed: " + error.message); return false; }
    return true;
  }

  function payPerson(p: { name: string; lines: Line[]; total: number }) {
    setPf({ amount: p.total.toFixed(2), date: todayISO(), method: "Check", ref: "", note: "" });
    setPaying({ name: p.name, total: p.total });
  }
  // Records the payout in crew_payments and marks that person's oldest owed lines paid
  // (splitting a line if the payment covers only part of it).
  async function recordPayment() {
    if (!paying) return;
    const amt = Number(String(pf.amount).replace(/[^0-9.]/g, ""));
    if (!(amt > 0)) { showError("Enter the amount paid."); return; }
    setBusy(paying.name);
    const { data, error } = await sb.rpc("record_crew_payment", {
      p_worker: paying.name, p_amount: amt, p_paid_on: pf.date, p_method: pf.method, p_reference: pf.ref, p_notes: pf.note,
    });
    setBusy("");
    if (error) { showError("Save failed: " + error.message); return; }
    const un = Number((data as any)?.unapplied || 0);
    showToast(`${paying.name} paid ${money(amt)}${un > 0 ? ` — ${money(un)} more than owed, kept as credit` : ""}`);
    setPaying(null); load();
  }
  async function payJob(name: string, lines: Line[]) {
    const t = lines.reduce((a, l) => a + Number(l.amount || 0), 0);
    if (!confirm(`Mark ${name} paid ${money(t)} for this job?`)) return;
    if (await setPaid(lines.map((l) => l.id), true)) showToast(`${name} paid ${money(t)}`);
    load();
  }
  async function toggleLine(l: Line) {
    if (await setPaid([l.id], !l.paid)) load();
  }

  async function addOwed() {
    const amt = Number(String(f.amount).replace(/[^0-9.]/g, ""));
    if (!f.person.trim() || !(amt > 0)) { showError("Who and how much are required."); return; }
    setBusy("add");
    const { error } = await sb.from("job_costs").insert({
      job_id: f.job_id || null, entry_date: f.date, category: "Labor", worker: f.person.trim(),
      amount: amt, paid: false, notes: f.note.trim() || null, status: "ok",
    });
    setBusy("");
    if (error) { showError("Save failed: " + error.message); return; }
    showToast(`Owe ${f.person.trim()} ${money(amt)}`);
    setF({ person: "", job_id: "", amount: "", note: "", date: todayISO() }); setAdding(false); load();
  }

  return (
    <div>
      <PageHeader title="Payroll" sub="Everyone you owe: your partners (THM, Nature's Frontier) and your crew, by person and job"
        actions={<Button size="sm" onClick={() => setAdding((v) => !v)}><Plus size={15} /> Add what I owe</Button>} />

      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat className="col-span-2 sm:col-span-1" label="Total you owe" value={owed && partners ? money(grand) : "—"} tone={grand > 0 ? "warn" : "ok"} />
        <Stat label="Partners" value={partners ? money(partnerTotal) : "—"} hint="THM + Nature's Frontier" />
        <Stat label="Crew & employees" value={owed ? money(crewTotal) : "—"} hint={owed ? `${people.length} ${people.length === 1 ? "person" : "people"}` : undefined} />
      </div>

      <SectionTitle right={<Link href="/partnerships" className="text-xs text-neutral-400 underline">Partnerships</Link>}>Partners</SectionTitle>
      {partners === null ? <ListSkeleton /> : (
        <div className="mb-6 space-y-2.5">
          {partners.map((p) => (
            <Link key={p.code} href={p.href} className="block rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:border-white/20">
              <div className="flex items-center gap-3">
                <Handshake size={16} className="shrink-0 text-neutral-500" />
                <span className="min-w-0 flex-1 truncate text-base font-semibold text-white">{p.name}</span>
                <span className={`text-lg font-semibold tabular-nums ${p.net > 0 ? "text-amber-300" : "text-emerald-300"}`}>{money(Math.abs(p.net))}</span>
                <ChevronRight size={16} className="text-neutral-500" />
              </div>
              <div className="mt-1 pl-7 text-xs text-neutral-400">
                {p.net > 0 ? "You owe them" : p.net < 0 ? "They owe you (not counted in the total)" : "All square"}
                {p.jobs.length ? " · " + p.jobs.map((j) => `${j.name} ${j.total < 0 ? "−" : ""}${money(Math.abs(j.total))}`).join(" · ") : ""}
                {p.waiting > 0 ? <span className="text-amber-300">{` · ${money(p.waiting)} in receipts waiting for your OK`}</span> : null}
              </div>
            </Link>
          ))}
        </div>
      )}

      <SectionTitle>Crew & employees</SectionTitle>
      {adding ? (
        <div className="mb-5 rounded-xl border border-border p-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Input list="owed-crew" placeholder="Who" value={f.person} onChange={(e) => setF({ ...f, person: e.target.value })} />
            <datalist id="owed-crew">{[...new Set([...crew, ...people.map((p) => p.name)])].map((n) => <option key={n} value={n} />)}</datalist>
            <Input inputMode="decimal" placeholder="Amount $" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
            <select value={f.job_id} onChange={(e) => setF({ ...f, job_id: e.target.value })}
              className="col-span-2 h-9 rounded-lg border border-input bg-transparent px-2 text-sm text-white sm:col-span-1">
              <option value="">No job</option>
              {jobs.filter((j) => j.status !== "lost").map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}
            </select>
            <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            <Input placeholder="Note (optional)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
            <Button size="sm" onClick={addOwed} disabled={busy === "add"}>{busy === "add" ? "Saving…" : "Save"}</Button>
          </div>
        </div>
      ) : null}

      {owed === null ? <ListSkeleton /> : people.length === 0 ? (
        <Empty icon={<HandCoins size={28} />} title="Crew is all square" body="No crew member is waiting on money. Labor logged as Owed shows up here." />
      ) : (
        <div className="space-y-2.5">
          {people.map((p) => {
            const isOpen = open[p.name] ?? true;
            return (
              <div key={p.name} className="rounded-xl border border-border bg-card">
                <div className="flex items-center gap-3 px-4 py-3">
                  <button onClick={() => setOpen((s) => ({ ...s, [p.name]: !isOpen }))} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    {isOpen ? <ChevronDown size={16} className="text-neutral-500" /> : <ChevronRight size={16} className="text-neutral-500" />}
                    <span className="truncate text-base font-semibold text-white">{p.name}</span>
                    {owners.includes(p.name) ? <span className="text-xs text-neutral-500">your own labor</span> : null}
                    <span className="text-xs text-neutral-500">{p.byJob.length} job{p.byJob.length === 1 ? "" : "s"}</span>
                  </button>
                  <span className="text-lg font-semibold tabular-nums text-amber-300">{money(p.total)}</span>
                  <Button size="sm" variant="outline" onClick={() => payPerson(p)} disabled={busy === p.name}>Record payment</Button>
                </div>
                {isOpen ? (
                  <div className="border-t border-border px-4 py-2.5 space-y-3">
                    {p.byJob.map(([jid, lines]) => {
                      const t = lines.reduce((a, l) => a + Number(l.amount || 0), 0);
                      return (
                        <div key={jid}>
                          <div className="mb-1 flex items-center gap-2">
                            {jid ? <Link href={`/jobs/${jid}`} className="truncate text-sm font-medium text-neutral-200 hover:underline">{jobName(jid)}</Link>
                              : <span className="text-sm font-medium text-neutral-400">{jobName(null)}</span>}
                            <span className="ml-auto text-sm tabular-nums text-neutral-300">{money(t)}</span>
                            {p.byJob.length > 1 ? <button onClick={() => payJob(p.name, lines)} className="text-[11px] font-semibold text-neutral-400 underline">paid this job</button> : null}
                          </div>
                          <div className="space-y-1">
                            {lines.map((l) => (
                              <div key={l.id} className="flex items-center gap-2 pl-2 text-xs">
                                <span className="w-16 shrink-0 text-neutral-500">{fmtDate(l.entry_date)}</span>
                                <span className="min-w-0 flex-1 truncate text-neutral-400">
                                  {isReimb(l) ? <span className="font-semibold text-sky-300">Materials reimbursement</span>
                                    : l.hours != null ? `Labor · ${Number(l.hours)}h${l.rate != null ? ` @ $${Number(l.rate)}` : ""}` : (l.category ?? "")}
                                  {l.notes ? ` · ${l.notes}` : ""}
                                </span>
                                <span className="tabular-nums text-neutral-200">{money(Number(l.amount || 0))}</span>
                                <button onClick={() => toggleLine(l)}><Badge variant="warning">Owed</Badge></button>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {paying ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" onClick={() => setPaying(null)}>
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-4" onClick={(e) => e.stopPropagation()}>
            <div className="text-base font-semibold text-white">Pay {paying.name}</div>
            <div className="mt-0.5 text-xs text-neutral-400">Owed {money(paying.total)} — the payment clears the oldest days first.</div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Input inputMode="decimal" placeholder="Amount $" value={pf.amount} onChange={(e) => setPf({ ...pf, amount: e.target.value })} />
              <Input type="date" value={pf.date} onChange={(e) => setPf({ ...pf, date: e.target.value })} />
              <select value={pf.method} onChange={(e) => setPf({ ...pf, method: e.target.value })} className="h-9 rounded-lg border border-input bg-transparent px-2 text-sm text-white">
                {["Check", "Cash", "Venmo", "Zelle", "Other"].map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <Input placeholder="Check # / ref" value={pf.ref} onChange={(e) => setPf({ ...pf, ref: e.target.value })} />
              <Input className="col-span-2" placeholder="Note (optional)" value={pf.note} onChange={(e) => setPf({ ...pf, note: e.target.value })} />
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setPaying(null)}>Cancel</Button>
              <Button size="sm" onClick={recordPayment} disabled={busy === paying.name}>{busy === paying.name ? "Saving…" : "Record payment"}</Button>
            </div>
          </div>
        </div>
      ) : null}

      {pays.length ? (
        <div className="mt-8">
          <SectionTitle right={<span className="text-xs text-neutral-500">crew sees their own under Payments</span>}>Payment history</SectionTitle>
          <div className="space-y-1">
            {pays.map((p) => (
              <div key={p.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs">
                <span className="w-20 shrink-0 font-medium text-white truncate">{p.worker}</span>
                <span className="min-w-0 flex-1 truncate text-neutral-400">{fmtDate(p.paid_on)} · {[p.method, p.reference ? `#${p.reference}` : null, p.notes].filter(Boolean).join(" · ")}</span>
                <span className="tabular-nums text-emerald-300">{money(Number(p.amount || 0))}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {recent.length ? (
        <div className="mt-8">
          <SectionTitle right={<span className="text-xs text-neutral-500">last 14 days</span>}>Recently paid</SectionTitle>
          <div className="space-y-1">
            {recent.map((l) => (
              <div key={l.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs">
                <span className="w-20 shrink-0 font-medium text-white truncate">{who(l)}</span>
                <span className="min-w-0 flex-1 truncate text-neutral-400">{jobName(l.job_id)} · {fmtDate(l.entry_date)}</span>
                <span className="tabular-nums text-emerald-300">{money(Number(l.amount || 0))}</span>
                <button onClick={() => toggleLine(l)} title="Undo — back to owed" className="rounded p-1 text-neutral-500 hover:text-white"><RotateCcw size={13} /></button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
