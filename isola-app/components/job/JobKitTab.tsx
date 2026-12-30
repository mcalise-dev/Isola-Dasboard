"use client";
// v101 owner's "Tools & materials" tab: every tool, material and checklist step on the job in one view.
// Reads job_needs and job_checklist whatever their phase, so nothing is hidden because a job has no phases.
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { showError, showToast } from "@/components/Toaster";
import { ListSkeleton } from "@/components/ui/bits";
import { Eye, Pencil } from "lucide-react";
import KitBoard, { type KitNeed, type KitStep, type KitAdd } from "@/components/field/KitBoard";

export default function JobKitTab({ jobId, onEdit, onCount }: { jobId: string; onEdit?: () => void; onCount?: (n: number) => void }) {
  const sb = useMemo(() => createClient(), []);
  const [needs, setNeeds] = useState<KitNeed[] | null>(null);
  const [steps, setSteps] = useState<KitStep[]>([]);
  const [dates, setDates] = useState<string[]>([]);

  async function load() {
    const [n, c, s] = await Promise.all([
      sb.from("job_needs").select("id,kind,item,qty,notes,source,bring_by,got,got_by,work_date,sort").eq("job_id", jobId).order("sort", { nullsFirst: false }).order("created_at"),
      sb.from("job_checklist").select("id,label,done,done_by,assignee,work_date,work_time,sort").eq("job_id", jobId).order("sort").order("created_at"),
      sb.from("schedule_entries").select("entry_date,status").eq("job_id", jobId),
    ]);
    if (n.error || c.error) { showError(n.error?.message ?? c.error?.message ?? "Couldn't load"); setNeeds((x) => x ?? []); return; }
    setNeeds((n.data ?? []) as KitNeed[]);
    setSteps((c.data ?? []) as KitStep[]);
    setDates([...new Set<string>(((s.data ?? []) as any[]).filter((x) => x.status !== "cancelled").map((x) => x.entry_date))].sort());
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [jobId]);
  useEffect(() => { if (needs) onCount?.(needs.filter((x) => !x.got).length); }, [needs, onCount]);

  async function toggleNeed(r: KitNeed, got: boolean) {
    setNeeds((s) => (s ?? []).map((x) => (x.id === r.id ? { ...x, got, got_by: got ? "Mike" : null } : x)));
    const { error } = await sb.from("job_needs").update({ got }).eq("id", r.id);
    if (error) { showError("Couldn't save: " + error.message); load(); }
  }
  async function toggleStep(r: KitStep, done: boolean) {
    setSteps((s) => s.map((x) => (x.id === r.id ? { ...x, done, done_by: done ? "Mike" : null } : x)));
    const { error } = await sb.from("job_checklist").update({ done, done_at: done ? new Date().toISOString() : null, done_by: done ? "Mike" : null }).eq("id", r.id);
    if (error) { showError("Couldn't save: " + error.message); load(); }
  }
  async function add(a: KitAdd): Promise<boolean> {
    if (a.kind === "step") {
      const sort = Math.max(0, ...steps.map((x) => x.sort ?? 0)) + 1;
      const { error } = await sb.from("job_checklist").insert({ job_id: jobId, label: a.item, work_date: a.work_date || null, sort, added_by: "Mike" });
      if (error) { showError("Couldn't add: " + error.message); return false; }
    } else {
      const same = (needs ?? []).filter((x) => x.kind === a.kind);
      const sort = Math.max(-1, ...same.map((x) => x.sort ?? 0)) + 1;
      const { error } = await sb.from("job_needs").insert({ job_id: jobId, kind: a.kind, item: a.item, qty: a.qty.trim() || null, source: a.source.trim() || null, work_date: a.work_date || null, bring_by: "Mike", got: false, sort });
      if (error) { showError("Couldn't add: " + error.message); return false; }
    }
    showToast("Added"); load(); return true;
  }

  if (!needs) return <ListSkeleton rows={3} />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-semibold text-white own:max-md:text-[15px]">Fill it in once</h2>
          <p className="text-[13px] text-neutral-400">The crew sees these lists on their phones.</p>
        </div>
        <div className="flex gap-2">
          {onEdit ? <button onClick={onEdit} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-[13px] font-semibold text-neutral-300 hover:text-white"><Pencil size={13} /> Edit</button> : null}
          <a href={`/field/job/${jobId}`} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-[13px] font-semibold text-neutral-300 hover:text-white"><Eye size={14} /> Crew view</a>
        </div>
      </div>
      <KitBoard needs={needs} steps={steps} dates={dates} me="Mike" quietMine onToggleNeed={toggleNeed} onToggleStep={toggleStep} onAdd={add} />
    </div>
  );
}
