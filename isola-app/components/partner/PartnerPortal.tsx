"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fmtDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { readReceipt, type Rcpt } from "@/components/partner/PartnerSubmit";
import {
  ArrowLeft, CalendarDays, Camera, Check, ChevronRight, Clock, FileText, Hammer, MapPin, Package, Phone, Truck, Wrench, X,
} from "lucide-react";

/* v96/v97 "Isola Nature's Frontier Job Dashboard" (Mike 11/30): public page (no login) for a job
   partner, in the Isola dashboard look, under both logos.
   - Job list: title, address, status, dates, and how many of their entries wait on Mike.
   - Tap a job: its scope, plus a place to put in their own costs on it: crew hours, machine,
     truck, materials and other, with a receipt photo (Mike: "the hours of his guys, material
     purchased, labor, truck, machine").
   public_partner_portal returns only the job basics and what THEY sent: no job price, Isola costs,
   Mike's lines, the split or commissions. partner_portal_add is insert-only; each entry lands as
   "submitted" on Mike's partner tab and counts on nothing until he approves it there.
   v100 (Mike 12/10): a "Financial" tab with the money in $, only for jobs Mike opens to them
   (jobs.partner_show_money): job price, materials, net and each side's half, pending until complete. */

type Kind = "labor" | "machine" | "truck" | "material" | "other";
type Entry = {
  kind: Kind; date: string | null; what: string | null; vendor: string | null; unit: "hours" | "days" | "flat";
  qty: number; rate: number; amount: number; status: string; photo: boolean; by: string | null;
};
type Job = {
  id: string; job_name: string; location: string | null; scope: string | null; phase: string;
  start_date: string | null; completed_date: string | null; next_days: string[]; entries: Entry[];
  billing?: Billing | null;
};
type Billing = { state: "paid" | "billed" | "not_billed"; text: string; date: string | null; billed_date?: string | null };
type Fin = {
  id: string; job_name: string; location: string | null; price: number; materials: number; net: number; each: number;
  state: "pending" | "final" | "paid"; paid_date: string | null;
  lines?: { label: string; amount: number; note: string | null; category?: string; to?: "isola" | "partner" | "third" }[]; deductions?: number;
};
type Work = {
  id: string; job_name: string; location: string | null; lines: { label: string; detail: string; amount: number }[];
  total: number; state: "owed" | "paid"; paid_date: string | null;
};
type BalLine = { label: string; detail: string; amount: number; pending: boolean };
type Agreement = { intro?: string | null; terms: { title: string; text: string }[] };
type Data = {
  partner: string; short: string | null; logo: string | null; jobs: Job[]; financial?: Fin[];
  balance?: { lines: BalLine[]; net: number } | null; work?: Work[]; agreement?: Agreement | null;
};

const short = (d: string) => fmtDate(d).replace(/^\w+, /, "");
const money = (n: number) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const todayNY = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const n2 = (v: number) => (Number.isInteger(Number(v)) ? String(Number(v)) : String(Number(v)));

const KINDS: { key: Kind; label: string; icon: typeof Clock; what: string; placeholder: string; timed: boolean }[] = [
  { key: "labor", label: "Crew hours", icon: Clock, what: "Who worked", placeholder: "Names or crew", timed: true },
  { key: "machine", label: "Machine", icon: Wrench, what: "Which machine", placeholder: "Skid steer, mini ex…", timed: true },
  { key: "truck", label: "Truck", icon: Truck, what: "Which truck", placeholder: "Dump truck…", timed: true },
  { key: "material", label: "Materials", icon: Package, what: "What you bought", placeholder: "Stone, pipe, concrete bags…", timed: false },
  { key: "other", label: "Other", icon: Hammer, what: "What it was", placeholder: "Fuel, dump fees…", timed: false },
];
/* Test copy (Mike 11/30: "preview link first"): on a Vercel preview build (never on app.isola-ri.com)
   the page reads the real jobs but saves nothing. What you add shows on screen only. */
const isTestCopy = () => {
  if (process.env.NEXT_PUBLIC_VERCEL_ENV === "preview") return true;
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h.endsWith(".vercel.app") && h !== "isola-dashboard.vercel.app" && !h.startsWith("isola-dashboard-git-main");
};
const kindOf = (k: Kind) => KINDS.find((x) => x.key === k) ?? KINDS[4];

