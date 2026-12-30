"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { locale, useT } from "@/lib/crewLang";
import { Empty, H, NotLoaded, Rows, Title, iso, addDays } from "@/components/field/shared";
import CrewClockCard from "@/components/field/CrewClockCard";

// A crew member's own clock punches, plus their balance owed (job, date, amount — no rates).
type Punch = { id: string; job_name: string | null; clock_in: string; clock_out: string | null; hours: number };

const usd = (n: number) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function weekStart(d: Date) { const x = new Date(d); const dow = (x.getDay() + 6) % 7; x.setDate(x.getDate() - dow); return x; } // Monday

export default function FieldHours() {
  const { t: tr } = useT();
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<Punch[] | null>(null);
  const [owed, setOwed] = useState<{ items: { job: string; date: string; amount: number }[]; total: number } | null>(null);
  const [bad, setBad] = useState(false);
  const thisMon = weekStart(new Date());
  const lastMon = addDays(thisMon, -7);

  function reload() {
    supabase.rpc("crew_hours", { p_from: iso(lastMon), p_to: iso(new Date()) }).then(({ data, error }) => { setBad(!!error); if (!error) setRows((data as Punch[]) ?? []); });
    supabase.rpc("crew_balance_owed").then(({ data, error }) => { if (!error) setOwed((data as any) ?? null); });
  }
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, []);

  const t = (s: string) => new Date(s).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" });
  const d = (s: string) => new Date(s).toLocaleDateString(locale(), { weekday: "short", month: "short", day: "numeric" });
  const inWeek = (p: Punch, mon: Date) => { const c = new Date(p.clock_in); return c >= mon && c < addDays(mon, 7); };
  const weeks = [{ label: "This week", mon: thisMon }, { label: "Last week", mon: lastMon }];

  const weekHrs = (mon: Date) => (rows ?? []).filter((p) => inWeek(p, mon)).reduce((a, p) => a + Number(p.hours || 0), 0);
  const row = "flex min-h-[52px] items-center gap-3 px-3.5 py-2";
  return (
    <div>
      <Title>{tr("My hours")}</Title>
      <CrewClockCard onChange={reload} />
      {bad ? <NotLoaded retry={reload} /> : null}
      {rows === null ? bad ? null : <div className="mt-3 h-16 rounded-xl skeleton" /> : (
        <div className={`mt-3 grid ${owed ? "grid-cols-2" : "grid-cols-1"} divide-x divide-border overflow-hidden rounded-xl border border-border bg-card`}>
          <div className="px-3.5 py-2"><div className="text-[13px] text-neutral-400">{tr("This week")}</div><div className="text-xl font-semibold tabular-nums text-white">{tr("{n} hrs", { n: weekHrs(thisMon).toFixed(1) })}</div></div>
          {owed ? <div className="px-3.5 py-2"><div className="text-[13px] text-neutral-400">{tr("Balance owed")}</div><div className="text-xl font-semibold tabular-nums text-amber-300">{usd(owed.total)}</div></div> : null}
        </div>
      )}
      {rows && weeks.map((w) => {
        const list = rows.filter((p) => inWeek(p, w.mon));
        return (
          <section key={w.label}>
            <H right={<span className="text-[15px] font-semibold tabular-nums text-white">{tr("{n} hrs", { n: weekHrs(w.mon).toFixed(1) })}</span>}>
              {tr(w.label)} <span className="text-[13px] font-normal text-neutral-400">{tr("from {n}", { n: w.mon.toLocaleDateString(locale(), { month: "short", day: "numeric" }) })}</span>
            </H>
            {list.length ? (
              <Rows items={list} first={6} render={(p) => (
                <div key={p.id} className={row}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold text-white">{p.job_name || tr("No job")}</div>
                    <div className="text-[13px] text-neutral-400">{d(p.clock_in)} · {t(p.clock_in)} – {p.clock_out ? t(p.clock_out) : <span className="font-semibold text-emerald-300">{tr("on the clock")}</span>}</div>
                  </div>
                  <div className="shrink-0 text-[15px] font-semibold tabular-nums text-white">{Number(p.hours).toFixed(2)}</div>
                </div>
              )} />
            ) : <Empty title={tr("No hours logged")} />}
          </section>
        );
      })}
      {owed ? (
        <section>
          <H right={<span className="text-[15px] font-semibold tabular-nums text-white">{usd(owed.total)}</span>}>{tr("Balance owed")}</H>
          {owed.items.length ? (
            <Rows items={owed.items} render={(it, i) => (
              <div key={i} className={row}>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold text-white">{it.job}</div>
                  <div className="text-[13px] text-neutral-400">{it.date}</div>
                </div>
                <div className="shrink-0 text-[15px] font-semibold tabular-nums text-white">{usd(Number(it.amount))}</div>
              </div>
            )} />
          ) : <Empty title={tr("You're paid up")} />}
        </section>
      ) : null}
      <p className="mt-4 text-[13px] text-neutral-400">{tr("Something look wrong? Tell Mike — he can fix a punch from his side.")}</p>
    </div>
  );
}
