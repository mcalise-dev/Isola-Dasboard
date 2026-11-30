"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fmtDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { readReceipt, type Rcpt } from "@/components/partner/PartnerSubmit";
import { CalendarDays, Camera, Check, MapPin, Phone, Plus, Receipt, X } from "lucide-react";

/* v96 "Isola Nature's Frontier Job Dashboard" (Mike 11/30): public page (no login) for a job
   partner, in the Isola dashboard look. Lists the jobs Isola and the partner are doing together
   under both logos, and lets them add receipts to a job.
   public_partner_portal returns only title, address, scope (money stripped), status, work dates
   and the receipts THEY sent: no job price, costs, split, commissions, notes or other customers.
   partner_portal_submit is insert-only; a receipt lands as "submitted" and counts on nothing
   until Mike approves it on the partner tab. */

type Rec = { date: string | null; what: string; vendor: string | null; amount: number; status: string; photo: boolean };
type Job = {
  id: string; job_name: string; location: string | null; scope: string | null; phase: string;
  start_date: string | null; completed_date: string | null; next_days: string[]; receipts: Rec[];
};
type Data = { partner: string; short: string | null; logo: string | null; jobs: Job[] };

const short = (d: string) => fmtDate(d).replace(/^\w+, /, "");
const money = (n: number) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const todayNY = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

const phaseBadge: Record<string, "success" | "solid" | "warning" | "muted" | "default"> = {
  "In progress": "success", Scheduled: "solid", "Awaiting approval": "warning", Complete: "muted",
};
const inp =
  "w-full rounded-lg border border-input bg-black/40 px-3 py-2.5 text-[15px] text-white placeholder:text-neutral-500 focus:border-brand focus:outline-none";