const phaseBadge: Record<string, "success" | "solid" | "warning" | "muted" | "default"> = {
  "In progress": "success", Scheduled: "solid", "Awaiting approval": "warning", Complete: "muted",
};
const inp =
  "w-full rounded-lg border border-input bg-black/40 px-3 py-2.5 text-[15px] text-white placeholder:text-neutral-500 focus:border-brand focus:outline-none";
const lbl = "mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-400";

const when = (j: Job) =>
  j.completed_date ? `Finished ${short(j.completed_date)}`
    : j.next_days?.length ? `On site ${j.next_days.map(short).join(", ")}`
    : j.start_date ? `Starts ${short(j.start_date)}`
    : "Dates to be set";

// v105 (Mike 12/21): billing status on each shared job. Text only, no amounts.
function BillingLine({ b }: { b?: Billing | null }) {
  if (!b) return null;
  const billed = b.state === "billed" || b.state === "paid";
  const label = b.state === "paid"
    ? `${b.billed_date ? `Billed ${short(b.billed_date)}, paid` : "Paid"}${b.date ? ` ${short(b.date)}` : ""}`
    : b.state === "billed" ? `Billed${b.date ? ` ${short(b.date)}` : ""}` : b.text;
  return (
    <div className={`mt-2 flex items-center gap-1.5 text-sm ${billed ? "text-emerald-300" : "text-brand"}`}>
      <FileText size={14} className="shrink-0" />
      <span className="font-semibold">{label}</span>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <div className={`text-2xl font-bold tabular-nums ${tone ?? "text-white"}`}>{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

const finBadge: Record<Fin["state"], { text: string; variant: "warning" | "solid" | "success" }> = {
  pending: { text: "Pending", variant: "warning" }, final: { text: "Final", variant: "solid" }, paid: { text: "Paid", variant: "success" },
};

// v104 (Mike 12/12): costs grouped under headers (Materials, Labor, Equipment, Commission & Fees), each with its lines and a subtotal.
type GLine = { group: string; label: string; note: string | null; amount: number };
function groupLines(lines: GLine[]) {
  const out: { group: string; items: GLine[]; subtotal: number }[] = [];
  for (const l of lines) {
    let g = out.find((x) => x.group === l.group);
    if (!g) { g = { group: l.group, items: [], subtotal: 0 }; out.push(g); }
    g.items.push(l); g.subtotal += Number(l.amount) || 0;
  }
  return out;
}
function GroupBlock({ g, minus }: { g: { group: string; items: GLine[]; subtotal: number }; minus?: boolean }) {
  const m = (n: number) => (minus ? "− " : "") + money(n);
  return (
    <div className="py-2">
      <div className="text-xs font-bold uppercase tracking-wide text-[#F2C230]">{g.group}</div>
      {g.items.map((l, i) => (
        <div key={i} className="flex items-baseline justify-between gap-3 py-1 pl-3">
          <span className="min-w-0"><span className="text-neutral-100">{l.label}</span>
            {l.note ? <span className="block text-xs text-neutral-400">{l.note}</span> : null}</span>
          <span className="shrink-0 tabular-nums text-neutral-300">{m(l.amount)}</span>
        </div>
      ))}
      <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-border/60 pt-1 pl-3">
        <span className="text-neutral-400">{g.group} subtotal</span>
        <span className="shrink-0 font-semibold tabular-nums text-white">{m(g.subtotal)}</span>
      </div>
    </div>
  );
}

// v103 (Mike 12/12): each split job card lists every cost line (from partner_job_items) before net profit and the halves.
function FinCard({ f, name, billing }: { f: Fin; name: string; billing?: Billing | null }) {
  const b = finBadge[f.state] ?? finBadge.pending;
  // v104 (Mike 12/12): after the split, show what each side gets back (reimbursables) and each side's final total.
  const pn = name || "Partner";
  const toG = (l: NonNullable<Fin["lines"]>[number]) => ({ group: "", label: l.label, note: l.category || null, amount: Number(l.amount) });
  const isoR = (f.lines ?? []).filter((l) => (l.to ?? "isola") === "isola").map(toG);
  const parR = (f.lines ?? []).filter((l) => l.to === "partner").map(toG);
  const thirdR = (f.lines ?? []).filter((l) => l.to === "third").map(toG);
  const sum = (a: { amount: number }[]) => Math.round(a.reduce((t, x) => t + x.amount, 0) * 100) / 100;
  const isolaHalf = Math.round((Number(f.net) - Number(f.each)) * 100) / 100;
  const row = (label: string, value: string, strong?: boolean) => (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <span className={strong ? "font-semibold text-white" : "text-neutral-400"}>{label}</span>
      <span className={`tabular-nums ${strong ? "text-lg font-bold text-white" : "text-neutral-100"}`}>{value}</span>
    </div>
  );
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-[17px] font-bold leading-snug text-white">{f.job_name}</h2>
        <Badge variant={b.variant} className="shrink-0">{b.text}</Badge>
      </div>
      {f.location ? <div className="mt-1 inline-flex items-center gap-1.5 text-sm text-neutral-400"><MapPin size={14} />{f.location}</div> : null}
      <BillingLine b={billing} />
      <div className="mt-3 divide-y divide-border text-sm">
        {row("Job price", money(f.price))}
        {f.lines?.length ? (
          <>
            {groupLines(f.lines.map((l) => ({ group: l.category || "Other", label: l.label, note: l.note, amount: l.amount }))).map((g) => (
              <GroupBlock key={g.group} g={g} minus />
            ))}
            {row("Total costs", "− " + money(f.deductions ?? f.materials))}
          </>
        ) : row("Materials", "− " + money(f.materials))}
        {row("Net profit", money(f.net))}
        {row("Isola half of profit", money(isolaHalf))}
        {row(`${pn} half of profit`, money(f.each))}
        {isoR.length ? <GroupBlock g={{ group: "Reimbursed to Isola", items: isoR, subtotal: sum(isoR) }} /> : null}
        {parR.length ? <GroupBlock g={{ group: `Reimbursed to ${pn}`, items: parR, subtotal: sum(parR) }} /> : null}
        {thirdR.length ? <GroupBlock g={{ group: "Paid out by Isola", items: thirdR, subtotal: sum(thirdR) }} /> : null}
        <div className="py-2">
          <div className="text-xs font-bold uppercase tracking-wide text-[#F2C230]">Final totals</div>
          {row("Isola: half + reimbursables", money(isolaHalf + sum(isoR)), true)}
          {row(`${pn}: half + reimbursables`, money(Number(f.each) + sum(parR)), true)}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {f.state === "paid" ? `Paid${f.paid_date ? ` ${short(f.paid_date)}` : ""}.`
          : f.state === "final" ? "Job complete. Final split."
          : "Pending. Not final until the job is complete."}
      </p>
    </section>
  );
}

// v101 (Mike 12/10): running balance with Isola. Their half on jobs opened to them, less what they owe Isola
// from other work (e.g. 123 Lyon Ave). Positive net = Isola owes the partner.
function BalanceCard({ b, name }: { b: { lines: BalLine[]; net: number }; name: string }) {
  const pending = b.lines.some((l) => l.pending);
  const net = Number(b.net || 0);
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[17px] font-bold leading-snug text-white">Running balance</h2>
        {pending ? <Badge variant="warning" className="shrink-0">Pending</Badge> : null}
      </div>
      <div className="mt-3 divide-y divide-border text-sm">
        {b.lines.map((l, i) => {
          // v104 (Mike 12/12): one row per job — job name and amount; pending jobs in amber with a "Pending" tag.
          const tone = l.pending ? "text-amber-400" : "text-neutral-100";
          return (
            <div key={i} className="flex items-baseline justify-between gap-3 py-2">
              <span className={`min-w-0 ${tone}`}>{l.label}
                {l.pending ? <span className="ml-2 text-[11px] font-semibold uppercase tracking-wide text-amber-400">Pending</span> : null}</span>
              <span className={`shrink-0 tabular-nums ${tone}`}>{l.amount < 0 ? "− " + money(-l.amount) : money(l.amount)}</span>
            </div>
          );
        })}
        <div className="flex items-baseline justify-between gap-3 py-2">
          <span className="font-semibold text-white">{net >= 0 ? `Isola owes ${name || "you"}` : `${name || "You"} owe${name ? "s" : ""} Isola`}</span>
          <span className="text-lg font-bold tabular-nums text-white">{money(Math.abs(net))}</span>
        </div>
      </div>
      {pending ? <p className="mt-2 text-xs text-muted-foreground">Pending until the open jobs are complete.</p> : null}
    </section>
  );
}

// v102 (Mike 12/11): work Isola owes the partner for on a non-split job (e.g. Homestead water testing).
// Information only: the money is already on the running balance, so it is not added again.
function WorkCard({ w, name, billing }: { w: Work; name: string; billing?: Billing | null }) {
  const paid = w.state === "paid";
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-[17px] font-bold leading-snug text-white">{w.job_name}</h2>
        <Badge variant={paid ? "success" : "warning"} className="shrink-0">{paid ? "Paid" : "Owed"}</Badge>
      </div>
      {w.location ? <div className="mt-1 inline-flex items-center gap-1.5 text-sm text-neutral-400"><MapPin size={14} />{w.location}</div> : null}
      <BillingLine b={billing} />
      <div className="mt-3 divide-y divide-border text-sm">
        {groupLines(w.lines.map((l) => ({ group: l.label, label: l.detail || l.label, note: null, amount: l.amount }))).map((g) => (
          <GroupBlock key={g.group} g={g} />
        ))}
        <div className="flex items-baseline justify-between gap-3 py-2">
          <span className="font-semibold text-white">{`Isola owes ${name || "you"}`}</span>
          <span className="text-lg font-bold tabular-nums text-white">{money(w.total)}</span>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {paid ? `Paid${w.paid_date ? ` ${short(w.paid_date)}` : ""}.` : "Included in the running balance above."}
      </p>
    </section>
  );
}

