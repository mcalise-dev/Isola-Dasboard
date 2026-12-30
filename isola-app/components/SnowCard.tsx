"use client";
import { useMemo, useState } from "react";
import { Pencil, Snowflake } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fmtDate } from "@/lib/format";
import { withTimeout } from "@/lib/load";
import { Button } from "@/components/ui/button";
import MoneyInput from "@/components/MoneyInput";
import { showError, showToast } from "@/components/Toaster";

// SNOW on the THM tab: one card for the season, not a list of jobs (v106).
// Inside it, each named storm has Mike's hours and one commission he types in himself (v112). THM owes this to Isola.
// Mike's side only — never render it on a /field page.
export type SnowEntry = {
  id: string; event: string; entry_date: string; kind: "hours" | "commission";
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

type Storm = { key: string; name: string; date: string; hours: SnowEntry[]; commission: SnowEntry | null };

// One block per named storm, newest first. The same name next season is a different storm.
export function stormsOf(list: SnowEntry[]): Storm[] {
  const m = new Map<string, Storm>();
  for (const e of [...list].sort((a, b) => a.entry_date.localeCompare(b.entry_date))) {
    const key = seasonStart(e.entry_date) + "|" + e.event;
    const s = m.get(key) ?? { key, name: e.event, date: e.entry_date, hours: [], commission: null };
    if (e.kind === "commission") s.commission = e; else s.hours.push(e);
    m.set(key, s);
  }
  return [...m.values()].sort((a, b) => b.date.localeCompare(a.date) || b.name.localeCompare(a.name, undefined, { numeric: true }));
}
const linesOf = (s: Storm) => (s.commission ? [...s.hours, s.commission] : s.hours);

export default function SnowCard({ entries, today, onChange }: {
  entries: SnowEntry[]; today: string; onChange: (update: (list: SnowEntry[]) => SnowEntry[]) => void;
}) {
  const start = seasonStart(today);
  const open = entries.filter((e) => !e.settled_date);
  const paid = total(entries.filter((e) => e.settled_date && seasonStart(e.entry_date) === start));
  // A storm THM has paid in full drops off. It stays while its commission is still to come.
  const storms = stormsOf(entries).filter((s) =>
    linesOf(s).some((e) => !e.settled_date) || (!s.commission && seasonStart(s.date) === start));

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
      <div className="flex items-start gap-3 px-4 py-3">
        <Snowflake size={18} className="mt-0.5 shrink-0 text-neutral-400" />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold text-white">SNOW</div>
          <div className="text-xs text-neutral-400">{start}–{String(start + 1).slice(2)} season · THM pays Isola</div>
        </div>
        <div className="shrink-0 text-base font-extrabold tabular-nums text-white">{usd(total(open))}</div>
      </div>
      {storms.length === 0 ? <div className="border-t border-white/10 px-4 py-3 text-sm text-neutral-500">No storms yet.</div>
        : storms.map((s) => <StormBlock key={s.key} s={s} onChange={onChange} />)}
      <div className="flex items-center justify-between border-t border-white/10 px-4 py-2.5 text-sm">
        <span className="font-semibold text-neutral-300">THM owes Isola</span>
        <span className="font-extrabold tabular-nums text-white">{usd(total(open))}</span>
      </div>
      {paid > 0 ? <div className="border-t border-white/[0.06] px-4 py-2 text-xs text-neutral-500">{usd(paid)} already paid this season.</div> : null}
    </div>
  );
}

function StormBlock({ s, onChange }: { s: Storm; onChange: (update: (list: SnowEntry[]) => SnowEntry[]) => void }) {
  return (
    <section aria-label={s.name} className="border-t border-white/10">
      <div className="flex items-baseline justify-between gap-3 px-4 pb-1 pt-3">
        <h3 className="min-w-0 text-sm font-bold text-white">{s.name}</h3>
        <span className="shrink-0 text-sm font-bold tabular-nums text-white">{usd(total(linesOf(s).filter((e) => !e.settled_date)))}</span>
      </div>
      {s.hours.map((e) => (
        <div key={e.id} className="flex items-start gap-3 px-4 py-2">
          <div className="min-w-0 flex-1">
            <div className="text-sm text-neutral-200">{num(Number(e.hours))} {Number(e.hours) === 1 ? "hr" : "hrs"} × ${num(Number(e.rate))}</div>
            <div className="text-xs text-neutral-400">{[fmtDate(e.entry_date), e.note, e.settled_date ? "paid" : null].filter(Boolean).join(" · ")}</div>
          </div>
          <div className="shrink-0 text-sm tabular-nums text-neutral-200">{usd(Number(e.amount))}</div>
        </div>
      ))}
      <CommissionRow s={s} onChange={onChange} />
    </section>
  );
}

