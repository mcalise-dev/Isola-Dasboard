"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { locale, useT } from "@/lib/crewLang";
import { save, saved } from "@/lib/crewSaved";
import { Box, StopCard, Empty, H, NotLoaded, Title, iso, addDays, dayLabel, type Stop } from "@/components/field/shared";

// Crew schedule: the next two weeks, day by day. Days with the crew member on them are marked "You".
export default function FieldSchedule() {
  const { t } = useT();
  const supabase = useMemo(() => createClient(), []);
  const [stops, setStops] = useState<Stop[] | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);

  const [bad, setBad] = useState(false);
  const [at, setAt] = useState<number | null>(null); // showing the last copy from this phone

  function load() {
    const from = iso(new Date()), to = iso(addDays(new Date(), 14));
    supabase.rpc("crew_schedule", { p_from: from, p_to: to }).then(({ data, error }) => {
      if (error) {
        const old = saved<Stop[]>("schedule");
        if (old) { setStops(old.data.filter((s) => s.entry_date >= from)); setAt(old.at); } else setBad(true);
        return;
      }
      setBad(false); setAt(null); setStops((data as Stop[]) ?? []); save("schedule", data ?? []);
    });
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const shown = (stops ?? []).filter((s) => !onlyMine || s.mine);
  const days = Array.from(new Set(shown.map((s) => s.entry_date)));

  return (
    <div>
      <Title right={
        <div className="flex shrink-0 rounded-lg border border-border bg-neutral-950 p-0.5">
          {[{ v: false, l: "Everyone" }, { v: true, l: "Just me" }].map((o) => (
            <button key={o.l} onClick={() => setOnlyMine(o.v)} aria-pressed={onlyMine === o.v} className={`rounded-md px-3 min-h-[44px] text-[14px] font-semibold ${onlyMine === o.v ? "bg-brand text-neutral-950" : "text-neutral-300"}`}>{t(o.l)}</button>
          ))}
        </div>}>{t("Schedule")}</Title>
      {at ? <p role="status" className="mt-3 rounded-lg bg-amber-400/15 px-3 py-2 text-[14px] text-amber-200">{t("No signal. Saved at {n}.", { n: new Date(at).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" }) })}</p> : null}
      {bad ? <NotLoaded retry={load} /> : null}
      {stops === null && !bad ? <div className="mt-4 h-24 rounded-xl bg-neutral-900 animate-pulse" /> : null}
      {stops && !days.length ? <div className="mt-4"><Empty title={t(onlyMine ? "You're not on anything yet" : "Nothing scheduled")} sub={t("New days show up here as soon as Mike puts them on the calendar.")} /></div> : null}
      {days.map((d) => (
        <section key={d}>
          <H>{dayLabel(d)}</H>
          <Box>{shown.filter((s) => s.entry_date === d).map((s) => <StopCard key={s.entry_id} s={s} />)}</Box>
        </section>
      ))}
    </div>
  );
}