// Agreement tab: the terms Mike set for jobs with this partner (partners.agreement)
function AgreementCard({ a }: { a: Agreement }) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="text-[17px] font-bold leading-snug text-white">Agreement</h2>
      {a.intro ? <p className="mt-2 text-sm text-neutral-300">{a.intro}</p> : null}
      <ol className="mt-3 space-y-3 text-sm">
        {a.terms.map((t, i) => (
          <li key={i} className="border-t border-border pt-3">
            <div className="font-semibold text-white">{i + 1}. {t.title}</div>
            <p className="mt-1 text-neutral-300">{t.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function EntryForm({ token, job, kind, onDone, onCancel, onLocal }: {
  token: string; job: Job; kind: Kind; onDone: (msg: string) => void; onCancel: () => void;
  onLocal?: (e: Entry) => void;
}) {
  const sb = useMemo(() => createClient(), []);
  const k = kindOf(kind);
  const [f, setF] = useState({
    what: "", unit: kind === "labor" ? "hours" : "days", qty: "", rate: "", amount: "", vendor: "", date: todayNY(), notes: "", name: "",
  });
  const [rcpt, setRcpt] = useState<Rcpt>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [key]: e.target.value });
  const num = (v: string) => Number(String(v).replace(/[^0-9.]/g, ""));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const qty = num(f.qty), rate = num(f.rate), amount = num(f.amount);
    if (k.timed) {
      if (!(qty > 0)) return setErr(`Enter how many ${f.unit}.`);
    } else {
      if (!f.what.trim()) return setErr("Say what it was for.");
      if (!(amount > 0)) return setErr("Enter what you paid.");
    }
    const msg = k.timed ? `${n2(qty)} ${f.unit} of ${k.label.toLowerCase()} sent to Mike` : `${money(amount)} for ${f.what.trim()} sent to Mike`;
    if (onLocal) {
      const r = k.timed ? (rate || 0) : amount;
      onLocal({
        kind, date: f.date || todayNY(), what: f.what.trim() || null, vendor: k.timed ? null : f.vendor.trim() || null,
        unit: k.timed ? (f.unit as "hours" | "days") : "flat", qty: k.timed ? qty : 1, rate: r,
        amount: Math.round((k.timed ? qty : 1) * r * 100) / 100, status: "submitted", photo: !!rcpt, by: f.name.trim() || null,
      });
      return onDone(msg + " (test copy, not saved)");
    }
    setBusy(true);
    const { data, error } = await sb.rpc("partner_portal_add", {
      p_token: token, p_job_id: job.id, p_kind: kind, p_label: f.what,
      p_unit: k.timed ? f.unit : "flat", p_qty: k.timed ? qty : 1, p_rate: k.timed ? (rate || 0) : amount,
      p_date: f.date || null, p_vendor: k.timed ? null : f.vendor, p_notes: f.notes,
      p_receipt_b64: rcpt?.b64 ?? null, p_receipt_mime: rcpt?.mime ?? null, p_name: f.name,
    });
    setBusy(false);
    if (error) return setErr("That didn't go through. Check your signal and try again.");
    if (!(data as any)?.ok) return setErr((data as any)?.error || "That didn't go through.");
    fetch("/api/push/flush", { method: "POST", keepalive: true }).catch(() => {});
    onDone(msg);
  }

  const Icon = k.icon;
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-brand/40 bg-card p-4">
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-white"><Icon size={16} className="text-brand" /> Add {k.label.toLowerCase()}</div>
        <button type="button" onClick={onCancel} className="text-neutral-400 hover:text-white" aria-label="Close"><X size={18} /></button>
      </div>

      <div><label className={lbl}>{k.what}</label>
        <input className={inp} value={f.what} onChange={set("what")} placeholder={k.placeholder} /></div>

      {k.timed ? (
        <>
          {kind !== "labor" ? (
            <div className="grid grid-cols-2 gap-2">
              {(["hours", "days"] as const).map((u) => (
                <button key={u} type="button" onClick={() => setF({ ...f, unit: u })}
                  className={`rounded-lg border px-3 py-2 text-sm font-semibold ${f.unit === u ? "border-brand bg-brand text-neutral-950" : "border-input text-neutral-300"}`}>
                  By {u === "hours" ? "the hour" : "the day"}
                </button>
              ))}
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>{f.unit === "hours" ? "Hours" : "Days"}</label>
              <input className={inp} inputMode="decimal" value={f.qty} onChange={set("qty")} placeholder={f.unit === "hours" ? "8" : "1"} /></div>
            <div><label className={lbl}>Date</label>
              <input className={inp} type="date" value={f.date} onChange={set("date")} /></div>
          </div>
          <div><label className={lbl}>Your rate per {f.unit === "hours" ? "hour" : "day"} (optional)</label>
            <input className={inp} inputMode="decimal" value={f.rate} onChange={set("rate")} placeholder="Leave blank and Mike fills it in" /></div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Amount paid</label>
              <input className={inp} inputMode="decimal" value={f.amount} onChange={set("amount")} placeholder="$0.00" /></div>
            <div><label className={lbl}>Date</label>
              <input className={inp} type="date" value={f.date} onChange={set("date")} /></div>
          </div>
          <div><label className={lbl}>Store</label>
            <input className={inp} value={f.vendor} onChange={set("vendor")} placeholder="Home Depot, supply yard…" /></div>
        </>
      )}

      <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-white/20 bg-white/[0.03] px-3 py-3 hover:border-brand">
        <Camera size={20} className={rcpt ? "text-emerald-300" : "text-brand"} />
        <span className="flex-1 text-sm font-semibold text-white">{rcpt ? "Photo attached" : k.timed ? "Add a photo (timesheet, ticket)" : "Receipt photo"}</span>
        {rcpt ? <Check size={18} className="text-emerald-300" /> : null}
        <input type="file" accept="image/*,application/pdf" className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0]; e.currentTarget.value = "";
            if (!file) return;
            if (file.size > 15_000_000) return setErr("That file is too big. Try a photo.");
            setErr("");
            setRcpt(await readReceipt(file));
          }} />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <div><label className={lbl}>Notes</label>
          <input className={inp} value={f.notes} onChange={set("notes")} /></div>
        <div><label className={lbl}>Your name</label>
          <input className={inp} value={f.name} onChange={set("name")} /></div>
      </div>

      {err ? <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-300">{err}</div> : null}
      <Button type="submit" disabled={busy} className="w-full" size="lg">{busy ? "Sending…" : "Send to Mike"}</Button>
      <p className="text-center text-xs text-muted-foreground">Mike checks it before it counts.</p>
    </form>
  );
}

