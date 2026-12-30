"use client";
// v107: one place on a job to post an update to the client's SiteLine page, the crew app, or both.
// Two separate boxes, two separate tables: what's written for the crew never goes to siteline_updates.
// Nothing posts without the preview step. A client update waits for 6 PM (publish_at); the crew sees theirs right away.
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/image";
import { stampSafe } from "@/lib/stamp";
import { fmtDate, todayISO } from "@/lib/format";
import { crewClean, isWaiting, stripMoney, whenLive } from "@/lib/updates";
import { showError, showToast } from "@/components/Toaster";
import { ask } from "@/components/Dialogs";
import Dictate from "@/components/Dictate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { Building2, Check, ChevronLeft, HardHat, ImagePlus, Megaphone, Trash2, X } from "lucide-react";

type Who = "client" | "crew";
type Draft = { body: string; photos: string[] };
type Row = { id: string; who: Who; body: string; at: string; publish_at?: string | null; photos: number };
const EMPTY: Draft = { body: "", photos: [] };
const MAX: Record<Who, number> = { client: 12, crew: 6 };
const missing = (e: any) => e && (e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202");

export default function PostUpdate({ jobId, jobName, start, className, short, onPosted }: { short?: boolean; jobId: string; jobName: string; start?: Who; className?: string; onPosted?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" className={className} onClick={() => setOpen(true)}><Megaphone size={15} />{short ? <><span className="sm:hidden">Update</span><span className="max-sm:hidden">Post an update</span></> : " Post an update"}</Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent title="Post an update" aria-describedby={undefined} className="md:w-[560px]">
          {open ? <Body jobId={jobId} jobName={jobName} start={start} close={() => setOpen(false)} onPosted={onPosted} /> : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

function Body({ jobId, jobName, start, close, onPosted }: { jobId: string; jobName: string; start?: Who; close: () => void; onPosted?: () => void }) {
  const sb = useMemo(() => createClient(), []);
  const [on, setOn] = useState<Record<Who, boolean>>({ client: start !== "crew", crew: start === "crew" });
  const [d, setD] = useState<Record<Who, Draft>>({ client: EMPTY, crew: EMPTY });
  const [date, setDate] = useState(todayISO());
  const [preview, setPreview] = useState(false);
  const [goLive, setGoLive] = useState<string | null>(null);
  const [link, setLink] = useState<boolean | null>(null); // does this job have a client page at all
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);

  async function load() {
    const [s, u, c, p, j] = await Promise.all([
      sb.from("siteline_shares").select("token").eq("job_id", jobId).maybeSingle(),
      sb.from("siteline_updates").select("id,body,created_at,publish_at,photos").eq("job_id", jobId).order("created_at", { ascending: false }).limit(4),
      sb.from("crew_updates").select("id,body,created_at,photos").eq("job_id", jobId).order("created_at", { ascending: false }).limit(4),
      sb.from("siteline_contact_portals").select("customer_ids,property_ids,include_job_ids,exclude_job_ids").eq("active", true),
      sb.from("jobs").select("customer_id,property_id").eq("id", jobId).maybeSingle(),
    ]);
    const has = (l: any, v: any) => !!v && Array.isArray(l) && l.includes(v);
    const portal = ((p.data as any[]) ?? []).some((x) => !has(x.exclude_job_ids, jobId) && (has(x.include_job_ids, jobId) || has(x.customer_ids, j.data?.customer_id) || has(x.property_ids, j.data?.property_id)));
    setLink(!!s.data || portal);
    setRows([
      ...((u.data as any[]) ?? []).map((x) => ({ id: x.id, who: "client" as const, body: x.body, at: x.created_at, publish_at: x.publish_at, photos: x.photos?.length ?? 0 })),
      ...((c.data as any[]) ?? []).map((x) => ({ id: x.id, who: "crew" as const, body: x.body, at: x.created_at, photos: x.photos?.length ?? 0 })),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5));
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [jobId]);

  const set = (w: Who, p: Partial<Draft>) => setD((x) => ({ ...x, [w]: { ...x[w], ...p } }));
  const text = { client: stripMoney(d.client.body), crew: crewClean(d.crew.body) };
  const filled = (w: Who) => !!text[w] || d[w].photos.length > 0;
  const picked = (["client", "crew"] as Who[]).filter((w) => on[w]);
  const ready = picked.length > 0 && picked.every(filled);

  async function toPreview() {
    if (!picked.length) return showError("Pick who it's for.");
    const gap = picked.find((w) => !filled(w));
    if (gap) return showError(d[gap].body.trim() ? "That text is only about money, so there's nothing left to show the crew." : `Write something for the ${gap}, or add a photo.`);
    if (on.client) {
      setBusy(true);
      const { data, error } = await sb.rpc("siteline_next_publish_at");
      setBusy(false);
      if (error || !data) return showError("Couldn't set the 6 PM time, so nothing was posted. Try again.");
      setGoLive(data as string);
    }
    setPreview(true);
  }

  async function post() {
    setBusy(true);
    const done: Who[] = [];
    if (on.client && goLive) {
      const { error } = await sb.from("siteline_updates").insert({ job_id: jobId, update_date: date || todayISO(), body: text.client, photo_b64: d.client.photos[0] ?? null, photos: d.client.photos, publish_at: goLive });
      if (error) showError("Couldn't save the client update: " + error.message); else done.push("client");
    }
    if (on.crew) {
      const { error } = await sb.from("crew_updates").insert({ job_id: jobId, body: text.crew, photos: d.crew.photos });
      if (error) showError(missing(error) ? "Crew updates aren't switched on yet, so the crew didn't get this." : "Couldn't post to the crew: " + error.message); else done.push("crew");
    }
    setBusy(false);
    if (done.length) {
      showToast([done.includes("client") ? `Client update goes live ${whenLive(goLive!)}` : null, done.includes("crew") ? "Crew can see it now" : null].filter(Boolean).join(". "));
      onPosted?.();
    }
    if (done.length === picked.length) return close();
    // one of the two didn't save: keep only that one here so it can be tried again
    setOn((x) => ({ client: x.client && !done.includes("client"), crew: x.crew && !done.includes("crew") }));
    setPreview(false); load();
  }

  async function remove(r: Row) {
    const live = r.who === "crew" ? "It comes off the crew's app." : isWaiting(r.publish_at) ? "It hasn't gone live, so the client never sees it." : "It comes off the client's page.";
    if (!(await ask({ title: "Remove this update?", body: live, confirm: "Remove", danger: true }))) return;
    const { error } = await sb.from(r.who === "client" ? "siteline_updates" : "crew_updates").delete().eq("id", r.id);
    if (error) return showError("Couldn't remove it: " + error.message);
    load(); onPosted?.();
  }

  const head = (
    <div className="border-b border-border px-4 pb-3 pt-4 pr-12">
      <h2 className="text-[17px] font-semibold text-white">{preview ? "Check it before it goes out" : "Post an update"}</h2>
      <p className="truncate text-[13px] text-neutral-400">{jobName}</p>
    </div>
  );

  if (preview) return (
    <>
      {head}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {on.client ? (
          <section>
            <div className="mb-2 flex items-center gap-2 text-[15px] font-semibold text-white"><Building2 size={16} className="text-brand" /> Client sees</div>
            <div className="overflow-hidden rounded-xl bg-white p-4 text-[#222]" style={{ colorScheme: "light" }}>
              <div className="text-[12px] font-bold" style={{ color: "#B08D00" }}>{fmtDate(date)}</div>
              {text.client ? <p className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed">{text.client}</p> : null}
              <Thumbs photos={d.client.photos} />
            </div>
            <p className="mt-2 text-[14px] text-neutral-200">Goes live <b className="font-semibold text-white">{goLive ? whenLive(goLive) : ""}</b>. You can remove it before then.</p>
            {text.client !== d.client.body.trim() ? <p className="mt-1 text-[13px] text-amber-300">Dollar amounts were taken out, so read it once more.</p> : null}
            {link === false ? <p className="mt-1 text-[13px] text-amber-300">This job has no client page yet. The update is saved, and shows once you make a link under Proposal, SiteLine.</p> : null}
          </section>
        ) : null}
        {on.crew ? (
          <section>
            <div className="mb-2 flex items-center gap-2 text-[15px] font-semibold text-white"><HardHat size={16} className="text-brand" /> Crew sees</div>
            <div className="rounded-xl border-l-[3px] border-l-amber-300 bg-amber-300/[0.07] px-3 py-2.5">
              <div className="text-[13px] font-semibold text-amber-200">From Mike</div>
              {text.crew ? <p className="mt-0.5 whitespace-pre-wrap text-[15px] leading-snug text-white">{text.crew}</p> : null}
              <Thumbs photos={d.crew.photos} />
            </div>
            <p className="mt-2 text-[14px] text-neutral-200">Shows in the crew app <b className="font-semibold text-white">right away</b>, for anyone on this job.</p>
            {text.crew !== stripMoney(d.crew.body) || text.crew !== d.crew.body.trim() ? <p className="mt-1 text-[13px] text-amber-300">Lines about money were left out.</p> : null}
          </section>
        ) : null}
      </div>
      <div className="flex gap-2 border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <Button variant="outline" className="h-12" onClick={() => setPreview(false)} disabled={busy}><ChevronLeft size={16} /> Change it</Button>
        <Button className="h-12 flex-1 text-[15px]" onClick={post} disabled={busy}>{busy ? "Saving…" : on.client && on.crew ? "Post to both" : on.client ? "Post for 6 PM" : "Post to the crew"}</Button>
      </div>
    </>
  );

  return (
    <>
      {head}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <div className="mb-1.5 text-[14px] font-semibold text-white">Who's it for? <span className="font-normal text-neutral-400">Pick one or both.</span></div>
          <div className="grid grid-cols-2 gap-2">
            {([["client", "Client portal", Building2], ["crew", "Crew", HardHat]] as const).map(([w, label, Icon]) => (
              <button key={w} type="button" role="checkbox" aria-checked={on[w]} onClick={() => setOn((x) => ({ ...x, [w]: !x[w] }))}
                className={cn("flex min-h-[52px] items-center gap-2 rounded-xl border px-3 text-left text-[15px] font-semibold", on[w] ? "border-brand bg-brand/[0.12] text-white" : "border-white/[0.14] text-neutral-400")}>
                <Icon size={18} className={on[w] ? "text-brand" : ""} /><span className="flex-1">{label}</span>
                <span className={cn("flex h-6 w-6 items-center justify-center rounded-md border-2", on[w] ? "border-brand bg-brand text-neutral-950" : "border-neutral-600 text-transparent")}><Check size={14} strokeWidth={3.5} /></span>
              </button>
            ))}
          </div>
        </div>
        {on.client ? (
          <Write who="client" title="For the client" hint="They read this. Goes live at 6 PM." placeholder="We finished the front steps today and cleaned up the entry. We're back Thursday to set the railing." d={d.client} set={(p) => set("client", p)}
            extra={<label className="flex items-center gap-2 text-[13px] text-neutral-400">Work day<Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-10 w-40" /></label>}>
            {/\b(I|I'm|I'll|I've|my|me)\b/.test(d.client.body) ? <p className="text-[13px] text-amber-300">Client updates read better as "we" than "I".</p> : null}
          </Write>
        ) : null}
        {on.crew ? (
          <Write who="crew" title="For the crew" hint="Only the crew sees this, right away." placeholder="Bring the long level tomorrow. Truck is at 9, so be there by 7." d={d.crew} set={(p) => set("crew", p)}
            extra={on.client && d.client.photos.length && !d.crew.photos.length ? <Button variant="outline" size="sm" className="h-10" onClick={() => set("crew", { photos: d.client.photos.slice(0, MAX.crew) })}>Use the client photos too</Button> : null} />
        ) : null}
        {rows.length ? (
          <div>
            <div className="mb-1.5 text-[14px] font-semibold text-white">Lately on this job</div>
            <div className="divide-y divide-border rounded-xl border border-border">
              {rows.map((r) => (
                <div key={r.id} className="flex items-center gap-2 py-1.5 pl-3 pr-1">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[13px] text-neutral-400">
                      <Badge variant="muted">{r.who === "client" ? "Client" : "Crew"}</Badge>
                      {r.who === "client" && isWaiting(r.publish_at) ? <span className="text-amber-300">goes live {whenLive(r.publish_at!)}</span> : fmtDate(r.at.slice(0, 10))}
                      {r.photos ? <span>· {r.photos} photo{r.photos === 1 ? "" : "s"}</span> : null}
                    </div>
                    <p className="truncate text-[14px] text-neutral-200">{r.body || "Photos"}</p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label="Remove update" onClick={() => remove(r)}><Trash2 size={15} /></Button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <div className="border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <Button className="h-12 w-full text-[15px]" onClick={toPreview} disabled={busy || !ready}>See the preview</Button>
      </div>
    </>
  );
}

function Write({ who, title, hint, placeholder, d, set, extra, children }: { who: Who; title: string; hint: string; placeholder: string; d: Draft; set: (p: Partial<Draft>) => void; extra?: React.ReactNode; children?: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  return (
    <section className="space-y-2 rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-baseline gap-x-2"><h3 className="text-[15px] font-semibold text-white">{title}</h3><span className="text-[13px] text-neutral-400">{hint}</span></div>
      <Textarea rows={3} aria-label={title} placeholder={placeholder} value={d.body} onChange={(e) => set({ body: e.target.value })} className="text-[16px]" />
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <Dictate hasText={!!d.body} onText={(t) => set({ body: d.body + t })} />
        <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.14] px-3 text-[13px] font-semibold text-neutral-200">
          <ImagePlus size={16} /> {busy ? "Adding…" : "Photos"}
          <input type="file" accept="image/*" multiple className="hidden" onChange={async (e) => {
            const files = Array.from(e.target.files ?? []); e.currentTarget.value = "";
            setBusy(true);
            try { const ps: string[] = []; for (const f of files.slice(0, MAX[who] - d.photos.length)) ps.push(await stampSafe(await compressImage(f))); set({ photos: [...d.photos, ...ps].slice(0, MAX[who]) }); }
            catch { showError("Couldn't add that photo."); }
            setBusy(false);
          }} />
        </label>
        {extra}
      </div>
      {d.photos.length ? <Thumbs photos={d.photos} onRemove={(i) => set({ photos: d.photos.filter((_, k) => k !== i) })} /> : null}
    </section>
  );
}

function Thumbs({ photos, onRemove }: { photos: string[]; onRemove?: (i: number) => void }) {
  if (!photos.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {photos.map((src, i) => (
        <span key={i} className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="h-20 w-20 rounded-md object-cover" />
          {onRemove ? <button type="button" aria-label="Remove photo" onClick={() => onRemove(i)} className="absolute -right-2 -top-2 grid h-8 w-8 place-items-center rounded-full border border-border bg-neutral-900 text-white"><X size={14} /></button> : null}
        </span>
      ))}
    </div>
  );
}
