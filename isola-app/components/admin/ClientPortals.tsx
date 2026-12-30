"use client";
// Admin, client half: every private client page (siteline_contact_portals), and how each client can get in.
// Nothing on this screen emails or texts anyone by itself, and no price or cost is loaded here.
import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Copy, Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { withTimeout, firstError } from "@/lib/load";
import { copyText } from "@/components/Dialogs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Empty, ListSkeleton, LoadError, SectionTitle } from "@/components/ui/bits";
import PortalAccessCard from "@/components/customers/PortalAccessCard";
import PortalEditor, { type PortalData } from "@/components/admin/PortalEditor";
import { personOf, portalJobs, portalUrl, type Portal } from "@/lib/portalJobs";

const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const n = (x: number, one: string, many = one + "s") => `${x} ${x === 1 ? one : many}`;
const low = (s: any) => String(s ?? "").trim().toLowerCase();
const DONE = ["complete", "lost"];

export default function ClientPortals() {
  const sb = useMemo(() => createClient(), []);
  const [d, setD] = useState<PortalData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ portal: Portal | null; customer?: any } | null>(null);
  const [client, setClient] = useState<any | null>(null);
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);

  async function load() {
    setErr(null);
    try {
      const r = await withTimeout(Promise.all([
        sb.from("siteline_contact_portals").select("*").order("created_at"),
        sb.from("customers").select("id,name,contact_name,email,archived").order("name"),
        sb.from("properties").select("id,customer_id,label,address").order("address"),
        sb.from("jobs").select("id,job_name,customer,customer_id,property_id,location,status,completed_date,created_at"),
        sb.from("siteline_shares").select("job_id"),
        sb.from("customer_contacts").select("id,customer_id,name,email,role"),
        sb.from("portal_access").select("id,customer_id,active,claimed_at,last_login_at,invite_expires_at"),
        sb.from("siteline_portal_links").select("email,last_viewed_at,view_count"),
      ]));
      const e = firstError(...r);
      if (e) throw new Error(e);
      const [p, c, pr, j, s, cc, a, l] = r.map((x) => (x.data as any[]) ?? []);
      setD({ portals: p, customers: c, props: pr, jobs: j, shared: new Set(s.map((x) => x.job_id)), contacts: cc, access: a, links: l });
    } catch (e: any) { setErr(e?.message === "timeout" ? "No response. Check your signal." : e?.message ?? String(e)); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  if (err && !d) return <LoadError message={err} onRetry={load} />;
  if (!d) return <ListSkeleton />;

  const coversClient = (p: Portal, cid: string) => portalJobs(p, d.jobs).on.some((j) => j.customer_id === cid) || p.customer_ids.includes(cid);
  const pages = [...d.portals].sort((a, b) => Number(b.active) - Number(a.active) || personOf(a).localeCompare(personOf(b)));

  const clients = d.customers.filter((c) => !c.archived).map((c) => {
    const open = d.jobs.filter((j) => j.customer_id === c.id && !DONE.includes(j.status ?? "")).length;
    const mine = d.portals.filter((p) => p.active && coversClient(p, c.id));
    const acc = d.access.filter((a) => a.customer_id === c.id && a.active);
    const link = c.email ? d.links.find((l) => low(l.email) === low(c.email)) : null;
    const joined = acc.filter((a) => a.claimed_at).length;
    const waiting = acc.filter((a) => !a.claimed_at && new Date(a.invite_expires_at) > new Date()).length;
    const ways = [
      mine.length ? n(mine.length, "private page") : null,
      c.email ? link?.last_viewed_at ? `signed in by email ${when(link.last_viewed_at)}` : "can sign in by email" : null,
      joined ? `${n(joined, "person", "people")} joined by invite` : null,
      waiting ? n(waiting, "invite") + " waiting" : null,
    ].filter(Boolean) as string[];
    return { c, open, ways };
  }).sort((a, b) => b.open - a.open || a.c.name.localeCompare(b.c.name));
  const hits = q.trim() ? clients.filter(({ c }) => low(`${c.name} ${c.contact_name} ${c.email}`).includes(low(q))) : clients;
  const shown = all || q.trim() ? hits : hits.slice(0, 8);

  return (
    <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section className="min-w-0">
        <SectionTitle right={<Button size="sm" onClick={() => setEdit({ portal: null })}><Plus size={15} /> New page</Button>}>Private client pages</SectionTitle>
        <p className="mb-2 text-sm text-neutral-400">One link per person. No password, and they only see the jobs you pick.</p>
        {!pages.length ? <Empty title="No client pages yet" body="Make one for a client, pick their jobs, then send them the link." /> : (
          <Card className="divide-y divide-border overflow-hidden">
            {pages.map((p) => {
              const on = portalJobs(p, d.jobs).on.filter((j) => d.shared.has(j.id)).length;
              const mail = p.notify_emails.length;
              return (
                <div key={p.id} className="flex items-center hover:bg-white/[0.03]">
                  <button onClick={() => setEdit({ portal: p })} className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[15px] font-semibold text-white">{personOf(p)}</span>
                        {p.active ? null : <Badge variant="muted" className="shrink-0">Off</Badge>}
                      </span>
                      <span className="block text-[13px] text-neutral-400">{n(on, "job")} · {p.view_count ? `opened ${n(p.view_count, "time")}${p.last_viewed_at ? `, last ${when(p.last_viewed_at)}` : ""}` : "never opened"}</span>
                      <span className={mail || !p.active ? "block text-[13px] text-neutral-400" : "block text-[13px] text-amber-300"}>{mail ? `${n(mail, "person", "people")} on the update email` : "Nobody on the update email"}</span>
                    </span>
                  </button>
                  <Button variant="ghost" size="icon" aria-label={`Copy ${personOf(p)}'s link`} title="Copy link" disabled={!p.active} onClick={() => copyText(portalUrl(p.token), "Link copied")}><Copy size={16} /></Button>
                  <button aria-label={`Change ${personOf(p)}'s page`} onClick={() => setEdit({ portal: p })} className="flex h-10 items-center pl-1 pr-3 text-neutral-600"><ChevronRight size={16} /></button>
                </div>
              );
            })}
          </Card>
        )}
      </section>

      <section className="min-w-0">
        <SectionTitle>Every client</SectionTitle>
        <p className="mb-2 text-sm text-neutral-400">How each one gets in today. Tap a client to invite someone or turn access off.</p>
        <div className="relative mb-2">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a client" aria-label="Find a client" className="pl-9" />
        </div>
        {!shown.length ? <p className="py-3 text-sm text-neutral-500">No client by that name.</p> : (
          <Card className="divide-y divide-border overflow-hidden">
            {shown.map(({ c, open, ways }) => (
              <button key={c.id} onClick={() => setClient(c)} className="flex min-h-[54px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-white/[0.03]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-white">{c.name}</span>
                  <span className={ways.length ? "block text-[13px] text-neutral-400 first-letter:uppercase" : "block text-[13px] text-neutral-500"}>{ways.length ? ways.join(" · ") : "No way in yet"}</span>
                </span>
                {open ? <span className="shrink-0 text-[13px] tabular-nums text-neutral-400">{open} open</span> : null}
                <ChevronRight size={16} className="shrink-0 text-neutral-600" />
              </button>
            ))}
          </Card>
        )}
        {!all && !q.trim() && hits.length > shown.length ? <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAll(true)}>Show all {hits.length} clients</Button> : null}
      </section>

      {edit ? <PortalEditor key={edit.portal?.id ?? "new"} sb={sb} data={d} portal={edit.portal} customer={edit.customer} onClose={() => setEdit(null)} onSaved={load} /> : null}

      <Sheet open={!!client} onOpenChange={(o) => { if (!o) { setClient(null); load(); } }}>
        {client ? (
          <SheetContent title={client.name} aria-describedby={undefined}>
            <div className="space-y-5 overflow-y-auto p-5">
              <div className="pr-10">
                <h2 className="text-lg font-semibold text-white">{client.name}</h2>
                <p className="text-sm text-neutral-400">Each way in below works on its own.</p>
              </div>
              <Card className="p-4">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold text-white">Private pages</h3>
                  <Button variant="ghost" size="sm" onClick={() => { const c = client; setClient(null); setEdit({ portal: null, customer: c }); }}><Plus size={14} /> New page</Button>
                </div>
                {d.portals.filter((p) => coversClient(p, client.id)).map((p) => (
                  <button key={p.id} onClick={() => { setClient(null); setEdit({ portal: p }); }} className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm text-neutral-200 hover:text-white">
                    <span className="truncate">{personOf(p)}{p.active ? "" : " (off)"}</span><ChevronRight size={16} className="shrink-0 text-neutral-600" />
                  </button>
                ))}
                {!d.portals.some((p) => coversClient(p, client.id)) ? <p className="py-1 text-sm text-neutral-500">None yet.</p> : null}
              </Card>
              <PortalAccessCard supabase={sb} customer={client} props={d.props.filter((p) => p.customer_id === client.id)} jobs={d.jobs.filter((j) => j.customer_id === client.id)} />
              <Button variant="outline" asChild><a href={`/customers/${client.id}`}>Open client record</a></Button>
            </div>
          </SheetContent>
        ) : null}
      </Sheet>
    </div>
  );
}
