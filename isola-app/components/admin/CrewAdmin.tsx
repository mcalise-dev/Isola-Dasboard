"use client";
// Admin, crew half: everyone's login, password, phone and pay rate in one list. Hours and the clock stay on Crew & time.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Clock, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { withTimeout } from "@/lib/load";
import CrewLogins from "@/components/CrewLogins";
import { showError, showToast } from "@/components/Toaster";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, NativeSelect, Field } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ListSkeleton, LoadError, SectionTitle } from "@/components/ui/bits";

export const rateText = (w: any) => (w.rate ? `$${w.rate}/${w.rate_type === "daily" ? "day" : "hr"}` : "no rate");

export default function CrewAdmin() {
  const sb = useMemo(() => createClient(), []);
  const [workers, setWorkers] = useState<any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<any>(null);

  async function load() {
    setErr(null);
    try {
      const { data, error } = await withTimeout(sb.from("workers").select("id,name,phone,rate,rate_type,active,is_owner,is_thm").order("name"));
      if (error) throw new Error(error.message);
      setWorkers(data ?? []);
    } catch (e: any) { setErr(e?.message === "timeout" ? "No response. Check your signal." : e?.message ?? String(e)); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  if (err && !workers) return <LoadError message={err} onRetry={load} />;
  if (!workers) return <ListSkeleton />;
  const rest = workers.filter((w) => w.is_owner || !w.active);

  return (
    <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <CrewLogins workers={workers} onDetails={setEditing} onAdd={() => setEditing({})} />
      <div className="space-y-6">
        {rest.length ? (
          <section>
            <SectionTitle>You and past crew</SectionTitle>
            <Card className="divide-y divide-border overflow-hidden">
              {rest.map((w) => (
                <button key={w.id} onClick={() => setEditing(w)} className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-2 text-left hover:bg-white/[0.03]">
                  <span className={w.active ? "text-sm font-semibold text-white" : "text-sm font-semibold text-neutral-500"}>{w.name}{w.active ? "" : " (not active)"}</span>
                  <span className="text-[13px] tabular-nums text-neutral-400">{rateText(w)}</span>
                </button>
              ))}
            </Card>
          </section>
        ) : null}
        <section>
          <SectionTitle>What crew see</SectionTitle>
          <p className="text-sm text-neutral-400">Their jobs, the day&apos;s steps, tools and materials, their own hours and their own pay. Never prices, costs or profit. The THM login also shows the THM tab.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" asChild><a href="/field">See what crew see</a></Button>
            <Button variant="outline" asChild><Link href="/crew"><Clock size={15} /> Hours and time clock</Link></Button>
          </div>
        </section>
      </div>
      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        {editing ? <WorkerEditor key={editing.id ?? "new"} supabase={sb} worker={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} /> : null}
      </Dialog>
    </div>
  );
}

// Nobody uses PINs any more, but the workers table still needs one that is unique (the "Clock out" button on Crew & time uses it).
const hiddenPin = () => String(100000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000000));

function WorkerEditor({ supabase, worker, onClose, onSaved }: any) {
  const [f, setF] = useState({
    name: worker?.name ?? "", rate: String(worker?.rate ?? ""),
    rate_type: worker?.rate_type ?? "hourly", phone: worker?.phone ?? "", active: worker?.active ?? true,
  });
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function save() {
    if (!f.name.trim()) { showError("Add a name."); return; }
    setBusy(true);
    const row = { name: f.name.trim(), rate: Number(f.rate) || null, rate_type: f.rate_type, phone: f.phone || null, active: f.active };
    const { error } = worker
      ? await supabase.from("workers").update(row).eq("id", worker.id)
      : await supabase.from("workers").insert({ ...row, pin: hiddenPin() });
    setBusy(false);
    if (error) showError("Save failed: " + error.message); else { showToast("Saved"); onSaved(); }
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{worker ? "Edit crew member" : "Add crew member"}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <Field label="Name"><Input value={f.name} onChange={set("name")} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set("phone")} inputMode="tel" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Rate"><Input value={f.rate} onChange={set("rate")} inputMode="decimal" /></Field>
          <Field label="Per"><NativeSelect value={f.rate_type} onChange={set("rate_type")}><option value="hourly">Hour</option><option value="daily">Day</option></NativeSelect></Field>
        </div>
        <label className="flex min-h-[40px] items-center gap-2 text-sm text-neutral-300">
          <input type="checkbox" className="h-4 w-4" checked={f.active} onChange={(e) => setF((s) => ({ ...s, active: e.target.checked }))} />
          Active — can clock in
        </label>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
      </DialogFooter>
    </DialogContent>
  );
}