const field = "h-10 w-full rounded-lg border border-input bg-neutral-950 px-3 text-base tabular-nums text-neutral-100 placeholder:text-sm placeholder:text-neutral-500 focus:border-white/30 focus:outline-none focus:ring-2 focus:ring-white/40";

// Mike types this in when he knows it, and can change it later. Emptying it puts it back to not entered.
function CommissionRow({ s, onChange }: { s: Storm; onChange: (update: (list: SnowEntry[]) => SnowEntry[]) => void }) {
  const sb = useMemo(() => createClient(), []);
  const c = s.commission;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const typing = !c || editing;

  async function save() {
    const raw = text.trim();
    const value = Math.round(Number(raw) * 100) / 100;
    if (!raw && !c) return showError("Type the commission first.");
    if (raw && (!Number.isFinite(value) || value < 0 || value >= 1e9)) return showError("That commission isn't a dollar amount.");
    setBusy(true);
    try {
      const t = sb.from("thm_snow_entries");
      // The id is made here so a commission saved with no signal can still be changed before it's sent.
      const row: SnowEntry = c ? { ...c, amount: value }
        : { id: crypto.randomUUID(), event: s.name, entry_date: s.date, kind: "commission", hours: null, rate: null, amount: value, note: null, settled_date: null };
      const { error } = await withTimeout(
        !raw ? t.delete().eq("id", c!.id)
          : c ? t.update({ commission: value }).eq("id", c.id)
          : t.insert({ id: row.id, event: row.event, entry_date: row.entry_date, kind: row.kind, commission: value }));
      if (error) {
        return showError(error.code === "23505" ? `${s.name} already has a commission. Refresh to see it.` : "Couldn't save the commission: " + error.message);
      }
      onChange((list) => !raw ? list.filter((e) => e.id !== c!.id) : c ? list.map((e) => (e.id === c.id ? row : e)) : [...list, row]);
      setEditing(false); setText("");
      showToast(raw ? `${s.name} commission saved` : `${s.name} commission cleared`);
    } catch (e: any) {
      showError(e?.message === "timeout" ? "No response. Refresh to see if it saved." : "Couldn't save the commission: " + (e?.message ?? e));
    } finally { setBusy(false); }
  }

  if (!typing) {
    return (
      <div className="flex items-center gap-3 px-4 pb-3 pt-1">
        <div className="min-w-0 flex-1 text-sm text-neutral-200">Commission{c.settled_date ? <span className="text-xs text-neutral-400"> · paid</span> : null}</div>
        {c.settled_date ? null : (
          <Button size="sm" variant="ghost" className="h-10" aria-label={`Change ${s.name} commission`}
            onClick={() => { setText(Number(c.amount).toFixed(2).replace(".00", "")); setEditing(true); }}><Pencil size={14} /> Change</Button>
        )}
        <div className="shrink-0 text-sm tabular-nums text-neutral-200">{usd(Number(c.amount))}</div>
      </div>
    );
  }
  return (
    <form className="px-4 pb-3 pt-1" onSubmit={(e) => { e.preventDefault(); if (!busy) save(); }}>
      <div className="mb-1 text-sm text-neutral-200">Commission</div>
      <div className="flex items-center gap-2" role="group" aria-label={`${s.name} commission`}>
        <div className="min-w-0 flex-1"><MoneyInput value={text} onChange={setText} placeholder="Not entered yet" autoFocus={editing} className={field} /></div>
        {editing ? <Button type="button" variant="ghost" disabled={busy} onClick={() => { setEditing(false); setText(""); }}>Cancel</Button> : null}
        <Button type="submit" variant="outline" disabled={busy || (!c && !text.trim())}>{busy ? "Saving…" : "Save"}</Button>
      </div>
    </form>
  );
}