function EntryRow({ e }: { e: Entry }) {
  const k = kindOf(e.kind);
  const Icon = k.icon;
  const detail = e.unit === "flat"
    ? money(e.amount)
    : `${n2(e.qty)} ${e.unit}${Number(e.rate) > 0 ? ` × ${money(e.rate)} = ${money(e.amount)}` : ""}`;
  return (
    <li className="flex items-center gap-3 py-2.5 text-sm">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05]"><Icon size={15} className="text-neutral-300" /></div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-neutral-100">{k.label}{e.what ? ` · ${e.what}` : ""}</div>
        <div className="text-xs text-muted-foreground">{[e.date ? short(e.date) : null, e.vendor, detail].filter(Boolean).join(" · ")}</div>
      </div>
      <Badge variant={e.status === "approved" ? "success" : "warning"}>{e.status === "approved" ? "Approved" : "With Mike"}</Badge>
    </li>
  );
}

export default function PartnerPortal({ token }: { token: string }) {
  const sb = useMemo(() => createClient(), []);
  const [data, setData] = useState<Data | null>(null);
  const [dead, setDead] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [adding, setAdding] = useState<Kind | null>(null);
  const [toast, setToast] = useState("");
  const [test, setTest] = useState(false);
  const [local, setLocal] = useState<Record<string, Entry[]>>({});
  const [tab, setTab] = useState<"jobs" | "financial" | "agreement">("jobs");
  useEffect(() => { setTest(isTestCopy()); }, []);

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("public_partner_portal", { p_token: token });
    if (error || !(data as any)?.ok) return setDead(true);
    const d = data as any;
    // the live database may still send "receipts" (before v97); show them as material entries
    d.jobs = (d.jobs ?? []).map((j: any) => ({
      ...j,
      entries: j.entries ?? (j.receipts ?? []).map((r: any) => ({
        kind: "material", unit: "flat", qty: 1, rate: r.amount, by: null, ...r,
      })),
    }));
    setData(d);
  }, [sb, token]);
  useEffect(() => { load(); }, [load]);

  // phone back button closes the job instead of leaving the page
  useEffect(() => {
    const onPop = () => { setJobId(null); setAdding(null); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const openJob = (id: string) => { window.history.pushState({ job: id }, ""); setJobId(id); setAdding(null); setToast(""); window.scrollTo(0, 0); };
  const closeJob = () => { if (window.history.state?.job) window.history.back(); else { setJobId(null); setAdding(null); } };

  const jobs = (data?.jobs ?? []).map((j) => (local[j.id] ? { ...j, entries: [...local[j.id], ...(j.entries ?? [])] } : j));
  const name = data?.short || data?.partner || "";
  const pendingOf = (j: Job) => (j.entries ?? []).filter((e) => e.status === "submitted").length;
  const pending = jobs.reduce((n, j) => n + pendingOf(j), 0);
  const job = jobs.find((j) => j.id === jobId) ?? null;
  const fin = data?.financial ?? [];
  const bal = data?.balance && (data.balance.lines ?? []).length ? data.balance : null;
  const work = data?.work ?? [];
  const agr = data?.agreement && (data.agreement.terms ?? []).length ? data.agreement : null;
  const tabs = (["jobs", "financial", "agreement"] as const).filter((t) =>
    t === "jobs" || (t === "financial" ? fin.length > 0 || work.length > 0 || !!bal : !!agr));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b-2 border-brand bg-black">
        <div className="mx-auto max-w-2xl px-4 pb-4 pt-5">
          <div className="rounded-xl bg-white px-4 py-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={data?.logo || "/nf-isola-partnership.png"} alt={`Isola Excavation & Design × ${data?.partner ?? "partner"}`}
              className="mx-auto h-auto w-full max-w-[340px]" />
          </div>
          <div className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-brand">Isola{name ? ` × ${name}` : ""}</div>
          {/* name Mike gave it (11/30): "Isola Nature's Frontier job dashboard" */}
          <h1 className="text-2xl font-bold leading-tight text-white">Isola {name || "Partner"} Job Dashboard</h1>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 py-5">
        {test ? (
          <div className="rounded-xl border border-brand/50 bg-brand/10 px-4 py-3 text-sm font-semibold text-brand">
            Test copy for Mike. Nothing you add here is saved or sent.
          </div>
        ) : null}
        {dead ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm font-semibold text-neutral-200">This link isn't working. Call Mike at 508-933-2661.</div>
        ) : !data ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">Loading…</div>
        ) : job ? (
          <>
            <button onClick={closeJob} className="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-300 hover:text-white">
              <ArrowLeft size={16} /> All jobs
            </button>

            <section className="space-y-3 rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 text-xl font-bold leading-snug text-white">{job.job_name}</h2>
                <Badge variant={phaseBadge[job.phase] ?? "default"} className="shrink-0">{job.phase}</Badge>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-400">
                {job.location ? <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{job.location}</span> : null}
                <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />{when(job)}</span>
              </div>
              <BillingLine b={job.billing} />
              {job.scope ? (
                <div>
                  <div className={lbl}>Scope</div>
                  <p className="whitespace-pre-line rounded-lg bg-black/30 px-3 py-2.5 text-sm text-neutral-200">{job.scope}</p>
                </div>
              ) : null}
            </section>

            {toast ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-300">
                <Check size={16} /> {toast}
              </div>
            ) : null}

            {adding ? (
              <EntryForm token={token} job={job} kind={adding} onCancel={() => setAdding(null)}
                onLocal={test ? (e) => setLocal((m) => ({ ...m, [job.id]: [e, ...(m[job.id] ?? [])] })) : undefined}
                onDone={(msg) => { setAdding(null); setToast(msg); if (!test) load(); }} />
            ) : (
              <section>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-400">Add to this job</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {KINDS.map((k) => {
                    const Icon = k.icon;
                    return (
                      <button key={k.key} onClick={() => { setAdding(k.key); setToast(""); }}
                        className="flex flex-col items-center gap-1.5 rounded-xl border border-border bg-card px-2 py-3 text-sm font-semibold text-white hover:border-brand">
                        <Icon size={20} className="text-brand" /> {k.label}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="rounded-xl border border-border bg-card p-4">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">What you've sent on this job</div>
              {(job.entries ?? []).length === 0 ? (
                <div className="py-2 text-sm text-muted-foreground">Nothing yet. Add your crew hours, machines, trucks and materials above.</div>
              ) : (
                <ul className="divide-y divide-border">{job.entries.map((e, i) => <EntryRow key={i} e={e} />)}</ul>
              )}
            </section>
          </>
        ) : (
          <>
            {tabs.length > 1 ? (
              <div className={`grid ${tabs.length === 3 ? "grid-cols-3" : "grid-cols-2"} gap-1 rounded-xl border border-border bg-card p-1`}>
                {tabs.map((t) => (
                  <button key={t} onClick={() => setTab(t)}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === t ? "bg-brand text-neutral-950" : "text-neutral-300 hover:text-white"}`}>
                    {t === "jobs" ? "Jobs" : t === "financial" ? "Financial" : "Agreement"}
                  </button>
                ))}
              </div>
            ) : null}
            {tab === "agreement" && agr ? (
              <AgreementCard a={agr} />
            ) : tab === "financial" && (fin.length || work.length || bal) ? (
              <div className="space-y-3">
                {bal ? <BalanceCard b={bal} name={name} /> : null}
                {fin.map((f) => <FinCard key={f.id} f={f} name={name} billing={jobs.find((j) => j.id === f.id)?.billing} />)}
                {work.map((w) => <WorkCard key={w.id} w={w} name={name} billing={jobs.find((j) => j.id === w.id)?.billing} />)}
              </div>
            ) : (<>
            <div className="grid grid-cols-3 gap-3">
              <Stat label="Jobs" value={jobs.filter((j) => j.phase !== "Complete").length} />
              <Stat label="In progress" value={jobs.filter((j) => j.phase === "In progress").length} tone="text-emerald-300" />
              <Stat label="Waiting on Mike" value={pending} tone={pending ? "text-brand" : "text-white"} />
            </div>

            {jobs.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-6 text-sm text-neutral-300">No open jobs right now.</div>
            ) : jobs.map((j) => {
              const waiting = pendingOf(j);
              const sent = (j.entries ?? []).length;
              return (
                <button key={j.id} onClick={() => openJob(j.id)}
                  className="block w-full rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-brand">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="min-w-0 text-[17px] font-bold leading-snug text-white">{j.job_name}</h2>
                    <Badge variant={phaseBadge[j.phase] ?? "default"} className="shrink-0">{j.phase}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-400">
                    {j.location ? <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{j.location}</span> : null}
                    <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />{when(j)}</span>
                  </div>
                  <BillingLine b={j.billing} />
                  <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-sm">
                    <span className={waiting ? "font-semibold text-brand" : "text-neutral-400"}>
                      {sent ? `${sent} sent${waiting ? `, ${waiting} waiting on Mike` : ""}` : "Add hours, machines, trucks and materials"}
                    </span>
                    <ChevronRight size={18} className="text-neutral-500" />
                  </div>
                </button>
              );
            })}
            </>)}
          </>
        )}
        <a href="tel:5089332661" className="flex items-center justify-center gap-2 py-2 text-sm text-neutral-400 hover:text-white">
          <Phone size={14} /> Questions? Call Mike at 508-933-2661
        </a>
      </main>
    </div>
  );
}
