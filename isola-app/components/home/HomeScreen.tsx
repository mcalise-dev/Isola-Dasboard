"use client";
// v10 (12/30/26): tighter. One strip for the money, five things that need you on a phone (eight on
// desktop) with the rest a tap away, and nothing shown twice.
// v4.6 Home: a one-line brief, the money at a glance, a "needs attention" list you can
// clear (Linear inbox), today on site, and the next 7 days on the right.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAttention, type AttnItem, type Level } from "@/lib/attention";
import { STATUS_META, PIPELINE, fmtDate, todayISO, revenueOf, jobLabel, daysSince } from "@/lib/format";
import { openNew } from "@/components/SearchPalette";
import PayHeadline from "@/components/home/PayHeadline";
import TodayCard from "@/components/home/TodayCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/bits";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Segmented } from "@/components/ui/tabs";
import { Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { typeOf, timeWindow, isOutside } from "@/lib/schedule";
import { Check, Clock, Navigation, Camera, UserPlus, ListChecks, Plus, ChevronRight, MoreVertical, X } from "lucide-react";

const DOT: Record<Level, string> = { high: "bg-red-400", mid: "bg-amber-400", low: "bg-neutral-500" };
const KIND_DOT: Record<string, string> = { work: "bg-brand", visit: "bg-emerald-400", task: "bg-neutral-500", start: "bg-brand", invoice: "bg-amber-400" };
const k$ = (n: number) => n >= 10000 ? `$${Math.round(n / 1000)}k` : `$${Math.round(n).toLocaleString()}`;

function useDismissed() {
  const [d, setD] = useState<Record<string, number>>({});
  useEffect(() => { try { const raw = JSON.parse(localStorage.getItem("isola.home.dismissed") || "{}"); const now = Date.now(); setD(Object.fromEntries(Object.entries(raw).filter(([, t]) => (t as number) > now)) as any); } catch {} }, []);
  const snooze = (id: string, days: number) => setD((cur) => { const n = { ...cur, [id]: Date.now() + days * 86400000 }; try { localStorage.setItem("isola.home.dismissed", JSON.stringify(n)); } catch {} return n; });
  const clear = () => { setD({}); try { localStorage.removeItem("isola.home.dismissed"); } catch {} };
  return { d, snooze, clear };
}

export default function HomeScreen() {
  const a = useAttention();
  const router = useRouter();
  const sb = useMemo(() => createClient(), []);
  const { d, snooze, clear } = useDismissed();
  const [filter, setFilter] = useState<"all" | "money" | "jobs" | "marketing">("all");
  // which money tile is open: tapping a tile lists what makes up its number
  const [tile, setTile] = useState<null | "owed" | "pipeline" | "booked" | "invoice">(null);
  const pick = (k: NonNullable<typeof tile>) => setTile((cur) => (cur === k ? null : k));
  const [showAll, setShowAll] = useState(false);
  const [weekOpen, setWeekOpen] = useState(false);
  const [today, setToday] = useState<any[] | null>(null);
  const t = todayISO();

  useEffect(() => {
    const go = () => sb.from("schedule_entries").select("id,label,job_id,assignee,assignees,sort,item_type,company,qty,start_time,end_time,status,jobs(id,job_name,customer,location)").eq("entry_date", t).neq("status", "cancelled").order("start_time", { nullsFirst: false }).order("sort").then(({ data }: any) => setToday(data ?? []));
    window.addEventListener("isola:changed", go);
    return () => window.removeEventListener("isola:changed", go);
  }, [sb, t]);
  useEffect(() => {
    sb.from("schedule_entries").select("id,label,job_id,assignee,assignees,sort,item_type,company,qty,start_time,end_time,status,jobs(id,job_name,customer,location)").eq("entry_date", t).neq("status", "cancelled").order("start_time", { nullsFirst: false }).order("sort").then(({ data }: any) => setToday(data ?? []));
  }, [sb, t]);

  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const dateLine = new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

  const group = (i: AttnItem) => i.kind.includes("invoice") || i.kind === "To invoice" || i.kind === "Receipts" ? "money"
    : i.kind.includes("Follow") || i.kind.includes("review") ? "marketing" : "jobs";
  const items = (a?.items ?? []).filter((i) => !d[i.id]).filter((i) => filter === "all" || group(i) === filter);
  const hidden = (a?.items ?? []).filter((i) => d[i.id]).length;

  // the one-line brief
  const brief = (() => {
    if (!a) return "";
    const parts: string[] = [];
    const overdueInv = a.items.filter((i) => i.kind === "Overdue invoice");
    if (overdueInv.length) parts.push(`${k$(overdueInv.reduce((s, i) => s + (i.amount ?? 0), 0))} overdue from ${overdueInv.length} invoice${overdueInv.length === 1 ? "" : "s"}`);
    const toInv = a.items.filter((i) => i.kind === "To invoice").length;
    if (toInv) parts.push(`${toInv} job${toInv === 1 ? "" : "s"} to invoice`);
    const stale = a.items.filter((i) => i.kind.startsWith("Proposal")).length;
    if (stale) parts.push(`${stale} proposal${stale === 1 ? "" : "s"} going stale`);
    const uns = a.badges.dispatch;
    if (uns) parts.push(`${uns} booked job${uns === 1 ? "" : "s"} not on the board`);
    const crew = today?.length ?? 0;
    const unconfirmed = (today ?? []).filter((e: any) => isOutside(e) && (e.status ?? "scheduled") === "scheduled").length;
    const lead = parts.length ? `${parts.slice(0, 3).join(", ")}.` : "Nothing urgent.";
    return `${lead} ${crew ? `${crew} thing${crew === 1 ? "" : "s"} on the schedule today${unconfirmed ? `, ${unconfirmed} not confirmed` : ""}.` : "Nothing on the board today."}`;
  })();

  const stops = (today ?? []).map((e: any) => e.jobs?.location).filter((x: string | undefined): x is string => !!x && x.trim().length > 2);
  const routeUrl = !stops.length ? null : stops.length === 1 ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stops[0])}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(stops[stops.length - 1])}&waypoints=${stops.slice(0, -1).map(encodeURIComponent).join("|")}&travelmode=driving`;

  // horizon grouped by day
  const days = useMemo(() => {
    const out: { date: string; evs: NonNullable<typeof a>["horizon"] }[] = [];
    (a?.horizon ?? []).forEach((e) => { const last = out[out.length - 1]; if (last && last.date === e.date) last.evs.push(e); else out.push({ date: e.date, evs: [e] }); });
    return out;
  }, [a]);

  // v10: Today's card already lists today's stops, and a job with a crew and a truck is one line, not two
  const week = useMemo(() => days.map((day) => {
    const evs: typeof day.evs = [];
    day.evs.forEach((e) => {
      if (day.date === t && e.kind === "work") return;
      const same = e.kind === "work" ? evs.find((x) => x.kind === "work" && x.href === e.href && x.title === e.title) : undefined;
      if (!same) evs.push({ ...e }); else if (e.sub.length > same.sub.length) same.sub = e.sub;
    });
    return { ...day, evs };
  }).filter((day) => day.evs.length), [days, t]);
  const cell = "min-w-0 bg-card px-3.5 py-2.5 text-left hover:bg-accent lg:px-4 lg:py-3";
  const tiles = a ? [
    { k: "owed" as const, label: "Owed to me", value: k$(a.money.totalAr), hint: a.money.overdue ? <span className="text-red-300">{k$(a.money.overdue)} overdue</span> : `${a.money.owedCount} job${a.money.owedCount === 1 ? "" : "s"} unpaid` },
    { k: "invoice" as const, label: "Ready to invoice", value: k$(a.money.toInvoice), warn: !!a.money.toInvoice, hint: a.badges.jobs ? `${a.badges.jobs} finished` : "All caught up" },
    { k: "pipeline" as const, label: "Waiting on approval", value: k$(a.money.pipeline), hint: `${a.counts.awaiting ?? 0} proposals out` },
    { k: "booked" as const, label: "Booked work", value: k$(a.money.booked), hint: `${(a.counts.booked ?? 0) + (a.counts.progress ?? 0)} jobs` },
  ] : null;
  const rowsShown = showAll ? items.slice(0, 25) : items.slice(0, 8);

  return (
    <div>
      <div className="mb-3 md:mb-5 md:flex md:items-end md:gap-8">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-xl font-semibold text-white md:text-2xl">{hello}, Mike</h1>
            <span className="truncate text-[13px] text-neutral-500">{dateLine}</span>
          </div>
          {a ? <p className="mt-0.5 text-[13px] leading-snug text-neutral-400 md:mt-1 md:text-sm">{brief}</p> : <div className="skeleton mt-1.5 h-4 w-full max-w-xl" />}
        </div>
        {/* phone: the round + button opens the same forms */}
        <div className="hidden shrink-0 items-center gap-1 lg:flex">
          <Button variant="ghost" size="sm" onClick={() => openNew("receipt")}><Camera size={15} /> Receipt</Button>
          <Button variant="ghost" size="sm" onClick={() => openNew("lead")}><UserPlus size={15} /> Lead</Button>
          <Button variant="ghost" size="sm" onClick={() => openNew("task")}><ListChecks size={15} /> Task</Button>
          <Button variant="ghost" size="sm" onClick={() => openNew("job")}><Plus size={15} /> Job</Button>
        </div>
      </div>

      {/* phone order: today, money, needs attention, week. Desktop: money across the top, attention left, day and week right. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_auto_1fr] lg:gap-6">
        <div className="min-w-0 lg:col-start-2 lg:row-start-2"><TodayCard today={today} routeUrl={routeUrl} /></div>

        <div className="min-w-0 lg:col-span-2 lg:col-start-1 lg:row-start-1">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-5">
            <PayHeadline />
            {tiles ? tiles.map((x) => (
              <button key={x.k} onClick={() => pick(x.k)} aria-expanded={tile === x.k} className={cn(cell, tile === x.k && "bg-accent shadow-[inset_0_-2px_0_var(--color-brand)]")}>
                <div className="truncate text-xs font-medium text-neutral-400 lg:text-[13px]">{x.label}</div>
                <div className="flex items-baseline gap-2 lg:mt-1 lg:block">
                  <span className={cn("text-lg font-semibold tabular-nums tracking-tight lg:text-2xl", x.warn ? "text-amber-300" : "text-white")}>{x.value}</span>
                  <span className="min-w-0 truncate text-xs text-neutral-500 lg:mt-0.5 lg:block">{x.hint}</span>
                </div>
              </button>
            )) : [0, 1, 2, 3].map((i) => <div key={i} className="h-[56px] bg-card p-3 lg:h-[92px]"><div className="skeleton h-full" /></div>)}
          </div>
          {a && tile ? <TileList kind={tile} a={a} onClose={() => setTile(null)} /> : null}
        </div>

        <section className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-2">
          <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 md:mb-2.5">
            <h2 className="text-[15px] font-semibold text-white md:text-[17px]">Needs attention {a ? <span className="ml-0.5 text-sm font-normal text-neutral-500">{items.length}</span> : null}</h2>
            <Segmented className={cn("ml-auto", !showAll && filter === "all" && "max-md:hidden")} value={filter} onChange={(v) => setFilter(v as typeof filter)}
              options={[{ value: "all", label: "All" }, { value: "money", label: "Money" }, { value: "jobs", label: "Jobs" }, { value: "marketing", label: "Marketing" }]} />
          </div>
          {!a ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-12" />)}</div>
            : !items.length ? <Empty icon={<Check size={26} />} title="All clear" body={hidden ? `${hidden} item${hidden === 1 ? "" : "s"} snoozed.` : "Nothing needs you right now."} action={hidden ? <Button variant="outline" size="sm" onClick={clear}>Show snoozed</Button> : undefined} />
            : (
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                {rowsShown.map((i, n) => (
                  <div key={i.id} className={cn("group flex items-center gap-3 border-b border-border pl-3.5 pr-1 last:border-0 hover:bg-white/[0.03] md:px-4", !showAll && n >= 5 && "max-md:hidden")}>
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT[i.level])} />
                    <Link href={i.href} className="min-w-0 flex-1 py-2 md:py-2.5">
                      <div className="truncate text-sm font-medium text-white">{i.title}</div>
                      <div className="truncate text-xs text-neutral-500">{i.kind} · {i.sub}</div>
                    </Link>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><button aria-label={`Snooze ${i.title}`} className="flex h-10 w-9 shrink-0 items-center justify-center rounded-md text-neutral-500 md:hidden"><MoreVertical size={16} /></button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => snooze(i.id, 1)}><Clock size={15} /> Snooze until tomorrow</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => snooze(i.id, 7)}><Check size={15} /> Hide for a week</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <div className="hidden shrink-0 items-center gap-0.5 md:flex md:opacity-0 md:focus-within:opacity-100 md:group-hover:opacity-100">
                      <Tip label="Snooze until tomorrow"><button onClick={() => snooze(i.id, 1)} className="rounded-md p-2 text-neutral-500 hover:bg-accent hover:text-white" aria-label="Snooze"><Clock size={16} /></button></Tip>
                      <Tip label="Hide for a week"><button onClick={() => snooze(i.id, 7)} className="rounded-md p-2 text-neutral-500 hover:bg-accent hover:text-white" aria-label="Hide for a week"><Check size={16} /></button></Tip>
                    </div>
                    <ChevronRight size={16} className="hidden shrink-0 text-neutral-600 md:block" />
                  </div>
                ))}
                {showAll && items.length > 25 ? <div className="px-4 py-2.5 text-xs text-neutral-500">+ {items.length - 25} more</div> : null}
                {items.length > 5 ? (
                  <button onClick={() => setShowAll(!showAll)} className={cn("flex min-h-[42px] w-full items-center justify-center border-t border-border text-[13px] font-semibold text-neutral-300 hover:text-white", items.length <= 8 && "md:hidden")}>
                    {showAll ? "Show fewer" : `Show all ${items.length}`}
                  </button>
                ) : null}
              </div>
            )}
          {hidden && items.length ? <button onClick={clear} className="mt-2 text-xs text-neutral-500 hover:text-white">{hidden} snoozed · show</button> : null}
          {/* phone: the Pipeline button at the bottom opens these same stages */}
          <Card className="mt-6 hidden p-4 md:block">
            <div className="mb-2 flex items-center"><h2 className="text-[15px] font-semibold text-white">Pipeline</h2><Link href="/" className="ml-auto text-xs font-semibold text-neutral-400 hover:text-white">All jobs</Link></div>
            <div className="grid grid-cols-2 gap-x-8">
            {PIPELINE.map((s) => {
              const n = a?.counts[s] ?? 0;
              const max = Math.max(1, ...PIPELINE.map((x) => a?.counts[x] ?? 0));
              return (
                <Link key={s} href={`/?stage=${s}`} className="grid grid-cols-[104px_1fr_24px] items-center gap-2 py-1 text-[13px] hover:opacity-80">
                  <span className="truncate text-neutral-400">{STATUS_META[s].label}</span>
                  <span className="h-1 overflow-hidden rounded-full bg-white/[0.06]"><span className={cn("block h-full rounded-full", s === "complete" ? "bg-emerald-400" : "bg-brand/80")} style={{ width: `${(n / max) * 100}%` }} /></span>
                  <span className="text-right font-semibold tabular-nums text-white">{n}</span>
                </Link>
              );
            })}
            </div>
          </Card>
        </section>

        <aside className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-3">
          <Card className="px-3.5 py-3 md:p-4">
            <div className="mb-1 flex items-center"><h2 className="text-[15px] font-semibold text-white">Next 7 days</h2>
              <Link href="/schedule" className="ml-auto py-1 text-xs font-semibold text-neutral-400 hover:text-white">Calendar</Link></div>
            {!a ? <div className="space-y-2"><div className="skeleton h-10" /><div className="skeleton h-10" /></div>
              : !week.length ? <p className="py-2 text-sm text-neutral-500">Nothing else scheduled this week.</p>
              : week.map((day, n) => (
                <div key={day.date} className={cn("grid grid-cols-[52px_1fr] gap-2 border-t border-white/[0.06] py-2 first-of-type:border-0", !weekOpen && n >= 2 && "max-md:hidden")}>
                  <div><div className={cn("text-[13px] font-semibold", day.date === t ? "text-white" : "text-neutral-300")}>{day.date === t ? "Today" : new Date(day.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" })}</div>
                    <div className="text-xs text-neutral-500">{new Date(day.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</div></div>
                  <div className="min-w-0 space-y-1">
                    {day.evs.map((e) => (
                      <Link key={e.id} href={e.href} className="flex items-start gap-2 hover:opacity-80">
                        <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", KIND_DOT[e.kind])} />
                        <span className="min-w-0"><span className="block truncate text-[13px] font-medium text-neutral-100">{e.title}</span>{e.sub ? <span className="block truncate text-xs text-neutral-500">{e.sub}</span> : null}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            {week.length > 2 ? <button onClick={() => setWeekOpen(!weekOpen)} className="flex min-h-[40px] w-full items-center justify-center border-t border-white/[0.06] text-[13px] font-semibold text-neutral-300 md:hidden">{weekOpen ? "Show less" : `Show ${week.length - 2} more day${week.length === 3 ? "" : "s"}`}</button> : null}
          </Card>
        </aside>
      </div>
    </div>
  );
}

// ---------------- what's behind each money tile ----------------
const money$ = (n: number) => "$" + Math.round(n).toLocaleString();
function TileList({ kind, a, onClose }: { kind: "owed" | "pipeline" | "booked" | "invoice"; a: NonNullable<ReturnType<typeof useAttention>>; onClose: () => void }) {
  type Row = { key: string; title: string; sub: string; amount: number; href: string; tone?: "bad" | "warn" };
  const jobs = a.jobs;
  let title = ""; let rows: Row[] = []; let all = { href: "/", label: "All jobs" };
  if (kind === "owed") {
    title = "Owed to me — work done, not paid yet";
    all = { href: "/money", label: "Money tab" };
    rows = a.owed.map((r) => {
      const j = r.job;
      const parts = [
        j.status === "progress" ? "In progress" : j.invoiced_date ? `Invoiced ${fmtDate(j.invoiced_date).replace(/^\w+, /, "")}` : "Finished, not invoiced",
        j.billing_type === "tm" ? "T&M billed to date" : null,
        r.paid > 0 ? `${money$(r.billed)} less ${money$(r.paid)} paid` : null,
        r.overdueDays > 0 ? `${r.overdueDays} days overdue` : null,
      ].filter(Boolean);
      return { key: j.id, title: jobLabel(j), sub: parts.join(" · "), amount: r.owed, href: `/jobs/${j.id}?tab=money`, tone: r.overdueDays > 30 ? "bad" : r.overdueDays > 0 ? "warn" : undefined } as Row;
    });
  } else {
    const pickJobs = kind === "pipeline" ? jobs.filter((x) => x.status === "awaiting")
      : kind === "booked" ? jobs.filter((x) => x.status === "booked" || x.status === "progress")
      : jobs.filter((x) => x.status === "complete" && !x.invoiced_date && !x.paid_date);
    title = kind === "pipeline" ? "Waiting on approval — proposals out" : kind === "booked" ? "Booked work — booked or running" : "Ready to invoice — finished, not invoiced";
    if (kind === "pipeline") all = { href: "/proposals", label: "Proposals" };
    rows = pickJobs.map((j) => {
      const d = kind === "pipeline" && j.quoted_date ? daysSince(j.quoted_date) : null;
      const sub = kind === "pipeline" ? (j.quoted_date ? `Sent ${fmtDate(j.quoted_date).replace(/^\w+, /, "")} · ${d} days out` : "Sent, no date")
        : kind === "booked" ? `${STATUS_META[j.status]?.label ?? j.status}${j.start_date ? " · starts " + fmtDate(j.start_date).replace(/^\w+, /, "") : ""}`
        : `Finished ${j.completed_date ? fmtDate(j.completed_date).replace(/^\w+, /, "") : ""}`;
      return { key: j.id, title: jobLabel(j), sub, amount: revenueOf(j), href: `/jobs/${j.id}`, tone: d != null && d > 30 ? "bad" : d != null && d > 14 ? "warn" : undefined } as Row;
    }).sort((x, y) => y.amount - x.amount);
  }
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return (
    <Card className="mt-2 px-3.5 py-3 md:mt-3 md:p-4">
      <div className="mb-2 flex items-center gap-2">
        <h3 className="text-[15px] font-semibold text-white">{title}</h3>
        <span className="text-sm tabular-nums text-neutral-400">{rows.length} · {money$(total)}</span>
        <Link href={all.href} className="ml-auto text-xs font-semibold text-neutral-500 hover:text-white">{all.label}</Link>
        <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-neutral-500 hover:bg-white/5 hover:text-white"><X size={16} /></button>
      </div>
      {rows.length ? (
        <div className="divide-y divide-white/[0.06]">
          {rows.map((r) => (
            <Link key={r.key} href={r.href} className="flex items-center gap-3 py-2.5 hover:opacity-80">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-white">{r.title}</span>
                <span className={cn("block truncate text-xs", r.tone === "bad" ? "text-red-300" : r.tone === "warn" ? "text-amber-300" : "text-neutral-500")}>{r.sub}</span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-white">{money$(r.amount)}</span>
              <ChevronRight size={15} className="shrink-0 text-neutral-600" />
            </Link>
          ))}
        </div>
      ) : <p className="text-sm text-neutral-500">Nothing here right now.</p>}
      {kind === "owed" ? <p className="mt-2 text-xs text-neutral-500">From your jobs in the app: price (or T&M billed to date) minus payments recorded. Mark a job paid and it drops off.</p> : null}
    </Card>
  );
}
