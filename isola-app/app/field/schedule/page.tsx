"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/crewLang";
import { Box, StopCard, Empty, H, Title, iso, addDays, dayLabel, type Stop } from "@/components/field/shared";

// Crew schedule: the next two weeks, day by day. Days with the crew member on them are marked "You".
export default function FieldSchedule() {
  const { t } = useT();
  const supabase = useMemo(() => createClient(), []);
  const [stops, setStops] = useState<Stop[] | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);

  useEffect(() => {
    const from = iso(new Date()), to = iso(addDays(new Date(), 14));
    supabase.rpc("crew_schedule", { p_from: from, p_to: to }).then(({ data }) => setStops((data as Stop[]) ?? []));
  }, []);

  const shown = (stops ?? []).filter((s) => !onlyMine || s.mine);
  const days = Array.from(new Set(shown.map((s) => s.entry_date)));

  return (
    <div>
      <Title right={
        <div className="flex shrink-0 rounded-lg border border-border bg-neutral-950 p-0.5">
          {[{ v: false, l: "Everyone" }, { v: true, l: "Just me" }].map((o) => (
            <button key={o.l} onClick={() => setOnlyMine(o.v)} aria-pressed={onlyMine === o.v} className={`rounded-md px-3 min-h-[44px] text-[14px] font-semibold ${onlyMine === o.v ? "bg-brand text-neutral-950" : "text-neutral-300"}`}>{t(o.l)}</button>
          ))}
        </div>}>{t("Next two weeks")}</Title>
      {stops === null ? <div className="mt-4 h-24 rounded-xl bg-neutral-900 animate-pulse" /> : null}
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
