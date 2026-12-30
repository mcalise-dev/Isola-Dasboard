"use client";
// v52 — what Mike is making per day vs. his target. Taps through to Money → My pay.
// v10 — first cell of Home's money strip instead of a card of its own; the full line is on My pay.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { withTimeout } from "@/lib/load";
import { loadPay, payRows, payTotals, overheadPerDay } from "@/lib/pay";
import { cn } from "@/lib/utils";
import { ChevronRight } from "lucide-react";

const f$ = (n: number) => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-US");

export default function PayHeadline() {
  const sb = useMemo(() => createClient(), []);
  const [v, setV] = useState<{ perDay: number | null; target: number; ohd: number; company: number; pct: number | null; days: number } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    withTimeout(loadPay(sb)).then(({ model, jobs, costs }) => {
      if (!live) return;
      const t = payTotals(payRows(model, jobs, costs));
      setV({ perDay: t.perDay, target: model.owner_day_target, ohd: overheadPerDay(model), company: t.company, pct: t.companyPct, days: t.days });
    }).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [sb]);

  const over = v?.perDay != null && v.perDay >= v.target;
  return (
    <Link href="/money/pay" title={v ? `Company kept ${f$(v.company)}${v.pct != null ? ` (${Math.round(v.pct * 100)}%)` : ""} over ${v.days} days, after ${f$(v.ohd)}/day overhead` : undefined}
      className="col-span-2 flex items-center gap-3 bg-card px-3.5 py-2.5 hover:bg-accent lg:col-span-1 lg:block lg:px-4 lg:py-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-neutral-400 lg:text-[13px]">You make per day</span>
        <span className="block truncate text-xs text-neutral-500 lg:hidden">{v ? `Target ${f$(v.target)}` : ""}</span>
      </span>
      <span className={cn("block text-xl font-semibold tabular-nums tracking-tight lg:mt-1 lg:text-2xl", !v || v.perDay == null ? "text-neutral-500" : over ? "text-emerald-300" : "text-amber-300")}>
        {v?.perDay != null ? f$(v.perDay) : failed || v ? "—" : "…"}
      </span>
      <span className="hidden truncate text-xs text-neutral-500 lg:mt-0.5 lg:block">{v ? `Target ${f$(v.target)}` : "\u00a0"}</span>
      <ChevronRight size={16} className="shrink-0 text-neutral-600 lg:hidden" />
    </Link>
  );
}
