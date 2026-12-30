"use client";
// v8.4: the field-day card at the top of Home — the job(s) you're on today, who and what is
// coming and when, your clock, and one-tap logging into that job. Money and pipeline sit below.
import Link from "next/link";
import { Camera, Check, HardHat, Navigation, NotebookPen, Receipt } from "lucide-react";
import MyClock from "@/components/MyClock";
import { typeOf, timeWindow, isOutside } from "@/lib/schedule";
import { cn } from "@/lib/utils";

const capture = (mode: string) => window.dispatchEvent(new CustomEvent("isola:quickadd", { detail: mode }));

export default function TodayCard({ today, routeUrl }: { today: any[] | null; routeUrl: string | null }) {
  if (today === null) return <div className="skeleton h-40 rounded-xl" />;
  if (!today.length) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-white/10 px-3.5 py-3 text-sm text-neutral-400">
        Nothing on the board today.
        <Link href="/dispatch" className="ml-auto font-semibold text-neutral-300 hover:text-white">Plan the week</Link>
      </div>
    );
  }

  // group today's entries by job; entries with no job sit in their own group
  const groups: { job: any; id: string; items: any[] }[] = [];
  for (const e of today) {
    const id = e.job_id ?? "none";
    const g = groups.find((x) => x.id === id);
    if (g) g.items.push(e); else groups.push({ id, job: e.jobs, items: [e] });
  }
  const main = groups[0];

  return (
    <section className="overflow-hidden rounded-xl border border-brand/40 bg-card">
      <div className="flex items-center gap-2 border-b border-border py-1 pl-3.5 pr-1.5">
        <h2 className="text-[15px] font-semibold text-white">Today</h2>
        <span className="text-xs text-neutral-500">{groups.length === 1 ? "1 stop" : `${groups.length} stops`}</span>
        {routeUrl ? (
          <a href={routeUrl} target="_blank" rel="noreferrer" className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-neutral-300 hover:bg-white/[0.06]">
            <Navigation size={14} /> Directions
          </a>
        ) : null}
      </div>

      {groups.map((g) => (
        <div key={g.id} className="border-b border-border px-3.5 py-2.5 last:border-0">
          {g.job ? (
            <Link href={`/jobs/${g.job.id}`} className="block">
              <div className="truncate text-[15px] font-semibold text-white">{g.job.job_name || g.job.customer}</div>
              {g.job.location ? <div className="truncate text-xs text-neutral-500">{g.job.location}</div> : null}
            </Link>
          ) : <div className="text-[15px] font-semibold text-neutral-300">Not tied to a job</div>}
          <ul className="mt-1.5 space-y-1">
            {g.items.map((e: any) => {
              const ty = typeOf(e);
              const Icon = ty.icon;
              const st = e.status ?? "scheduled";
              const who = isOutside(e) ? [e.company || ty.label, e.qty].filter(Boolean).join(" · ")
                : [e.label && e.label !== ty.label ? e.label : null, (e.assignees?.length ? e.assignees.join(", ") : e.assignee)].filter(Boolean).join(" · ");
              return (
                <li key={e.id} className={cn("flex items-center gap-2 text-[13px]", st === "done" && "opacity-60")}>
                  <Icon size={15} className={cn("shrink-0", ty.tint)} />
                  <span className="min-w-[38px] shrink-0 tabular-nums text-neutral-400">{e.start_time ? timeWindow(e) : "Any"}</span>
                  <span className="min-w-0 flex-1 truncate text-neutral-200">{who || ty.label}</span>
                  {st === "confirmed" ? <Check size={15} className="shrink-0 text-emerald-300" aria-label="Confirmed" />
                    : isOutside(e) && st === "scheduled" ? <span className="shrink-0 text-xs font-semibold text-amber-300">unconfirmed</span> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <div className="space-y-2.5 border-t border-border bg-white/[0.02] px-3.5 py-3">
        <div className="min-w-0">
          {/* more than one stop today: say which one the clock is for */}
          {main.job && groups.length > 1 ? <div className="mb-1.5 truncate text-xs text-neutral-400">My time on <span className="font-semibold text-neutral-200">{main.job.job_name || main.job.customer}</span></div> : null}
          <MyClock jobId={main.job?.id} compact slim />
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { m: "photo", label: "Photo", icon: Camera },
            { m: "receipt", label: "Receipt", icon: Receipt },
            { m: "labor", label: "Labor", icon: HardHat },
            { m: "note", label: "Note", icon: NotebookPen },
          ].map(({ m, label, icon: I }) => (
            <button key={m} type="button" onClick={() => capture(m)}
              className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-lg border border-white/[0.1] px-1 text-xs font-medium text-neutral-200 hover:border-white/25 hover:text-white">
              <I size={17} /> {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
