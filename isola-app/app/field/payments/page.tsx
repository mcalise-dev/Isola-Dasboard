"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/crewLang";
import { noSignal } from "@/lib/crewSaved";
import { Box, Empty, Fold, H, NotLoaded, Rows, Title } from "@/components/field/shared";

// v6.7: a crew member's own pay — what they've been paid (checks/cash), the work those
// payments covered, and what's still owed. Only their own lines; no rates, no job prices.
type Data = {
  payments: { date: string; amount: number; method: string | null; reference: string | null }[];
  paid_total: number;
  paid_work: { job: string; date: string; amount: number }[];
  owed_total: number;
};
const usd = (n: number) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function FieldPayments() {
  const { t } = useT();
  const supabase = useMemo(() => createClient(), []);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState(false);

  const [bad, setBad] = useState(false);

  function load() {
    supabase.rpc("crew_my_payments").then(({ data, error }) => { setBad(noSignal(error)); setErr(!!error && !noSignal(error)); if (!error) setD(data as Data); });
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const row = "flex min-h-[52px] items-center gap-3 px-3.5 py-2";
  return (
    <div>
      <Title>{t("Payments")}</Title>
      {err ? <p className="mt-3 text-[15px] text-neutral-400">{t("Payments aren't available yet — check back soon.")}</p> : null}
      {bad ? <NotLoaded retry={load} /> : null}
      {!d && !err && !bad ? <div className="mt-3 h-16 rounded-xl skeleton" /> : null}
      {d ? (
        <>
          <div className="mt-3 grid grid-cols-2 divide-x divide-border overflow-hidden rounded-xl border border-border bg-card">
            <div className="px-3.5 py-2"><div className="text-[13px] text-neutral-400">{t("Still owed")}</div><div className="text-xl font-semibold tabular-nums text-amber-300">{usd(d.owed_total)}</div></div>
            <div className="px-3.5 py-2"><div className="text-[13px] text-neutral-400">{t("Paid to you")}</div><div className="text-xl font-semibold tabular-nums text-emerald-300">{usd(d.paid_total)}</div></div>
          </div>

          <H>{t("Payments received")}</H>
          {d.payments.length ? (
            <Rows items={d.payments} first={6} render={(p, i) => (
              <div key={i} className={row}>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold text-white">{p.date}</div>
                  <div className="truncate text-[13px] text-neutral-400">{[p.method, p.reference ? `#${p.reference}` : null].filter(Boolean).join(" ") || t("Payment")}</div>
                </div>
                <div className="shrink-0 text-[15px] font-semibold tabular-nums text-emerald-300">{usd(Number(p.amount))}</div>
              </div>
            )} />
          ) : <Empty title={t("No payments recorded yet")} />}

          <Box className="mt-3">
            <Fold title={t("Paid work")} hint={t(d.paid_work.length === 1 ? "{n} day" : "{n} days", { n: d.paid_work.length })}>
              {d.paid_work.length ? <div className="divide-y divide-border">{d.paid_work.map((w, i) => (
                <div key={i} className={row}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold text-white">{w.job}</div>
                    <div className="text-[13px] text-neutral-400">{w.date}</div>
                  </div>
                  <div className="shrink-0 text-[15px] font-semibold tabular-nums text-white">{usd(Number(w.amount))}</div>
                </div>
              ))}</div> : <p className="px-3.5 py-3 text-[14px] text-neutral-400">{t("Nothing marked paid yet")}</p>}
            </Fold>
          </Box>
          <p className="mt-4 text-[13px] text-neutral-400">{t("Something look wrong? Tell Mike.")}</p>
        </>
      ) : null}
    </div>
  );
}
