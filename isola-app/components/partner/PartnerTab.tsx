"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { money, fmtDate } from "@/lib/format";
import { withTimeout } from "@/lib/load";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { showError, showToast } from "@/components/Toaster";
import { copyText } from "@/components/Dialogs";
import { PageHeader, SectionTitle, ListSkeleton, LoadError } from "@/components/ui/bits";
import { Check, Copy, Eye, Link2, Receipt, Trash2 } from "lucide-react";
import { partnerInfo } from "@/lib/partners";
import PartnerBrand from "@/components/partner/PartnerBrand";
import PartnerStatement from "@/components/partner/PartnerStatement";
import PartnerLedger from "@/components/partner/PartnerLedger";

/* v95 Partner tab (Nature's Frontier…), set up like the THM tab:
   co-brand, running tab job by job, their receipt link, and receipts waiting for Mike's OK.
   No Invoice #94 history here — that's THM's snow-season carry-forward. */
export default function PartnerTab({ code }: { code: string }) {
  const p = partnerInfo(code)!;
  const supabase = useMemo(() => createClient(), []);
  const [pending, setPending] = useState<any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [portal, setPortal] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [tick, setTick] = useState(0);

  async function load() {
    setErr(null);
    try {
      const [it, lk, pt] = await withTimeout(Promise.all([
        supabase.from("partner_job_items").select("id,job_id,kind,category,label,vendor,unit,qty,rate,amount,entry_date,submitted_by,receipt_mime,jobs(id,job_name,customer)")
          .eq("partner", code).eq("status", "submitted").order("created_at"),
        supabase.from("partner_submit_links").select("token").eq("partner", code).eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("partner_portal_links").select("token").eq("partner", code).eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]));
      if (it.error) throw new Error(it.error.message);
      setPending(it.data ?? []);
      setLink(lk.data?.token ?? null);
      setPortal(pt.data?.token ?? null);
      setTick((t) => t + 1);
    } catch (e: any) {
      setErr(e?.message === "timeout" ? "No response — check your signal." : e?.message ?? String(e));
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [code]);

  // their receipts land as "submitted" — nothing counts until Mike approves
  const [rates, setRates] = useState<Record<string, string>>({});
  const rateOf = (it: any) => Number(String(rates[it.id] ?? (Number(it.rate) > 0 ? it.rate : "")).replace(/[^0-9.]/g, "")) || 0;
  async function approve(it: any) {
    const id = it.id;
    // v97: hours/days sent from their dashboard may come without a rate; Mike fills it in here
    const timed = it.unit && it.unit !== "flat";
    const rate = timed ? rateOf(it) : Number(it.rate);
    if (timed && !(rate > 0)) return showError("Put in the rate first, then approve.");
    setBusy(id);
    const { error } = await supabase.from("partner_job_items").update({ status: "approved", ...(timed ? { rate } : {}), updated_at: new Date().toISOString() }).eq("id", id);
    setBusy("");
    if (error) return showError("Couldn't approve: " + error.message);
    showToast("Approved — it's on the tab");
    load();
  }
  async function reject(id: string) {
    if (!confirm("Remove this receipt? It won't go on the tab.")) return;
    setBusy(id);
    const { error } = await supabase.from("partner_job_items").delete().eq("id", id);
    setBusy("");
    if (error) return showError("Couldn't remove: " + error.message);
    load();
  }
  async function viewReceipt(id: string) {
    const w = window.open("", "_blank");
    const { data, error } = await supabase.from("partner_job_items").select("receipt_b64").eq("id", id).maybeSingle();
    if (error || !data?.receipt_b64) { w?.close(); return showError("No receipt on that one."); }
    if (w) w.document.write(`<title>Receipt</title><body style="margin:0;background:#111"><iframe src="${data.receipt_b64}" style="border:0;width:100vw;height:100vh"></iframe></body>`);
  }
  async function newLink() {
    if (link && !confirm(`Make a new link? The old one ${p.short} has will stop working.`)) return;
    const a = new Uint8Array(12); crypto.getRandomValues(a);
    const token = Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
    if (link) await supabase.from("partner_submit_links").update({ active: false }).eq("token", link);
    const { error } = await supabase.from("partner_submit_links").insert({ token, partner: code, label: p.short });
    if (error) return showError("Couldn't make the link: " + error.message);
    setLink(token);
    copyText(`${window.location.origin}/partner-submit/${token}`, "New link copied");
  }

  // v96: their portal link: the jobs on this tab, no prices
  async function newPortal() {
    if (portal && !confirm(`Make a new portal link? The old one ${p.short} has will stop working.`)) return;
    const a = new Uint8Array(12); crypto.getRandomValues(a);
    const token = Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
    if (portal) await supabase.from("partner_portal_links").update({ active: false }).eq("token", portal);
    const { error } = await supabase.from("partner_portal_links").insert({ token, partner: code, label: p.short });
    if (error) return showError("Couldn't make the link: " + error.message);
    setPortal(token);
    copyText(`${window.location.origin}/partner-portal/${token}`, "Portal link copied");
  }
  async function stopPortal() {
    if (!portal || !confirm(`Turn off ${p.short}'s portal link?`)) return;
    const { error } = await supabase.from("partner_portal_links").update({ active: false }).eq("token", portal);
    if (error) return showError("Couldn't turn it off: " + error.message);
    setPortal(null);
    showToast("Portal link turned off");
  }

  const header = (
    <PageHeader title={`${p.short} tab`} sub={`What you owe ${p.name}, job by job: their labor, equipment and their half of the net`} />
  );

  if (err) return <div>{header}<LoadError message={err} onRetry={load} /></div>;
  if (!pending) return <div>{header}<ListSkeleton /></div>;

  return (
    <div className="space-y-5">
      {header}
      <PartnerBrand p={p} />

      <PartnerLedger code={code} name={p.short} reload={tick} />

      <PartnerStatement code={code} reload={tick} hideTotal />

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Eye size={18} className="shrink-0 text-neutral-400" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white">Isola {p.short} Job Dashboard</div>
            <div className="text-xs text-neutral-400">The link you send {p.short}. It shows them the jobs on this tab under both logos: title, address, scope, status and dates, and lets them open a job and send their crew hours, machines, trucks and materials for you to approve. No prices, costs or split.</div>
          </div>
          {portal ? (<>
            <Button size="sm" onClick={() => copyText(`${window.location.origin}/partner-portal/${portal}`, "Portal link copied")}><Copy size={14} /> Copy link</Button>
            <Button size="sm" variant="outline" onClick={() => window.open(`/partner-portal/${portal}`, "_blank")}>Preview</Button>
            <Button size="sm" variant="ghost" onClick={stopPortal}>Turn off</Button>
          </>) : null}
          <Button size="sm" variant="ghost" onClick={newPortal}>{portal ? "New link" : "Make link"}</Button>
        </div>
      </Card>

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Link2 size={18} className="shrink-0 text-neutral-400" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white">{p.short}'s receipt link</div>
            <div className="text-xs text-neutral-400">Text it to them once. They pick the job, enter what they paid, snap the receipt — it shows up below for you to approve.</div>
          </div>
          {link ? (
            <Button size="sm" onClick={() => copyText(`${window.location.origin}/partner-submit/${link}`, "Link copied")}><Copy size={14} /> Copy link</Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={newLink}>{link ? "New link" : "Make link"}</Button>
        </div>
      </Card>

      {pending.length ? (
        <section>
          <SectionTitle>From {p.short}: approve to put them on the tab</SectionTitle>
          <Card className="overflow-hidden">
            {pending.map((it) => (
              <div key={it.id} className="flex flex-wrap items-center gap-3 border-b border-border bg-amber-500/[0.05] px-4 py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-white">{it.unit && it.unit !== "flat" ? ({ labor: "Crew hours", machine: "Machine", truck: "Truck" } as any)[it.kind] ?? "Entry" : "Materials"}{it.label ? ` · ${it.label}` : ""}</div>
                  <div className="text-xs text-neutral-400">
                    {[it.jobs?.job_name || it.jobs?.customer, it.vendor, it.entry_date ? fmtDate(it.entry_date) : null, it.submitted_by ? "from " + it.submitted_by : null].filter(Boolean).join(" · ")}
                  </div>
                </div>
                {it.unit && it.unit !== "flat" ? (
                  <div className="flex items-center gap-1.5 text-sm text-neutral-300">
                    <span className="tabular-nums">{Number(it.qty)} {it.unit} ×</span>
                    <input inputMode="decimal" placeholder={`$/${it.unit === "hours" ? "hr" : "day"}`}
                      value={rates[it.id] ?? (Number(it.rate) > 0 ? String(it.rate) : "")}
                      onChange={(e) => setRates((m) => ({ ...m, [it.id]: e.target.value }))}
                      className="h-9 w-20 rounded-md border border-input bg-black/40 px-2 text-sm text-white" />
                    <span className="font-bold tabular-nums text-emerald-300">= {money(Math.round(Number(it.qty) * rateOf(it) * 100) / 100)}</span>
                  </div>
                ) : (
                  <div className="text-sm font-bold tabular-nums text-emerald-300">{money(Number(it.amount))}</div>
                )}
                <div className="flex gap-1.5">
                  {it.receipt_mime ? <Button size="sm" variant="outline" onClick={() => viewReceipt(it.id)}><Receipt size={14} /> Receipt</Button> : null}
                  <Button size="sm" disabled={busy === it.id} onClick={() => approve(it)}><Check size={14} /> Approve</Button>
                  <Button size="icon" variant="ghost" className="h-9 w-9" disabled={busy === it.id} onClick={() => reject(it.id)} aria-label="Remove"><Trash2 size={15} /></Button>
                </div>
              </div>
            ))}
          </Card>
          <p className="mt-1.5 text-xs text-neutral-500">Approved materials are paid back to {p.short} at cost and count as a cost on that job, so they come out before the split.</p>
        </section>
      ) : null}

      <p className="text-xs text-neutral-500">
        How the split works: job price − all job costs ({p.short}'s labor and equipment, your labor, materials, overhead) = net.
        {" "}{p.short} gets their half of the net plus everything they're paid back. Add their lines on each job's money tab.
      </p>
    </div>
  );
}
