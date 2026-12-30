"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Navigation, ChevronLeft, Plus, MapPin, Check, AlertTriangle, Clock3 } from "lucide-react";
import { Box, Empty, Fold, dayShort, mapsTo } from "@/components/field/shared";
import { showError } from "@/components/Toaster";
import { splitPhase, phaseTitle, isHeadsUp, DayPicker, CallChip, needMeta, phonesIn, pickDefaultDay, fmtTime, type DayKey } from "@/components/field/jobkit";
import { cn } from "@/lib/utils";
import { locale, useT } from "@/lib/crewLang";
import { noSignal, save, saved } from "@/lib/crewSaved";
import CrewClockCard from "@/components/field/CrewClockCard";
import CrewUpdates from "@/components/field/CrewUpdates";
import CrewPhases from "@/components/field/CrewPhases";
import PlacesCard from "@/components/field/PlacesCard";

// v10 crew job screen: one page, no tabs. Where it is, the clock, what Mike said, what to do, tools to bring,
// materials. Tap a line to check it off. Places, phases, scope, days and photos fold to a line at the bottom.
// Reads the same lists Mike fills in on the job (job_checklist, job_needs, tasks shown to the crew, punch_list).
// Nothing about price, costs, invoices or Mike's private notes.
export default function FieldJob() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { t } = useT();
  const [d, setD] = useState<any | null>(null);
  const [old, setOld] = useState<number | null>(null); // no signal: showing the copy saved at this time
  const [err, setErr] = useState("");
  const [big, setBig] = useState("");
  const [day, setDay] = useState<DayKey | null>(null);
  const [days, setDays] = useState(false);
  const dkRef = useRef<DayKey>("all");

  async function load() {
    const { data, error } = await supabase.rpc("crew_job", { p_job: id });
    if (!error) { setD(data); setOld(null); setErr(""); save("job:" + id, { ...(data as any), photos: [] }); return; }
    const s = noSignal(error) ? saved("job:" + id) : null;
    if (s) { setOld(s.at); setD((x: any) => x ?? s.data); }
    else setErr(noSignal(error) ? "No signal, and this job isn't saved on your phone yet." : "This job isn't open to the crew right now.");
  }
  // the last copy first, so the page is there before the signal is
  useEffect(() => { const s = saved("job:" + id); if (s) setD((x: any) => x ?? s.data); }, [id]);
  // opened from a visit card: /field/job/<id>?day=YYYY-MM-DD
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("day");
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) setDay(q);
  }, []);
  useEffect(() => {
    load();
    const iv = setInterval(() => { if (!document.hidden) load(); }, 30000); // pick up the other guys' checks
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const [adding, setAdding] = useState<string | null>(null);
  async function addStep() {
    const label = (adding ?? "").trim();
    if (!label) return;
    setAdding("");
    const onDay = /^\d{4}-/.test(dkRef.current) ? dkRef.current : null;
    const { error } = await supabase.rpc("crew_add_step", { p_job: id, p_label: label, p_date: onDay });
    if (error) { showError("Couldn't add: " + error.message); setAdding(label); }
    load();
  }

  // check something off: show it right away, then save; on an error say so and reload
  async function check(list: "checklist" | "tasks" | "punch" | "materials" | "tools", rid: string, on: boolean) {
    const need = list === "materials" || list === "tools";
    const now = new Date().toISOString();
    setD((x: any) => ({ ...x, [list]: x[list].map((r: any) => (r.id !== rid ? r : need ? { ...r, got: on, got_by: on ? "You" : null, got_at: on ? now : null } : { ...r, done: on, done_by: on ? "You" : null, done_at: on ? now : null })) }));
    const { error } = list === "checklist" ? await supabase.rpc("crew_set_checklist", { p_id: rid, p_done: on })
      : list === "tasks" ? await supabase.rpc("crew_set_task", { p_id: rid, p_done: on })
      : list === "punch" ? await supabase.rpc("crew_set_punch", { p_id: rid, p_done: on })
      : await supabase.rpc("crew_set_need", { p_id: rid, p_got: on });
    if (error) showError("Couldn't save: " + error.message);
    load();
  }

  const back = <button onClick={() => router.back()} className="-ml-1 -mt-1 inline-flex min-h-[44px] items-center gap-1 pr-3 text-sm font-semibold text-neutral-300"><ChevronLeft size={18} /> {t("Back")}</button>;
  if (err) return <div>{back}<Empty title={t(err)} sub={err.startsWith("No signal") ? undefined : t("Ask Mike if you need it.")} />{err.startsWith("No signal") ? <button onClick={load} className="mt-3 min-h-[48px] w-full rounded-lg border border-white/[0.18] text-[15px] font-semibold text-white">{t("Try again")}</button> : null}</div>;
  if (!d) return <div>{back}<div className="h-24 rounded-xl skeleton" /><div className="mt-3 h-24 rounded-xl skeleton" /><div className="mt-3 h-64 rounded-xl skeleton" /></div>;

  const j = d.job;
  const n = new Date();
  const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
  const sched = ((d.days ?? []) as any[]).filter((x) => x.date >= today);
  const crew: string[] = d.crew ?? [], places: any[] = d.places ?? [], phases: any[] = d.phases ?? [], photos: any[] = d.photos ?? [];
  const steps: any[] = d.checklist ?? [], allMats: any[] = d.materials ?? [], allTools: any[] = d.tools ?? [], tasks: any[] = d.tasks ?? [], punch: any[] = d.punch ?? [];

  // v5.6: steps, tools and materials can be set to a day. Opens on today (or the next day on the job).
  const dates: string[] = [...new Set<string>([...((d.days ?? []) as any[]).map((x) => x.date), ...[...steps, ...allMats, ...allTools].map((k) => k.work_date)].filter(Boolean))].sort();
  const useDays = [...steps, ...allMats, ...allTools].some((k) => k.work_date);
  const hasBefore = steps.some((k) => !k.work_date);
  const dk: DayKey = !useDays ? "all" : day ?? pickDefaultDay(dates, hasBefore);
  dkRef.current = dk;
  const stepIn = (k: any, key: DayKey) => key === "all" || (key === "before" ? !k.work_date : k.work_date === key);
  const needIn = (x: any) => dk === "all" || (dk === "before" ? !x.work_date : !x.work_date || x.work_date === dk);
  const dayProgress = (key: DayKey) => { const l = steps.filter((k) => stepIn(k, key)); return { done: l.filter((k) => k.done).length, total: l.length }; };
  const mine = (who?: string | null) => !!who && !!d.me && who.toLowerCase() === String(d.me).toLowerCase();

  const todo: Item[] = [
    ...steps.filter((k) => stepIn(k, dk)).map((k) => {
      const { phase, text } = splitPhase(k.label);
      return { id: k.id, list: "checklist" as const, group: phase ? phaseTitle(phase) : "", title: text, done: !!k.done, time: k.work_time ? fmtTime(k.work_time) : "", warn: isHeadsUp(text), you: mine(k.assignee),
        sub: k.done && k.done_by ? t("Done by {n}", { n: k.done_by }) : [k.assignee && !mine(k.assignee) ? k.assignee : "", k.added_by && k.added_by !== "Mike" ? t("added by {n}", { n: k.added_by }) : ""].filter(Boolean).join(" · ") };
    }),
    ...tasks.map((k) => ({ id: k.id, list: "tasks" as const, group: t("Tasks from Mike"), title: k.title, done: !!k.done, sub: k.due_date ? t("By {n}", { n: dayShort(k.due_date) }) : "" })),
    ...punch.map((p) => ({ id: p.id, list: "punch" as const, group: t("Punch list"), title: p.item, done: !!p.done, sub: [p.priority === "high" ? t("High priority") : "", p.due_date ? t("By {n}", { n: dayShort(p.due_date) }) : "", p.notes].filter(Boolean).join(" · ") })),
  ];
  const needItems = (list: "tools" | "materials", rows: any[]): Item[] => rows.filter(needIn).map((x) => {
    const m = needMeta(x); const phone = phonesIn(m.source)[0]; const from = phone ? m.source.replace(phone, "").replace(/[\s·,-]+$/, "").trim() : m.source;
    return { id: x.id, list, group: "", title: x.item, qty: x.qty, done: !!x.got, you: mine(m.who), phone, phoneName: from,
      sub: x.got && x.got_by ? t("Got by {n}", { n: x.got_by }) : [from ? t("From {n}", { n: from }) : "", m.who && !mine(m.who) ? t("{n} brings", { n: m.who }) : "", m.notes].filter(Boolean).join(" · ") };
  }).sort((a, b) => Number(!!b.you) - Number(!!a.you));
  const tools = needItems("tools", allTools), mats = needItems("materials", allMats);

  // a timed step on another day (concrete truck, inspection) still gets a line, so it can't be missed
  const coming = steps.filter((k) => !k.done && k.work_date && k.work_time && k.work_date >= today && !stepIn(k, dk))
    .sort((a, b) => (a.work_date + a.work_time).localeCompare(b.work_date + b.work_time))[0];
  const myPhase = phases.find((p) => p.mine && p.status !== "done") ?? phases.find((p) => p.status !== "done");
  const dayName = dk === "all" ? t("Whole job") : dk === "before" ? t("Before the job") : dk === today ? `${t("Today")}, ${dayShort(dk)}` : dayShort(dk);

  return (
    <div>
      {back}

      <h1 className="text-[21px] font-semibold leading-tight text-white">{j.job_name}</h1>
      <p className="mt-0.5 text-[13px] text-neutral-400">{[j.work_type, crew.length ? t("Crew: {n}", { n: crew.join(", ") }) : null].filter(Boolean).join(" · ") || j.customer}</p>
      {j.location ? (
        <div className="mt-2 flex items-center gap-3">
          <p className="flex min-w-0 flex-1 items-start gap-1.5 text-[15px] leading-snug text-white"><MapPin size={16} className="mt-0.5 shrink-0 text-brand" />{j.location}</p>
          <a href={mapsTo(j.location)} target="_blank" rel="noreferrer" className="flex min-h-[48px] shrink-0 items-center gap-2 rounded-lg border border-white/[0.18] px-3.5 text-[15px] font-semibold text-white"><Navigation size={17} /> {t("Directions")}</a>
        </div>
      ) : null}

      {old ? <p role="status" className="mt-3 rounded-lg bg-amber-300/[0.12] px-3 py-2 text-[14px] text-amber-100">{t("No signal. Saved at {n}.", { n: new Date(old).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" }) })}</p> : null}
      <CrewClockCard jobId={id} />

      <CrewUpdates jobId={id} onPhoto={setBig} />
      {j.crew_notes ? <MikeNote text={j.crew_notes} /> : null}

      {coming ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl border-l-[3px] border-l-brand bg-brand/[0.07] px-3 py-2 text-[14px] leading-snug text-white">
          <Clock3 size={16} className="mt-0.5 shrink-0 text-brand" /><span><b className="font-semibold text-brand">{coming.work_date === today ? t("Today") : dayShort(coming.work_date)}, {fmtTime(coming.work_time)}:</b> {splitPhase(coming.label).text}</span>
        </p>
      ) : null}

      {useDays && dates.length > 1 ? (
        <div className="mt-3">
          <button onClick={() => setDays(!days)} aria-expanded={days} className="flex min-h-[44px] w-full items-center justify-between border-b border-border text-left">
            <span className="text-[16px] font-semibold text-white">{dayName}</span>
            <span className="text-[14px] font-semibold text-brand">{t(days ? "Close" : "Other days")}</span>
          </button>
          {days ? <div className="mt-2"><DayPicker value={dk} onChange={(k) => { setDay(k); setDays(false); }} dates={dates} hasBefore={hasBefore} progress={dayProgress} /></div> : null}
        </div>
      ) : null}

      <List title={t("To do")} items={todo} onCheck={check}
        empty={t(steps.length ? "Nothing to do this day." : "Mike hasn't added any steps yet.")}
        foot={adding == null ? (
          <button onClick={() => setAdding("")} className="flex min-h-[48px] w-full items-center gap-2.5 px-3.5 text-left text-[14px] font-semibold text-neutral-400"><Plus size={18} /> {t("Add something")}</button>
        ) : (
          <div className="flex gap-2 p-2">
            <input autoFocus value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addStep(); if (e.key === "Escape") setAdding(null); }} placeholder={t("What needs doing?")}
              className="h-12 min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-900 px-3 text-[16px] text-white placeholder:text-neutral-500 focus:border-neutral-400 focus:outline-none" />
            <button onClick={addStep} disabled={!adding.trim()} className="h-12 shrink-0 rounded-lg bg-brand px-4 text-[15px] font-semibold text-neutral-950 disabled:opacity-40">{t("Add")}</button>
          </div>
        )} />
      {tools.length ? <List title={t("Tools to bring")} items={tools} onCheck={check} /> : null}
      {mats.length ? <List title={t("Materials")} items={mats} onCheck={check} /> : null}

      {/* the rest, one line each until it's needed */}
      <Box className="mt-5">
        {places.length ? <Fold title={t("Places")} hint={places.map((p) => p.label || p.name || p.address).join(", ")}><PlacesCard places={places} /></Fold> : null}
        {phases.length ? <Fold title={t("Job phases")} hint={myPhase ? `${myPhase.name}${myPhase.mine ? ` (${t("you're on it")})` : ""}` : t("All done")}><CrewPhases phases={phases} me={d.me} /></Fold> : null}
        {j.scope ? <Fold title={t("The work")} hint={String(j.scope).split("\n")[0]}><p className="whitespace-pre-wrap px-3.5 py-3 text-[15px] leading-relaxed text-neutral-200">{j.scope}</p></Fold> : null}
        <Fold title={t("Days on the schedule")} hint={sched[0] ? (sched[0].date === today ? t("Today") : dayShort(sched[0].date)) : t("None coming up")}>
          {sched.length ? <div className="divide-y divide-border">{sched.map((x, i) => (
            <div key={i} className="px-3.5 py-2">
              <div className="text-[15px] font-semibold text-white">{x.date === today ? t("Today") : dayShort(x.date)}</div>
              {x.assignee ? <div className="text-[13px] text-neutral-400">{x.assignee}</div> : null}
              {x.notes ? <div className="text-[13px] text-amber-200/90">{x.notes}</div> : null}
            </div>
          ))}</div> : <p className="px-3.5 py-3 text-[14px] text-neutral-400">{t("No upcoming days.")}</p>}
        </Fold>
        {photos.length ? (
          <Fold title={t("Photos")} hint={String(photos.length)}>
            <div className="grid grid-cols-3 gap-1.5 p-2">{photos.map((p) => (
              <button key={p.id} onClick={() => setBig(p.photo)} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.photo} alt={p.caption || p.phase || "photo"} className="h-28 w-full rounded-lg border border-white/[0.08] object-cover" />
                {p.phase ? <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 text-xs font-semibold text-neutral-100">{p.phase}</span> : null}
              </button>
            ))}</div>
          </Fold>
        ) : null}
      </Box>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      {big ? <div className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-3 anim-fade" onClick={() => setBig("")}><img src={big} alt="" className="max-h-full max-w-full rounded-lg" /></div> : null}
    </div>
  );
}

type Item = { id: string; list: "checklist" | "tasks" | "punch" | "materials" | "tools"; group: string; title: string; done: boolean; sub?: string; qty?: string | null; time?: string; warn?: boolean; you?: boolean; phone?: string; phoneName?: string };

// one checklist. The whole line is the button. What was already checked off when you opened the page folds away;
// what you check now stays put, so a mis-tap is one more tap to fix.
function List({ title, items, onCheck, foot, empty }: { title: string; items: Item[]; onCheck: (list: Item["list"], id: string, on: boolean) => void; foot?: React.ReactNode; empty?: string }) {
  const { t } = useT();
  const [fresh, setFresh] = useState<string[]>([]);
  const [showDone, setShowDone] = useState(false);
  const done = items.filter((x) => x.done).length;
  const hidden = items.filter((x) => x.done && !fresh.includes(x.id));
  const rows = showDone ? items : items.filter((x) => !hidden.includes(x));
  const all = items.length > 0 && done === items.length;
  return (
    <section className="mt-4">
      <div className="mb-1.5 flex items-baseline justify-between">
        <h2 className="text-[16px] font-semibold text-white">{title}</h2>
        {items.length ? <span className={cn("text-[13px] font-semibold tabular-nums", all ? "text-emerald-300" : "text-neutral-400")}>{all ? t("All done") : t("{a} of {b}", { a: done, b: items.length })}</span> : null}
      </div>
      <Box>
        {!items.length && empty ? <p className="px-3.5 py-3 text-[14px] text-neutral-400">{empty}</p> : null}
        {rows.map((x, i) => (
          <div key={x.id}>
            {x.group && x.group !== rows[i - 1]?.group ? <div className="px-3.5 pt-2 text-[13px] font-semibold text-neutral-400">{x.group}</div> : null}
            <div className="flex items-center">
              <button onClick={() => { setFresh((f) => [...f, x.id]); onCheck(x.list, x.id, !x.done); }} aria-pressed={x.done} className="flex min-h-[54px] min-w-0 flex-1 items-center gap-3 px-3.5 py-2 text-left active:bg-white/[0.05]">
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2", x.done ? "border-emerald-400 bg-emerald-400 text-neutral-900" : "border-neutral-500 text-transparent")}><Check size={17} strokeWidth={3} /></span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-[16px] leading-snug", x.done ? "text-neutral-500 line-through" : "font-medium text-white")}>
                    {x.time && !x.done ? <b className="mr-1.5 font-semibold text-brand">{x.time}</b> : null}{x.warn && !x.done ? <AlertTriangle size={15} className="-mt-0.5 mr-1 inline text-amber-300" /> : null}{x.title}
                  </span>
                  {(x.you && !x.done) || x.sub ? <span className="block text-[13px] leading-snug text-neutral-400">{x.you && !x.done ? <b className="font-semibold text-brand">{t(x.list === "tools" || x.list === "materials" ? "You bring" : "You")}</b> : null}{x.you && !x.done && x.sub ? " · " : ""}{x.sub}</span> : null}
                </span>
                {x.qty ? <span className={cn("max-w-[40%] shrink-0 text-right text-[15px] font-semibold tabular-nums", x.done ? "text-neutral-500" : "text-white")}>{x.qty}</span> : null}
              </button>
              {x.phone && !x.done ? <span className="shrink-0 pr-3"><CallChip phone={x.phone} label={x.phoneName || undefined} /></span> : null}
            </div>
          </div>
        ))}
        {hidden.length ? <button onClick={() => setShowDone(!showDone)} className="flex min-h-[44px] w-full items-center gap-2.5 px-3.5 text-left text-[14px] font-semibold text-neutral-400"><Check size={18} className="text-emerald-400" />{t(showDone ? "Hide {n} already done" : "Show {n} already done", { n: hidden.length })}</button> : null}
        {foot}
      </Box>
    </section>
  );
}

// Mike's crew notes: first line first, the rest as short lines; warnings highlighted.
function MikeNote({ text }: { text: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const lines = String(text).split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const shown = open ? lines : lines.slice(0, 3);
  return (
    <div className="mt-3 rounded-xl border-l-[3px] border-l-amber-300 bg-amber-300/[0.07] px-3 py-2.5">
      <div className="mb-1 text-[13px] font-semibold text-amber-200">{t("From Mike")}</div>
      <ul className="space-y-1">
        {shown.map((l, i) => {
          const warn = isHeadsUp(l) || /\bdo not\b|don't|\bno fall\b/i.test(l);
          return <li key={i} className={cn("text-[15px] leading-snug", warn ? "font-semibold text-amber-100" : "text-white")}>{warn ? <AlertTriangle size={14} className="-mt-0.5 mr-1 inline text-amber-300" /> : null}{l}</li>;
        })}
      </ul>
      {lines.length > 3 ? <button onClick={() => setOpen(!open)} className="min-h-[44px] text-[13px] font-semibold text-amber-200 underline underline-offset-2">{open ? t("Show less") : t("Show all {n} notes", { n: lines.length })}</button> : null}
    </div>
  );
}
