"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fmtDate } from "@/lib/format";

/* v96 Public portal (no login) for a job partner (Nature's Frontier…).
   One link that lists the jobs Isola and the partner are doing together, under both logos.
   The public_partner_portal RPC returns only title, address, scope (money stripped), status
   and work dates: no prices, costs, split, commissions, notes or other customers. */

type Job = {
  job_name: string; location: string | null; scope: string | null; phase: string;
  start_date: string | null; completed_date: string | null; next_days: string[];
};

const short = (d: string) => fmtDate(d).replace(/^\w+, /, "");
const phaseCls: Record<string, string> = {
  "In progress": "bg-emerald-100 text-emerald-800",
  Scheduled: "bg-sky-100 text-sky-800",
  "Awaiting approval": "bg-amber-100 text-amber-800",
  Complete: "bg-neutral-200 text-neutral-700",
};

export default function PartnerPortal({ token }: { token: string }) {
  const sb = useMemo(() => createClient(), []);
  const [data, setData] = useState<{ partner: string; short: string | null; logo: string | null; jobs: Job[] } | null>(null);
  const [dead, setDead] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await sb.rpc("public_partner_portal", { p_token: token });
      if (error || !(data as any)?.ok) return setDead(true);
      setData(data as any);
    })();
  }, [sb, token]);

  return (
    <div className="min-h-screen bg-neutral-100 text-neutral-900">
      <div className="border-b-4 border-brand bg-white px-5 py-5">
        <div className="mx-auto max-w-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={data?.logo || "/nf-isola.png"} alt={`Isola Excavation & Design × ${data?.partner ?? "partner"}`} className="mx-auto h-auto w-full max-w-[360px]" />
        </div>
      </div>

      <div className="mx-auto max-w-xl space-y-4 px-4 py-6">
        {dead ? (
          <div className="rounded-xl bg-white p-6 text-sm font-semibold text-neutral-700 shadow-sm">This link isn't working. Call Mike at 508-933-2661.</div>
        ) : !data ? (
          <div className="rounded-xl bg-white p-6 text-sm text-neutral-500 shadow-sm">Loading…</div>
        ) : (
          <>
            <div>
              {/* name Mike gave it (11/30): "Isola Nature's Frontier job dashboard" */}
              <h1 className="text-xl font-bold">Isola {data.short || data.partner} Job Dashboard</h1>
            </div>
            {data.jobs.length === 0 ? (
              <div className="rounded-xl bg-white p-6 text-sm text-neutral-700 shadow-sm">No open jobs right now.</div>
            ) : data.jobs.map((j, i) => (
              <div key={i} className="space-y-2 rounded-xl bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold">{j.job_name}</div>
                    {j.location ? <div className="text-sm text-neutral-600">{j.location}</div> : null}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${phaseCls[j.phase] ?? "bg-neutral-200 text-neutral-700"}`}>{j.phase}</span>
                </div>
                {j.scope ? <p className="whitespace-pre-line text-sm text-neutral-700">{j.scope}</p> : null}
                <div className="text-xs text-neutral-500">
                  {j.completed_date ? `Finished ${short(j.completed_date)}`
                    : j.next_days?.length ? `On site: ${j.next_days.map(short).join(", ")}`
                    : j.start_date ? `Start ${short(j.start_date)}`
                    : "Dates to be set"}
                </div>
              </div>
            ))}
          </>
        )}
        <div className="text-center text-xs text-neutral-500">Questions? Call Mike at 508-933-2661</div>
      </div>
    </div>
  );
}