const lbl = "mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-400";

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <div className={`text-2xl font-bold tabular-nums ${tone ?? "text-white"}`}>{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function ReceiptForm({ token, job, onDone, onCancel }: { token: string; job: Job; onDone: (msg: string) => void; onCancel: () => void }) {
  const sb = useMemo(() => createClient(), []);
  const [f, setF] = useState({ what: "", amount: "", vendor: "", date: todayNY(), name: "" });
  const [rcpt, setRcpt] = useState<Rcpt>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const amount = Number(String(f.amount).replace(/[^0-9.]/g, ""));
    if (!f.what.trim()) return setErr("Say what you bought.");
    if (!(amount > 0)) return setErr("Enter what you paid.");
    setBusy(true);
    const { data, error } = await sb.rpc("partner_portal_submit", {
      p_token: token, p_job_id: job.id, p_amount: amount, p_date: f.date || null, p_vendor: f.vendor,
      p_what: f.what, p_receipt_b64: rcpt?.b64 ?? null, p_receipt_mime: rcpt?.mime ?? null, p_name: f.name,
    });
    setBusy(false);
    if (error) return setErr("That didn't go through. Check your signal and try again.");
    if (!(data as any)?.ok) return setErr((data as any)?.error || "That didn't go through.");
    fetch("/api/push/flush", { method: "POST", keepalive: true }).catch(() => {});
    onDone(`${money(amount)} for ${f.what.trim()} sent to Mike`);
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-brand/40 bg-black/30 p-4">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold text-white">Add a receipt</div>
        <button type="button" onClick={onCancel} className="text-neutral-400 hover:text-white" aria-label="Close"><X size={18} /></button>
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-white/20 bg-white/[0.03] px-3 py-3 hover:border-brand">
        <Camera size={20} className={rcpt ? "text-emerald-300" : "text-brand"} />
        <span className="flex-1 text-sm font-semibold text-white">{rcpt ? "Receipt attached" : "Take or choose a photo"}</span>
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
      <div><label className={lbl}>What did you buy</label>
        <input className={inp} value={f.what} onChange={set("what")} placeholder="Stone, pipe, concrete bags…" /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className={lbl}>Amount paid</label>
          <input className={inp} inputMode="decimal" value={f.amount} onChange={set("amount")} placeholder="$0.00" /></div>
        <div><label className={lbl}>Date</label>
          <input className={inp} type="date" value={f.date} onChange={set("date")} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className={lbl}>Store</label>
          <input className={inp} value={f.vendor} onChange={set("vendor")} placeholder="Home Depot…" /></div>
        <div><label className={lbl}>Your name</label>
          <input className={inp} value={f.name} onChange={set("name")} /></div>
      </div>
      {err ? <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-300">{err}</div> : null}
      <Button type="submit" disabled={busy} className="w-full" size="lg">{busy ? "Sending…" : "Send to Mike"}</Button>
      <p className="text-center text-xs text-muted-foreground">Mike checks it, then it's paid back to you at cost.</p>
    </form>
  );
}

export default function PartnerPortal({ token }: { token: string }) {
  const sb = useMemo(() => createClient(), []);
  const [data, setData] = useState<Data | null>(null);
  const [dead, setDead] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("public_partner_portal", { p_token: token });
    if (error || !(data as any)?.ok) return setDead(true);
    setData(data as any);
  }, [sb, token]);
  useEffect(() => { load(); }, [load]);

  const jobs = data?.jobs ?? [];
  const name = data?.short || data?.partner || "";
  const pending = jobs.reduce((n, j) => n + (j.receipts ?? []).filter((r) => r.status === "submitted").length, 0);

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
        {dead ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm font-semibold text-neutral-200">This link isn't working. Call Mike at 508-933-2661.</div>
        ) : !data ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">Loading…</div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              <Stat label="Jobs" value={jobs.filter((j) => j.phase !== "Complete").length} />
              <Stat label="In progress" value={jobs.filter((j) => j.phase === "In progress").length} tone="text-emerald-300" />
              <Stat label="Receipts with Mike" value={pending} tone={pending ? "text-brand" : "text-white"} />
            </div>

            {toast ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-300">
                <Check size={16} /> {toast}
              </div>
            ) : null}

            {jobs.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-6 text-sm text-neutral-300">No open jobs right now.</div>
            ) : jobs.map((j) => (
              <section key={j.id} className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="min-w-0 text-[17px] font-bold leading-snug text-white">{j.job_name}</h2>
                    <Badge variant={phaseBadge[j.phase] ?? "default"} className="shrink-0">{j.phase}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-400">
                    {j.location ? <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{j.location}</span> : null}
                    <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />
                      {j.completed_date ? `Finished ${short(j.completed_date)}`
                        : j.next_days?.length ? `On site ${j.next_days.map(short).join(", ")}`
                        : j.start_date ? `Starts ${short(j.start_date)}`
                        : "Dates to be set"}
                    </span>
                  </div>
                  {j.scope ? <p className="whitespace-pre-line rounded-lg bg-black/30 px-3 py-2.5 text-sm text-neutral-200">{j.scope}</p> : null}
                </div>

                <div className="border-t border-border bg-black/20 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-neutral-400">
                      <Receipt size={14} /> Your receipts
                    </div>
                    {open !== j.id ? (
                      <Button size="sm" onClick={() => { setOpen(j.id); setToast(""); }}><Plus size={14} /> Add receipt</Button>
                    ) : null}
                  </div>
                  {open === j.id ? (
                    <ReceiptForm token={token} job={j} onCancel={() => setOpen(null)}
                      onDone={(msg) => { setOpen(null); setToast(msg); load(); }} />
                  ) : (j.receipts ?? []).length === 0 ? (
                    <div className="text-sm text-muted-foreground">None yet. Bought something for this job? Add the receipt here.</div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {j.receipts.map((r, i) => (
                        <li key={i} className="flex items-center gap-3 py-2 text-sm">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-neutral-100">{r.what}</div>
                            <div className="text-xs text-muted-foreground">{[r.date ? short(r.date) : null, r.vendor].filter(Boolean).join(" · ")}</div>
                          </div>
                          <span className="tabular-nums text-neutral-100">{money(r.amount)}</span>
                          <Badge variant={r.status === "approved" ? "success" : "warning"}>{r.status === "approved" ? "Approved" : "With Mike"}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            ))}
          </>
        )}
        <a href="tel:5089332661" className="flex items-center justify-center gap-2 py-2 text-sm text-neutral-400 hover:text-white">
          <Phone size={14} /> Questions? Call Mike at 508-933-2661
        </a>
      </main>
    </div>
  );
}
