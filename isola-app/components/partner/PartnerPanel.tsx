"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { money, todayISO } from "@/lib/format";
import { withTimeout, firstError } from "@/lib/load";
import { showError, showToast, undoable } from "@/components/Toaster";
import { editJob } from "@/components/job/JobForm";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Empty, ListSkeleton, LoadError, SectionTitle } from "@/components/ui/bits";
import { Check, Clock, Hammer, Package, Pencil, Plus, Trash2, Truck, Wrench } from "lucide-react";
import { partnerInfo } from "@/lib/partners";

/* v95 A partner (Nature's Frontier…) on a job — same idea as the THM panel.
   One line per labor / equipment / truck / materials / other they provide: hours or days × rate.
   Every line is also a job cost (vendor = the partner), so it comes out before the split,
   and it's paid back to them on top of their share. Lines roll onto the partner's tab. */

type Item = {
  id: string; job_id: string; kind: "truck" | "machine" | "labor" | "other"; label: string | null;
  category?: string | null; status?: string | null; vendor?: string | null; submitted_by?: string | null;
  unit: "hours" | "days" | "flat"; qty: number; rate: number; amount: number;
  entry_date: string | null; notes: string | null; sort: number; created_at: string;
};

const KINDS = [
  { key: "labor", label: "Labor", icon: Clock, placeholder: "Who (their crew…)" },
  { key: "machine", label: "Equipment", icon: Wrench, placeholder: "Which machine" },
  { key: "truck", label: "Truck", icon: Truck, placeholder: "Which truck" },
  { key: "other", label: "Other", icon: Hammer, placeholder: "Fuel, dump fees…" },
] as const;
const MATERIAL = { key: "material", label: "Materials", icon: Package, placeholder: "What was bought" } as const;

const errMsg = (e: any) => (e?.message === "timeout" ? "No response — check your signal." : e?.message ?? String(e));
const num = (v: any) => { const n = Number(String(v ?? "").replace(/[^0-9.]/g, "")); return Number.isFinite(n) ? n : 0; };

