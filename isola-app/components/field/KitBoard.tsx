"use client";
// v101 Kit board: tools, materials and the checklist for a job on one screen, so nothing hides behind
// a toggle or a fold. Used by the owner's job page (Tools & materials tab) and the crew app (All tab).
// Never shows prices; on the crew side dollar amounts typed into notes are blanked out.
import { useMemo, useState } from "react";
import { Wrench, Package, ListChecks, Store, Plus, Eye, EyeOff, CalendarDays, User2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Box, splitPhase, phaseTitle, phonesIn, CallChip, needMeta, dayChipLabel, fmtTime } from "@/components/field/jobkit";

export type KitNeed = { id: string; kind: "tool" | "material"; item: string; qty?: string | null; notes?: string | null; source?: string | null; bring_by?: string | null; got?: boolean; got_by?: string | null; work_date?: string | null; sort?: number | null };
export type KitStep = { id: string; label: string; done: boolean; done_by?: string | null; assignee?: string | null; work_date?: string | null; work_time?: string | null; sort?: number | null };
export type KitAdd = { kind: "tool" | "material" | "step"; item: string; qty: string; source: string; work_date: string };

const MONEY_RE = /\s*[,;·-]?\s*\$\s?\d[\d,]*(\.\d+)?/g;
const PHONE_RE = /\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g;
const shortDay = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };

