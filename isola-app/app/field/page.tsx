"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Navigation, MapPin, ChevronRight, ListChecks, Package, Wrench, Users } from "lucide-react";
import { Box, CheckRow, Empty, H, Rows, Title, iso, addDays, dayLabel, dayShort, mapsTo } from "@/components/field/shared";
import { showError } from "@/components/Toaster";
import { cn } from "@/lib/utils";
import { locale, useT } from "@/lib/crewLang";
import { noSignal, save, saved } from "@/lib/crewSaved";
import CrewClockCard from "@/components/field/CrewClockCard";
import { agoText, type CrewUpdate } from "@/components/field/CrewUpdates";

// v5.6 crew Today, Jobber/ServiceTitan style: each scheduled day on a job is a "visit".
// v10 phone order: clock, today's jobs with the address, tasks and punch list, what's coming up, all jobs.
type Visit = {
  date: string; job_id: string; job_name: string; location: string | null; work_type: string | null; crew: string | null; mine: boolean; notes: string | null;
  steps_total: number; steps_done: number; mats_total: number; mats_got: number; tools_total: number; tools_got: number; day_no: number; day_count: number; phase?: { name: string; mine: boolean; crew: string[] } | null;
};

export default function FieldToday() {
  const supabase = useMemo(() => createClient(), []);
  const { t: tr } = useT();
  const [old, setOld] = useState<number | null>(null); // showing the saved copy from this time
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [mine, setMine] = useState<any[] | null>(null);
  const [todo, setTodo] = useState<{ punch: any[]; tasks: any[] }>({ punch: [], tasks: [] });
  const [news, setNews] = useState<CrewUpdate[]>([]);
  const today = iso(new Date());
  const horizon = iso(addDays(new Date(), 14));

  async function load() {
    const [v, t, m] = await Promise.all([
      supabase.rpc("crew_visits", { p_from: today, p_to: horizon }),
      supabase.rpc("crew_todo"),
      supabase.rpc("crew_my_jobs"),
    ]);
    if (v.error && noSignal(v.error)) { const s = saved("today"); if (s) { setOld(s.at); return; } }
    if (v.error) showError("Couldn't load your visits: " + v.error.message);
    else { save("today", { visits: v.data, mine: m.data, todo: t.data }); setOld(null); }
    setVisits((v.data as Visit[]) ?? []);
    setMine((m.data as any[]) ?? []);
    const td: any = t.data ?? {};
    setTodo({ punch: td.punch ?? [], tasks: td.tasks ?? [] });
  }
  useEffect(() => { supabase.rpc("crew_update_feed").then(({ data }) => setNews(Array.isArray(data) ? (data as CrewUpdate[]) : [])); }, [supabase]);
  useEffect(() => {
    // the last copy first, so the page is there before the signal is
    const s = saved("today")?.data;
    if (s) { setVisits(((s.visits as Visit[]) ?? []).filter((v) => v.date >= today)); setMine(s.mine ?? []); setTodo({ punch: s.todo?.punch ?? [], tasks: s.todo?.tasks ?? [] }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  async function setPunch(id: string, done: boolean) {
    setTodo((x) => ({ ...x, punch: x.punch.map((p) => (p.id === id ? { ...p, done } : p)) }));
    const { error } = await supabase.rpc("crew_set_punch", { p_id: id, p_done: done });
    if (error) { showError("Couldn't save: " + error.message); load(); }
  }
  async function setTask(id: string, done: boolean) {
    setTodo((x) => ({ ...x, tasks: x.tasks.map((p) => (p.id === id ? { ...p, done } : p)) }));
    const { error } = await supabase.rpc("crew_set_task", { p_id: id, p_done: done });
    if (error) { showError("Couldn't save: " + error.message); load(); }
  }

  const todays = (visits ?? []).filter((v) => v.date === today);
  const upcoming = (visits ?? []).filter((v) => v.date > today);
  const nextDate = upcoming[0]?.date;
  const nextUp = upcoming.filter((v) => v.date === nextDate);
  const later = upcoming.filter((v) => v.date !== nextDate);

  const addrs = todays.filter((s) => s.location).map((s) => s.location as string);
  const route = addrs.length ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addrs[addrs.length - 1])}${addrs.length > 1 ? `&waypoints=${encodeURIComponent(addrs.slice(0, -1).join("|"))}` : ""}` : "";

  // today's jobs hold their own to-do list; here only what's open on other jobs
  const elsewhere = (l: any[]) => l.filter((x) => !todays.some((v) => v.job_id === x.job_id));
  const tasks = elsewhere(todo.tasks), punch = elsewhere(todo.punch);
  return (
    <div>
      <Title sub={visits === null ? " " : todays.length ? tr(todays.length > 1 ? "{n} jobs today" : "{n} job today", { n: todays.length }) : nextDate ? tr("Nothing today · next is {n}", { n: dayLabel(nextDate) }) : tr("Nothing on the schedule")}
        right={addrs.length > 1 ? (
          <a href={route} target="_blank" rel="noreferrer" className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.14] px-3 text-[14px] font-semibold text-white"><Navigation size={16} /> {tr("Start the route")}</a>
        ) : null}>
        {new Date(today + "T12:00").toLocaleDateString(locale(), { weekday: "long", month: "short", day: "numeric" })}
      </Title>

      {old ? <p role="status" className="mt-2 rounded-lg bg-amber-300/[0.12] px-3 py-2 text-[14px] text-amber-100">{tr("No signal. Saved at {n}.", { n: new Date(old).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" }) })}</p> : null}
      <CrewClockCard todayIds={todays.filter((v) => v.mine).map((v) => v.job_id)} />

      {visits === null ? <div className="mt-3 h-40 rounded-xl skeleton" />
        : todays.length ? <div className="mt-3 space-y-3">{todays.map((v) => <VisitCard key={v.job_id + v.date} v={v} news={news.find((u) => u.job_id === v.job_id)} />)}</div>
        : nextUp.length ? null : <div className="mt-3"><Empty title={tr("No jobs today")} sub={tr("Check the Schedule tab for what's coming up.")} /></div>}

      {visits && tasks.length ? (
        <>
          <H n={tasks.length}>{tr(todays.length ? "Tasks on your other jobs" : "Tasks from Mike")}</H>
          <Rows items={tasks} render={(t) => <CheckRow key={t.id} done={!!t.done} title={t.title} sub={t.job_name} href={`/field/job/${t.job_id}`} onToggle={() => setTask(t.id, !t.done)} />} />
        </>
      ) : null}
      {visits && punch.length ? (
        <>
          <H n={punch.length}>{tr(todays.length ? "Punch list on your other jobs" : "Punch list")}</H>
          <Rows items={punch} render={(p) => <CheckRow key={p.id} done={!!p.done} title={p.item} sub={p.job_name} href={`/field/job/${p.job_id}`} onToggle={() => setPunch(p.id, !p.done)} />} />
        </>
      ) : null}

      {nextUp.length && !todays.length ? (
        <>
          <H>{tr("Next up · {n}", { n: dayLabel(nextDate!) })}</H>
          <div className="space-y-3">{nextUp.map((v) => <VisitCard key={v.job_id + v.date} v={v} />)}</div>
        </>
      ) : null}

      {(todays.length ? upcoming : later).length ? (
        <>
          <H>{tr("Coming up")}</H>
          <Rows items={todays.length ? upcoming : later} render={(v) => <VisitRow key={v.job_id + v.date} v={v} />} />
        </>
      ) : null}

      {mine && mine.length ? (
        <>
          <H n={mine.length}>{tr("All your jobs")}</H>
          <Rows items={mine} first={5} render={(j) => (
            <Link key={j.id} href={`/field/job/${j.id}`} className="flex min-h-[52px] items-center gap-3 px-3.5 py-2 active:bg-white/[0.04]">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold text-white">{j.job_name}</div>
                <div className="truncate text-[13px] text-neutral-400">{[j.work_type, j.next_day ? tr("Next: {n}", { n: j.next_day === today ? tr("today") : dayShort(j.next_day) }) : null].filter(Boolean).join(" · ")}</div>
              </div>
              <ChevronRight size={18} className="shrink-0 text-neutral-500" />
            </Link>
          )} />
        </>
      ) : null}
    </div>
  );
}

// a job on another day: one line
function VisitRow({ v }: { v: Visit }) {
  const { t: tr } = useT();
  return (
    <Link href={`/field/job/${v.job_id}?day=${v.date}`} className="flex min-h-[54px] items-center gap-3 px-3.5 py-2 active:bg-white/[0.04]">
      <div className="w-9 shrink-0 text-center">
        <div className="text-[12px] font-semibold leading-tight text-neutral-400">{new Date(v.date + "T12:00").toLocaleDateString(locale(), { weekday: "short" })}</div>
        <div className="text-[17px] font-semibold leading-tight text-white">{Number(v.date.slice(8))}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-white">{v.job_name}</div>
        <div className="truncate text-[13px] text-neutral-400">{tr("Day {a} of {b}", { a: v.day_no, b: v.day_count })}{v.phase ? ` · ${v.phase.name}` : ""}{v.steps_total ? ` · ${tr("{n} to do", { n: v.steps_total })}` : ""}</div>
      </div>
      <ChevronRight size={18} className="shrink-0 text-neutral-500" />
    </Link>
  );
}

const Count = ({ icon: Icon, label, done, total }: { icon: any; label: string; done: number; total: number }) => (
  <span className="flex items-center gap-1.5 text-[13px] text-neutral-400">
    <Icon size={14} className={total > 0 && done === total ? "text-emerald-300" : "text-neutral-500"} />{label}
    <span className={cn("font-semibold tabular-nums", total > 0 && done === total ? "text-emerald-300" : "text-white")}>{done}/{total}</span>
  </span>
);

// today's job: name and address up front, then who and what to load, then two big buttons
function VisitCard({ v, news }: { v: Visit; news?: CrewUpdate }) {
  const { t: tr } = useT();
  const href = `/field/job/${v.job_id}?day=${v.date}`;
  return (
    <Box>
      <Link href={href} className="block px-3.5 py-3 active:bg-white/[0.04]">
        <div className="text-[18px] font-semibold leading-tight text-white">{v.job_name}</div>
        {v.location ? <div className="mt-1 flex items-start gap-1.5 text-[15px] leading-snug text-neutral-200"><MapPin size={16} className="mt-0.5 shrink-0 text-brand" />{v.location}</div> : null}
        <div className="mt-1 text-[13px] text-neutral-400">
          {tr("Day {a} of {b}", { a: v.day_no, b: v.day_count })}{v.work_type ? ` · ${v.work_type}` : ""}{v.phase ? <> · <span className={v.phase.mine ? "font-semibold text-brand" : ""}>{v.phase.name}{v.phase.mine ? ` (${tr("you're on it")})` : ""}</span></> : null}
        </div>
        {v.crew ? <div className="mt-1 flex items-center gap-1.5 text-[13px] text-neutral-400"><Users size={14} className="shrink-0 text-neutral-500" /><span className="truncate">{v.crew}</span></div> : null}
        {v.notes ? <div className="mt-2 rounded-lg bg-amber-300/[0.09] px-3 py-2 text-[14px] leading-snug text-amber-100">{v.notes}</div> : null}
        {news ? <div className="mt-2 rounded-lg bg-amber-300/[0.09] px-3 py-2 text-[14px] leading-snug text-white"><b className="font-semibold text-amber-200">{tr("Update {n}: ", { n: agoText(news.created_at, tr) })}</b><span className="line-clamp-2">{news.body || `${news.photo_count} photo${news.photo_count === 1 ? "" : "s"}`}</span></div> : null}
        {v.mats_total || v.tools_total || v.steps_total ? (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {v.mats_total ? <Count icon={Package} label={tr("Materials")} done={v.mats_got} total={v.mats_total} /> : null}
            {v.tools_total ? <Count icon={Wrench} label={tr("Tools")} done={v.tools_got} total={v.tools_total} /> : null}
            {v.steps_total ? <Count icon={ListChecks} label={tr("To do")} done={v.steps_done} total={v.steps_total} /> : null}
          </div>
        ) : null}
      </Link>
      <div className="flex gap-2 p-2">
        {v.location ? <a href={mapsTo(v.location)} target="_blank" rel="noreferrer" className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-lg border border-white/[0.14] text-[15px] font-semibold text-white"><Navigation size={17} /> {tr("Directions")}</a> : null}
        <Link href={href} className="flex min-h-[48px] flex-1 items-center justify-center gap-1 rounded-lg bg-brand text-[15px] font-semibold text-neutral-950">{tr("Open job")} <ChevronRight size={17} /></Link>
      </div>
    </Box>
  );
}