export default function PartnerPanel({ job, onChange }: { job: any; onChange?: () => void }) {
  const p = partnerInfo(job.partner)!;
  const sb = useMemo(() => createClient(), []);
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const deal: "split" | "reimburse" = job.thm_deal === "split" ? "split" : "reimburse";

  async function load() {
    setErr(null);
    try {
      const r = await withTimeout(sb.from("partner_job_items").select("*").eq("job_id", job.id).eq("partner", p.code).order("sort").order("created_at"));
      const e = firstError(r);
      if (e) throw new Error(e);
      setItems((r.data as Item[]) ?? []);
    } catch (e: any) { setErr(errMsg(e)); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [job.id]);

  async function add(kind: Item["kind"], material = false) {
    setBusy(material ? "material" : kind);
    // start from the last rate used for this kind of line with this partner
    const { data: last } = material ? { data: null } : await sb.from("partner_job_items").select("label,unit,rate")
      .eq("partner", p.code).eq("kind", kind).is("category", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const row: Record<string, unknown> = material
      ? { partner: p.code, job_id: job.id, kind: "other", category: "material", label: null, unit: "flat", qty: 1, rate: 0, entry_date: todayISO(), sort: (items?.length ?? 0) + 1 }
      : { partner: p.code, job_id: job.id, kind, label: last?.label ?? null,
          unit: kind === "other" ? "flat" : (last?.unit ?? (kind === "labor" ? "hours" : "days")),
          qty: 1, rate: Number(last?.rate ?? 0), entry_date: todayISO(), sort: (items?.length ?? 0) + 1 };
    const { data, error } = await sb.from("partner_job_items").insert(row).select("*").single();
    setBusy("");
    if (error) return showError("Couldn't add the line: " + error.message);
    setItems((s) => [...(s ?? []), data as Item]);
    onChange?.();
  }

  async function approve(it: Item) {
    // v97: hours/days sent from their dashboard may come without a rate (Mike fills it in)
    if (it.unit !== "flat" && !(Number(it.rate) > 0)) return showError("Put in the rate first, then approve.");
    const { error } = await sb.from("partner_job_items").update({ status: "approved", updated_at: new Date().toISOString() }).eq("id", it.id);
    if (error) return showError("Couldn't approve: " + error.message);
    setItems((s) => (s ?? []).map((x) => (x.id === it.id ? { ...x, status: "approved" } : x)));
    showToast("Approved — it's on the tab");
    onChange?.();
  }

  async function save(it: Item, patch: Partial<Item>) {
    const next = { ...it, ...patch };
    if (next.unit === "flat") next.qty = 1;
    setItems((s) => (s ?? []).map((x) => (x.id === it.id ? { ...next, amount: Math.round(num(next.qty) * num(next.rate) * 100) / 100 } : x)));
    const { error } = await sb.from("partner_job_items").update({
      label: next.label, unit: next.unit, qty: num(next.qty), rate: num(next.rate),
      entry_date: next.entry_date || null, notes: next.notes, updated_at: new Date().toISOString(),
    }).eq("id", it.id);
    if (error) { showError("Save failed: " + error.message); load(); return; }
    onChange?.();
  }

  function remove(it: Item) {
    const before = items ?? [];
    undoable({
      text: `Removed the ${p.short} line`,
      hide: () => setItems(before.filter((x) => x.id !== it.id)),
      restore: () => setItems(before),
      commit: async () => { await sb.from("partner_job_items").delete().eq("id", it.id); onChange?.(); },
    });
  }

  if (err) return <LoadError message={err} onRetry={load} />;
  if (!items) return <ListSkeleton />;

  const counted = items.filter((x) => x.status !== "submitted");
  const total = counted.reduce((a, x) => a + Number(x.amount || 0), 0);
  const isMat = (x: Item) => x.category === "material";
  const byKind = (k: string) => counted.filter((x) => (k === "material" ? isMat(x) : x.kind === k && !isMat(x))).reduce((a, x) => a + Number(x.amount || 0), 0);
  const waiting = items.filter((x) => x.status === "submitted").length;

  return (
    <div className="space-y-5">
      <Card className="p-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="muted">Isola holds the contract</Badge>
              <Badge variant="muted">{deal === "split" ? "50/50 split of net" : "Pay labor + equipment only"}</Badge>
            </div>
            <div className="mt-3 text-xs uppercase tracking-wide text-neutral-500">You owe {p.short} for their lines</div>
            <div className="text-3xl font-semibold tabular-nums text-white">{money(total)}</div>
            <p className="mt-1 text-xs text-neutral-500">
              {deal === "split"
                ? `Their half of the net is figured at closeout, after every job cost (their lines, your labor, materials, overhead). These lines are paid back on top.`
                : `No profit split. Their labor and equipment count as a job cost and go on the ${p.short} tab.`}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => editJob(job)}><Pencil size={14} /> Change deal</Button>
            <Button variant="ghost" size="sm" asChild><Link href={p.route}>{p.short} tab</Link></Button>
          </div>
        </div>
        {items.length ? (
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 text-sm sm:grid-cols-5">
            {[...KINDS, MATERIAL].map((k) => (
              <div key={k.key}><div className="text-xs text-neutral-500">{k.label}</div><div className="font-semibold tabular-nums text-white">{money(byKind(k.key))}</div></div>
            ))}
          </div>
        ) : null}
      </Card>

      <section>
        <SectionTitle>Add a line</SectionTitle>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {KINDS.map((k) => (
            <Button key={k.key} variant="outline" className="h-11" disabled={!!busy} onClick={() => add(k.key)}>
              <Plus size={14} /> <k.icon size={15} /> {k.label}
            </Button>
          ))}
          <Button variant="outline" className="h-11" disabled={!!busy} onClick={() => add("other", true)}>
            <Plus size={14} /> <Package size={15} /> Materials
          </Button>
        </div>
        {waiting ? <p className="mt-1.5 text-xs text-amber-300">{waiting} receipt{waiting === 1 ? "" : "s"} from {p.short} waiting for your OK — not counted yet.</p> : null}
        <p className="mt-1.5 text-xs text-neutral-500">Add one Equipment line per machine. Rates start from the last one you used with {p.short}.</p>
      </section>

      <section>
        <SectionTitle>Lines ({items.length})</SectionTitle>
        {items.length === 0 ? (
          <Empty icon={<Truck size={24} />} title="Nothing on this job yet" body="Add their labor and each machine. Pick hours or days, plug in how many and the rate." />
        ) : (
          <div className="space-y-2">
            {items.map((it) => <Line key={it.id} it={it} who={p.short} onSave={(x) => save(it, x)} onRemove={() => remove(it)} onApprove={() => approve(it)} />)}
          </div>
        )}
      </section>

      <PaidCard job={job} short={p.short} onChange={onChange} />
    </div>
  );
}

function Line({ it, who, onSave, onRemove, onApprove }: { it: Item; who: string; onSave: (p: Partial<Item>) => void; onRemove: () => void; onApprove: () => void }) {
  const meta = it.category === "material" ? MATERIAL : (KINDS.find((k) => k.key === it.kind) ?? KINDS[3]);
  const pending = it.status === "submitted";
  const Icon = meta.icon;
  const [label, setLabel] = useState(it.label ?? "");
  const [qty, setQty] = useState(String(it.qty ?? ""));
  const [rate, setRate] = useState(String(it.rate ?? ""));
  const [notes, setNotes] = useState(it.notes ?? "");
  const amount = Math.round(num(it.unit === "flat" ? 1 : qty) * num(rate) * 100) / 100;
  const per = it.unit === "days" ? "/day" : it.unit === "hours" ? "/hr" : "";

  return (
    <Card className="p-3">
      <div className="flex items-center gap-2">
        <Icon size={16} className="shrink-0 text-neutral-400" />
        <span className="text-sm font-semibold text-white">{meta.label}</span>
        {pending ? <Badge variant="warning">From {it.submitted_by || who} — not counted yet</Badge> : null}
        {pending ? <Button size="sm" className="h-8" onClick={onApprove}><Check size={14} /> Approve</Button> : null}
        {it.vendor ? <span className="truncate text-xs text-neutral-500">{it.vendor}</span> : null}
        <span className="ml-auto text-base font-semibold tabular-nums text-white">{money(amount)}</span>
        <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Remove line" onClick={onRemove}><Trash2 size={15} /></Button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[1.4fr_0.9fr_0.7fr_0.8fr_1fr]">
        <Input className="col-span-2 h-10 sm:col-span-1" placeholder={meta.placeholder} value={label}
          onChange={(e) => setLabel(e.target.value)} onBlur={() => { if (label !== (it.label ?? "")) onSave({ label: label.trim() || null }); }} />
        <NativeSelect className="h-10" value={it.unit} onChange={(e) => onSave({ unit: e.target.value as Item["unit"] })} aria-label="Hours or days">
          <option value="hours">Hours</option>
          <option value="days">Days</option>
          <option value="flat">Flat $</option>
        </NativeSelect>
        {it.unit === "flat" ? <div className="hidden sm:block" /> : (
          <Input className="h-10" inputMode="decimal" placeholder={it.unit === "days" ? "Days" : "Hours"} value={qty}
            onChange={(e) => setQty(e.target.value)} onBlur={() => { if (num(qty) !== Number(it.qty)) onSave({ qty: num(qty) }); }} />
        )}
        <Input className="h-10" inputMode="decimal" placeholder={it.unit === "flat" ? "Amount" : `Rate ${per}`} value={rate}
          onChange={(e) => setRate(e.target.value)} onBlur={() => { if (num(rate) !== Number(it.rate)) onSave({ rate: num(rate) }); }} />
        <Input className="h-10" type="date" value={it.entry_date ?? ""} onChange={(e) => onSave({ entry_date: e.target.value || null })} aria-label="Date" />
      </div>
      <Input className="mt-2 h-9 text-[13px]" placeholder="Note (optional)" value={notes}
        onChange={(e) => setNotes(e.target.value)} onBlur={() => { if (notes !== (it.notes ?? "")) onSave({ notes: notes.trim() || null }); }} />
      {it.unit !== "flat" ? <p className="mt-1 text-xs text-neutral-500">{num(qty) || 0} {it.unit} × {money(num(rate))}{per} = {money(amount)}</p> : null}
    </Card>
  );
}

/* When Mike pays the partner off for this job, the date settles it on their tab. */
function PaidCard({ job, short, onChange }: { job: any; short: string; onChange?: () => void }) {
  const sb = useMemo(() => createClient(), []);
  const [v, setV] = useState<string>(job.partner_paid_date ?? "");
  async function save(next: string) {
    setV(next);
    const { error } = await sb.from("jobs").update({ partner_paid_date: next || null, updated_at: new Date().toISOString() }).eq("id", job.id);
    if (error) return showError("Couldn't save: " + error.message);
    showToast(next ? `Marked ${short} paid for this job` : "Cleared");
    onChange?.();
  }
  return (
    <Card className="p-4">
      <div className="text-sm font-semibold text-white">Paid {short} for this job</div>
      <p className="mt-0.5 text-xs text-neutral-400">Put the date once you've paid them their lines and their share. The job moves to Settled on the {short} tab.</p>
      <div className="mt-2 flex items-center gap-2">
        <Input className="h-10 max-w-[180px]" type="date" value={v} onChange={(e) => save(e.target.value)} aria-label="Date paid" />
        {v ? <Button size="sm" variant="ghost" onClick={() => save("")}>Clear</Button> : <span className="text-xs text-neutral-500">Not paid yet</span>}
      </div>
    </Card>
  );
}
