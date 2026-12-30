"use client";
import { Snowflake } from "lucide-react";
import { fmtDate } from "@/lib/format";

// SNOW on the THM tab: one card for the season, not a list of jobs (v100).
// Hours at $30 and the commissions Mike gives us. THM owes this to Isola.
// Mike's side only — never render it on a /field page.
export type SnowEntry = {
  id: string; entry_date: string; kind: "hours" | "commission";
  hours: number | null; rate: number | null; amount: number; note: string | null; settled_date: string | null;
};

const usd = (n: number) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n: number) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
const total = (list: SnowEntry[]) => list.reduce((a, e) => a + Number(e.amount), 0);

// A season runs July to June, so December and January land in the same one.
export const seasonStart = (iso: string) => {
  const [y, m] = iso.split("-").map(Number);
  return m >= 7 ? y : y - 1;
};

// What counts: everything THM hasn't paid yet, whichever season it's from.
export const snowOpenTotal = (list: SnowEntry[]) => total(list.filter((e) => !e.settled_date));

// The card is up November to April, and stays up while anything is still owed.
export const showSnow = (list: SnowEntry[], today: string) => {
  const m = Number(today.split("-")[1]);
  return m >= 11 || m <= 4 || list.some((e) => !e.settled_date);
};

export default function SnowCard({ entries, today }: { entries: SnowEntry[]; today: string }) {
  const start = seasonStart(today);
  const open = entries.filter((e) => !e.settled_date);
  const paid = total(entries.filter((e) => e.settled_date && seasonStart(e.entry_date) === start));
  const hours = open.filter((e) => e.kind === "hours");
  const comms = open.filter((e) => e.kind === "commission");
  const hrs = hours.reduce((a, e) => a + Number(e.hours || 0), 0);

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
      <div className="flex items-start gap-3 border-b border-white/10 px-4 py-3">
        <Snowflake size={18} className="mt-0.5 shrink-0 text-neutral-400" />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold text-white">SNOW</div>
          <div className="text-xs text-neutral-400">{start}–{String(start + 1).slice(2)} season · THM pays Isola</div>
        </div>
        <div className="shrink-0 text-base font-extrabold tabular-nums text-white">{usd(total(open))}</div>
      </div>
      <Group title="Hours" side={hours.length ? `${num(hrs)} hrs · ${usd(total(hours))}` : null} empty="No hours yet." list={hours}
        label={(e) => `${num(Number(e.hours))} ${Number(e.hours) === 1 ? "hr" : "hrs"} × $${num(Number(e.rate))}`} />
      <Group title="Commissions" side={comms.length ? usd(total(comms)) : null} empty="No commissions yet." list={comms}
        label={() => "Commission"} />
      <div className="flex items-center justify-between border-t border-white/10 px-4 py-2.5 text-sm">
        <span className="font-semibold text-neutral-300">THM owes Isola</span>
        <span className="font-extrabold tabular-nums text-white">{usd(total(open))}</span>
      </div>
      {paid > 0 ? <div className="border-t border-white/[0.06] px-4 py-2 text-xs text-neutral-500">{usd(paid)} already paid this season.</div> : null}
    </div>
  );
}

function Group({ title, side, empty, list, label }: {
  title: string; side: string | null; empty: string; list: SnowEntry[]; label: (e: SnowEntry) => string;
}) {
  return (
    <div className="border-t border-white/[0.06]">
      <div className="flex items-center justify-between px-4 pb-1 pt-3 text-[11px] font-bold uppercase tracking-widest text-neutral-400">
        <span>{title}</span>
        {side ? <span className="tabular-nums normal-case tracking-normal text-neutral-300">{side}</span> : null}
      </div>
      {list.length === 0 ? <div className="px-4 pb-3 text-sm text-neutral-500">{empty}</div> : (
        <div className="divide-y divide-white/[0.06]">
          {list.map((e) => (
            <div key={e.id} className="flex items-start gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-sm text-white">{label(e)}</div>
                <div className="text-xs text-neutral-400">{[fmtDate(e.entry_date), e.note].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="shrink-0 text-sm font-semibold tabular-nums text-white">{usd(Number(e.amount))}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
