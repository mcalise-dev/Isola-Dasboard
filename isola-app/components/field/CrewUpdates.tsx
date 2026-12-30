"use client";
// v107: what Mike posted to the crew on this job (crew_update_feed). Shows nothing until that's switched on.
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { locale, useT } from "@/lib/crewLang";
import { save, saved } from "@/lib/crewSaved";

export type CrewUpdate = { id: string; job_id: string; body: string; created_at: string; photo_count: number; photos: string[] };
export const agoText = (iso: string, tr: (en: string) => string) => {
  const d = new Date(iso), n = new Date(), y = new Date(n.getTime() - 86400000);
  const t = d.toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === n.toDateString() ? `${tr("today")}, ${t}` : d.toDateString() === y.toDateString() ? `${tr("yesterday")}, ${t}` : d.toLocaleDateString(locale(), { weekday: "short", month: "short", day: "numeric" });
};

export default function CrewUpdates({ jobId, onPhoto }: { jobId: string; onPhoto: (src: string) => void }) {
  const sb = useMemo(() => createClient(), []);
  const { t } = useT();
  const [rows, setRows] = useState<CrewUpdate[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => { sb.rpc("crew_update_feed", { p_job: jobId }).then(({ data }) => {
    // no answer (no signal): the words saved last time, without the photos
    if (!Array.isArray(data)) return setRows((saved<CrewUpdate[]>("news:" + jobId)?.data) ?? []);
    setRows(data as CrewUpdate[]); save("news:" + jobId, (data as CrewUpdate[]).map((u) => ({ ...u, photos: [] })));
  }); }, [sb, jobId]);
  if (!rows.length) return null;
  return (
    <section className="mt-3 rounded-xl border-l-[3px] border-l-amber-300 bg-amber-300/[0.07] px-3 py-2.5">
      <div className="space-y-2.5">
        {(all ? rows : rows.slice(0, 1)).map((u) => (
          <div key={u.id}>
            <div className="text-[13px] font-semibold text-amber-200">{t("Update from Mike")} <span className="font-normal text-amber-100/70">{agoText(u.created_at, t)}</span></div>
            {u.body ? <p className="mt-0.5 whitespace-pre-wrap text-[15px] leading-snug text-white">{u.body}</p> : null}
            {u.photos.length ? <div className="mt-1.5 flex gap-1.5 overflow-x-auto no-scrollbar">{u.photos.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <button key={i} type="button" onClick={() => onPhoto(src)} className="shrink-0"><img src={src} alt={`Photo ${i + 1} from Mike`} className="h-20 w-20 rounded-lg object-cover" /></button>
            ))}</div> : null}
          </div>
        ))}
      </div>
      {rows.length > 1 ? <button onClick={() => setAll(!all)} className="min-h-[44px] text-[13px] font-semibold text-amber-200 underline underline-offset-2">{all ? t("Show the latest") : t("Show {n} older", { n: rows.length - 1 })}</button> : null}
    </section>
  );
}