export default function KitBoard({ needs, steps, dates, me, showDays = true, hideMoney = false, quietMine = false, onToggleNeed, onToggleStep, onAdd, readOnly }: {
  needs: KitNeed[]; steps: KitStep[]; dates: string[]; me?: string | null;
  showDays?: boolean; hideMoney?: boolean; readOnly?: boolean; quietMine?: boolean;
  onToggleNeed?: (n: KitNeed, got: boolean) => void; onToggleStep?: (s: KitStep, done: boolean) => void;
  onAdd?: (a: KitAdd) => Promise<boolean>;
}) {
  const [day, setDay] = useState<string>("all");
  const [hideDone, setHideDone] = useState(false);
  const allDates = useMemo(() => [...new Set([...dates, ...needs.map((n) => n.work_date), ...steps.map((s) => s.work_date)].filter(Boolean) as string[])].sort(), [dates, needs, steps]);
  const anyUndated = needs.some((n) => !n.work_date) || steps.some((s) => !s.work_date);
  const d = showDays ? day : "all";
  const needIn = (n: KitNeed) => d === "all" || (d === "none" ? !n.work_date : !n.work_date || n.work_date === d);
  const stepIn = (s: KitStep) => d === "all" || (d === "none" ? !s.work_date : s.work_date === d);
  const tools = needs.filter((n) => n.kind === "tool" && needIn(n));
  const mats = needs.filter((n) => n.kind === "material" && needIn(n));
  const list = steps.filter(stepIn);
  const clean = (t?: string | null) => { const s = (t ?? "").trim(); return hideMoney ? s.replace(MONEY_RE, "").replace(/[\s,;·-]+$/, "").trim() : s; };

  const tiles = [
    { id: "kit-tools", label: "Tools", icon: Wrench, got: tools.filter((x) => x.got).length, total: tools.length, verb: "packed" },
    { id: "kit-materials", label: "Materials", icon: Package, got: mats.filter((x) => x.got).length, total: mats.length, verb: "got" },
    { id: "kit-steps", label: "Checklist", icon: ListChecks, got: list.filter((x) => x.done).length, total: list.length, verb: "done" },
  ];
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="space-y-4 own:max-md:space-y-2">
      {/* at a glance: each list below shows the same count, so a phone skips it */}
      <div className="grid grid-cols-3 gap-2 own:max-md:hidden">
        {tiles.map((t) => {
          const Icon = t.icon, full = t.total > 0 && t.got === t.total;
          return (
            <button key={t.id} type="button" onClick={() => jump(t.id)}
              className={cn("rounded-2xl border px-3 py-2.5 text-left", full ? "border-emerald-500/30 bg-emerald-500/[0.06]" : "border-white/[0.08] bg-neutral-950")}>
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-neutral-400"><Icon size={13} />{t.label}</div>
              <div className="mt-0.5 text-[20px] font-bold leading-tight tabular-nums text-white">{t.got}<span className="text-neutral-500">/{t.total}</span></div>
              <div className={cn("text-[11px]", full ? "text-emerald-300" : "text-neutral-500")}>{t.total ? (full ? `all ${t.verb}` : `${t.total - t.got} left`) : "none"}</div>
            </button>
          );
        })}
      </div>

      {/* which day */}
      {showDays && (allDates.length || anyUndated) ? (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 no-scrollbar">
          {[["all", "All days", ""], ...allDates.map((x) => { const l = dayChipLabel(x, allDates); return [x, l.top, l.sub]; }), ...(anyUndated && allDates.length ? [["none", "No day set", "whole job"]] : [])].map(([k, top, sub]) => (
            <button key={k} type="button" onClick={() => setDay(k)}
              className={cn("shrink-0 rounded-xl border px-3 py-1.5 text-left min-h-[44px]", day === k ? "border-brand bg-brand text-neutral-950" : "border-white/[0.1] bg-neutral-950 text-neutral-200")}>
              <div className="whitespace-nowrap text-[13px] font-bold leading-tight">{top}</div>
              {sub ? <div className="whitespace-nowrap text-[11px] font-semibold text-neutral-500">{sub}</div> : null}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex justify-end">
        <button type="button" onClick={() => setHideDone(!hideDone)} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-neutral-400 hover:text-white">
          {hideDone ? <><Eye size={14} /> Show checked-off</> : <><EyeOff size={14} /> Hide checked-off</>}
        </button>
      </div>

      <div className="grid gap-4 own:max-md:gap-3 xl:grid-cols-2">
        <NeedSection id="kit-tools" title="Tools" icon={Wrench} kind="tool" rows={tools} hideDone={hideDone} showDate={showDays && d === "all"} me={me} quietMine={quietMine} clean={clean} readOnly={readOnly} onToggle={onToggleNeed} onAdd={onAdd} dates={allDates} />
        <NeedSection id="kit-materials" title="Materials" icon={Package} kind="material" rows={mats} hideDone={hideDone} showDate={showDays && d === "all"} me={me} quietMine={quietMine} clean={clean} readOnly={readOnly} onToggle={onToggleNeed} onAdd={onAdd} dates={allDates} />
      </div>
      <StepSection rows={list} hideDone={hideDone} showDate={showDays && d === "all"} readOnly={readOnly} onToggle={onToggleStep} onAdd={onAdd} dates={allDates} day={d} />
    </div>
  );
}

function SectionHead({ icon: Icon, title, got, total }: { icon: any; title: string; got: number; total: number }) {
  return (
    <div className="flex items-center gap-2 px-4 pt-3.5 pb-2">
      <Icon size={17} className="text-neutral-300" />
      <h3 className="text-[16px] font-semibold text-white">{title}</h3>
      <span className={cn("ml-auto text-[13px] font-semibold tabular-nums", total && got === total ? "text-emerald-300" : "text-neutral-400")}>{got}/{total}</span>
    </div>
  );
}

function NeedSection({ id, title, icon, kind, rows, hideDone, showDate, me, quietMine, clean, readOnly, onToggle, onAdd, dates }: {
  id: string; title: string; icon: any; kind: "tool" | "material"; rows: KitNeed[]; hideDone: boolean; showDate: boolean; me?: string | null; quietMine?: boolean;
  clean: (t?: string | null) => string; readOnly?: boolean; onToggle?: (n: KitNeed, got: boolean) => void; onAdd?: (a: KitAdd) => Promise<boolean>; dates: string[];
}) {
  const shown = rows.filter((r) => !(hideDone && r.got));
  // group by where it comes from, so each stop (shop, store, rental yard) reads as one list
  const groups = new Map<string, KitNeed[]>();
  for (const r of shown) { const k = (r.source ?? "").trim() || ""; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(r); }
  const keys = [...groups.keys()].sort((a, b) => (!a ? 1 : !b ? -1 : groups.get(b)!.length - groups.get(a)!.length || a.localeCompare(b)));
  const mine = (me ?? "").toLowerCase();
  return (
    <section id={id} className="scroll-mt-48 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02]">
      <SectionHead icon={icon} title={title} got={rows.filter((r) => r.got).length} total={rows.length} />
      {!rows.length ? <p className="px-4 pb-3 text-sm text-neutral-500">No {title.toLowerCase()} listed{showDate ? "" : " for this day"}.</p>
        : !shown.length ? <p className="px-4 pb-3 text-sm text-emerald-300">All checked off.</p> : null}
      {keys.map((k) => {
        const list = groups.get(k)!;
        const call = phonesIn(k)[0];
        return (
          <div key={k || "_"} className="border-t border-white/[0.05]">
            <div className="flex items-center gap-1.5 bg-white/[0.02] px-4 py-1.5 text-[12px] font-bold uppercase tracking-wide text-neutral-400">
              <Store size={12} />{k ? k.replace(PHONE_RE, "").replace(/[\s·,-]+$/, "").trim() || k : "Where from not set"}
              <span className="ml-auto font-semibold normal-case tracking-normal text-neutral-500">{list.filter((x) => x.got).length}/{list.length}</span>
            </div>
            {call ? <div className="px-4 pt-2"><CallChip phone={call} /></div> : null}
            <div className="divide-y divide-white/[0.05]">
              {list.map((r) => {
                const m = needMeta(r); const notes = clean(m.notes); const who = quietMine && m.who.toLowerCase() === mine ? "" : m.who;
                return (
                  <div key={r.id} className="flex items-start gap-3 px-4 py-2 min-h-[50px]">
                    <Box done={!!r.got} disabled={readOnly || !onToggle} label={r.got ? `Mark ${r.item} not ${kind === "tool" ? "packed" : "got"}` : `Mark ${r.item} ${kind === "tool" ? "packed" : "got"}`}
                      onClick={readOnly || !onToggle ? undefined : () => onToggle(r, !r.got)} />
                    <div className="min-w-0 flex-1 pt-1">
                      <div className="flex items-start gap-2">
                        <span className={cn("min-w-0 flex-1 text-[15px] font-semibold leading-snug", r.got ? "text-neutral-500 line-through decoration-neutral-600" : "text-white")}>{r.item}</span>
                        {r.qty ? <span className="shrink-0 rounded-lg bg-white/[0.08] px-2 py-0.5 text-[13px] font-bold tabular-nums text-white">{r.qty}</span> : null}
                      </div>
                      {notes ? <div className="mt-0.5 text-[13px] leading-snug text-neutral-400">{notes}</div> : null}
                      {(who || (showDate && r.work_date) || (r.got && r.got_by)) ? (
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-neutral-500">
                          {who ? <span className="inline-flex items-center gap-1"><User2 size={11} />{who.toLowerCase() === mine ? "You bring" : `${who} brings`}</span> : null}
                          {showDate && r.work_date ? <span className="inline-flex items-center gap-1"><CalendarDays size={11} />{shortDay(r.work_date)}</span> : null}
                          {r.got && r.got_by ? <span className="text-emerald-300/90">✓ {r.got_by}</span> : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {onAdd && !readOnly ? <AddRow kind={kind} onAdd={onAdd} dates={dates} /> : null}
    </section>
  );
}

function StepSection({ rows, hideDone, showDate, readOnly, onToggle, onAdd, dates, day }: {
  rows: KitStep[]; hideDone: boolean; showDate: boolean; readOnly?: boolean; onToggle?: (s: KitStep, done: boolean) => void; onAdd?: (a: KitAdd) => Promise<boolean>; dates: string[]; day: string;
}) {
  const shown = rows.filter((r) => !(hideDone && r.done));
  const ordered = [...shown].sort((a, b) => String(a.work_date ?? "").localeCompare(String(b.work_date ?? "")) || (a.sort ?? 0) - (b.sort ?? 0));
  const groups: { key: string; items: KitStep[] }[] = [];
  for (const s of ordered) { const p = splitPhase(s.label).phase; const g = groups[groups.length - 1]; if (g && g.key === p) g.items.push(s); else groups.push({ key: p, items: [s] }); }
  return (
    <section id="kit-steps" className="scroll-mt-48 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.02]">
      <SectionHead icon={ListChecks} title="Checklist" got={rows.filter((r) => r.done).length} total={rows.length} />
      {!rows.length ? <p className="px-4 pb-3 text-sm text-neutral-500">No steps{showDate ? "" : " set to this day"}.</p>
        : !shown.length ? <p className="px-4 pb-3 text-sm text-emerald-300">All done.</p> : null}
      {groups.map((g, gi) => (
        <div key={g.key + gi} className="border-t border-white/[0.05]">
          <div className="bg-white/[0.02] px-4 py-1.5 text-[12px] font-bold uppercase tracking-wide text-neutral-400">{phaseTitle(g.key)}</div>
          <div className="divide-y divide-white/[0.05]">
            {g.items.map((s) => {
              const t = splitPhase(s.label).text;
              return (
                <div key={s.id} className="flex items-start gap-3 px-4 py-2 min-h-[50px]">
                  <Box done={s.done} disabled={readOnly || !onToggle} label={s.done ? "Mark not done" : "Mark done"} onClick={readOnly || !onToggle ? undefined : () => onToggle(s, !s.done)} />
                  <div className="min-w-0 flex-1 pt-1">
                    <div className={cn("text-[15px] leading-snug", s.done ? "text-neutral-500 line-through decoration-neutral-600" : "text-white")}>{t}</div>
                    {(s.assignee || (showDate && s.work_date) || s.work_time || (s.done && s.done_by)) ? (
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-neutral-500">
                        {s.assignee ? <span className="inline-flex items-center gap-1"><User2 size={11} />{s.assignee}</span> : null}
                        {showDate && s.work_date ? <span className="inline-flex items-center gap-1"><CalendarDays size={11} />{shortDay(s.work_date)}</span> : showDate && !s.work_date ? <span>No day set</span> : null}
                        {s.work_time ? <span>{fmtTime(s.work_time)}</span> : null}
                        {s.done && s.done_by ? <span className="text-emerald-300/90">✓ {s.done_by}</span> : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {onAdd && !readOnly ? <AddRow kind="step" onAdd={onAdd} dates={dates} defaultDay={/^\d{4}-/.test(day) ? day : ""} /> : null}
    </section>
  );
}

function AddRow({ kind, onAdd, dates, defaultDay = "" }: { kind: "tool" | "material" | "step"; onAdd: (a: KitAdd) => Promise<boolean>; dates: string[]; defaultDay?: string }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ item: "", qty: "", source: "", work_date: defaultDay });
  const field = "rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 min-h-[40px] text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-neutral-500";
  const noun = kind === "tool" ? "tool" : kind === "material" ? "material" : "step";
  async function go() {
    if (!f.item.trim()) return;
    const ok = await onAdd({ kind, ...f, item: f.item.trim() });
    if (ok) setF({ ...f, item: "", qty: "" });
  }
  if (!open) return (
    <button type="button" onClick={() => { setF((x) => ({ ...x, work_date: defaultDay })); setOpen(true); }} className="flex w-full items-center gap-2 border-t border-white/[0.05] px-4 min-h-[44px] text-sm font-semibold text-neutral-400 hover:text-white">
      <Plus size={15} /> Add a {noun}
    </button>
  );
  return (
    <div className="grid grid-cols-2 gap-2 border-t border-white/[0.05] p-3">
      <input autoFocus value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") go(); if (e.key === "Escape") setOpen(false); }}
        placeholder={kind === "step" ? "What needs doing" : kind === "tool" ? "Tool" : "Material"} className={cn(field, "col-span-2")} />
      {kind !== "step" ? <>
        <input value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} placeholder="Qty" className={field} />
        <input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="Where from" className={field} />
      </> : null}
      <select value={f.work_date} onChange={(e) => setF({ ...f, work_date: e.target.value })} className={cn(field, "col-span-2")} aria-label="Which day">
        <option value="">{kind === "step" ? "No day set" : "Whole job"}</option>
        {dates.map((x) => <option key={x} value={x}>{shortDay(x)}</option>)}
      </select>
      <button type="button" onClick={() => setOpen(false)} className="min-h-[40px] rounded-lg border border-white/[0.12] text-sm font-semibold text-neutral-300">Close</button>
      <button type="button" onClick={go} disabled={!f.item.trim()} className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-brand text-sm font-bold text-neutral-950 disabled:opacity-40"><Plus size={15} strokeWidth={2.6} />Add</button>
    </div>
  );
}
