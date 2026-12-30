"use client";
// One client's private page: their link, the names on it, the jobs they see, and who gets the update email.
// Changes stay on this screen until Save, and Save lists any job that is about to appear or disappear.
import { useMemo, useState } from "react";
import { Copy, ExternalLink, Eye, EyeOff, MessageSquare, Power, RefreshCw, X } from "lucide-react";
import { ask, copyText } from "@/components/Dialogs";
import { showError, showToast } from "@/components/Toaster";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { EMAIL_OK, nameOf, personOf, phaseOf, portalJobs, portalUrl, type PJob, type Portal } from "@/lib/portalJobs";

export type PortalData = { portals: Portal[]; customers: any[]; props: any[]; jobs: PJob[]; shared: Set<string>; contacts: any[]; access: any[]; links: any[] };
type Draft = Pick<Portal, "label" | "welcome_name" | "title" | "customer_ids" | "property_ids" | "include_job_ids" | "exclude_job_ids" | "pending_job_ids" | "recent_days" | "notify_emails">;
const KEYS: (keyof Draft)[] = ["label", "welcome_name", "title", "customer_ids", "property_ids", "include_job_ids", "exclude_job_ids", "pending_job_ids", "recent_days", "notify_emails"];
const without = (l: string[], v: string) => l.filter((x) => x !== v);
const withIt = (l: string[], v: string) => (l.includes(v) ? l : [...l, v]);
const first = (s?: string | null) => (s ?? "").trim().split(/\s+/)[0] ?? "";
const list = (js: PJob[]) => js.slice(0, 6).map((j) => `• ${nameOf(j)}`).join("\n") + (js.length > 6 ? `\nand ${js.length - 6} more` : "");
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");

const Head = ({ children, sub }: { children: React.ReactNode; sub?: string }) => (
  <div className="mb-2"><h3 className="text-[15px] font-semibold text-white">{children}</h3>{sub ? <p className="text-[13px] text-neutral-400">{sub}</p> : null}</div>
);
const Chip = ({ children, onX, label }: { children: React.ReactNode; onX: () => void; label: string }) => (
  <span className="inline-flex max-w-full items-center rounded-lg border border-border pl-2.5 text-sm text-neutral-200"><span className="truncate">{children}</span>
    <button onClick={onX} aria-label={`Remove ${label}`} className="flex h-9 w-9 shrink-0 items-center justify-center text-neutral-500 hover:text-white"><X size={15} /></button></span>
);

export default function PortalEditor({ sb, data, portal, customer, onClose, onSaved }: { sb: any; data: PortalData; portal: Portal | null; customer?: any; onClose: () => void; onSaved: () => void }) {
  const [row, setRow] = useState<Portal | null>(portal);
  const start = useMemo<Draft>(() => row ? (Object.fromEntries(KEYS.map((k) => [k, row[k]])) as Draft) : {
    label: customer?.contact_name ?? "", welcome_name: first(customer?.contact_name), title: customer?.name ?? "",
    customer_ids: customer ? [customer.id] : [], property_ids: [], include_job_ids: [], exclude_job_ids: [], pending_job_ids: [], recent_days: 60, notify_emails: [],
  }, [row, customer]);
  const [f, setF] = useState<Draft>(start);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Draft>) => setF((x) => ({ ...x, ...p }));

  const { on, hidden, old } = portalJobs(f, data.jobs);
  const live = on.filter((j) => data.shared.has(j.id));
  const dirty = !row || KEYS.some((k) => JSON.stringify(f[k]) !== JSON.stringify(row[k]));
  const cust = (id: string | null) => data.customers.find((c) => c.id === id);
  const prop = (id: string) => data.props.find((p) => p.id === id);
  const propName = (p: any) => p?.label || p?.address || "Property";
  // the clients this page is for: the ones picked whole, plus whoever the jobs on it belong to
  const homes = new Set([...f.customer_ids, ...f.property_ids.map((p) => prop(p)?.customer_id), ...on.map((j) => j.customer_id)].filter(Boolean));
  const inList = new Set([...on, ...hidden].map((j) => j.id));
  const mixed = new Set(on.map((j) => j.customer_id)).size > 1;
  const more = data.jobs.filter((j) => j.customer_id && homes.has(j.customer_id) && !inList.has(j.id) && !["lost", "complete"].includes(j.status ?? ""));
  const liveCust = data.customers.filter((c) => !c.archived);
  // people already on file for these clients, so an email can be picked instead of typed
  const known = [...data.customers.filter((c) => homes.has(c.id) && c.email).map((c) => c.email as string), ...data.contacts.filter((c) => homes.has(c.customer_id) && c.email).map((c) => c.email as string)]
    .map((e) => e.trim()).filter((e, i, l) => l.findIndex((x) => x.toLowerCase() === e.toLowerCase()) === i && !f.notify_emails.some((x) => x.toLowerCase() === e.toLowerCase()));

  function addEmail(v: string) {
    const e = v.trim();
    if (!EMAIL_OK.test(e)) return showError("That email doesn't look right.");
    if (!f.notify_emails.some((x) => x.toLowerCase() === e.toLowerCase())) set({ notify_emails: [...f.notify_emails, e] });
    setEmail("");
  }
  function addScope(v: string) {
    const [k, id] = v.split(":");
    if (k === "c") set({ customer_ids: withIt(f.customer_ids, id) });
    if (k === "p") set({ property_ids: withIt(f.property_ids, id) });
    if (k === "j") set({ include_job_ids: withIt(f.include_job_ids, id), exclude_job_ids: without(f.exclude_job_ids, id) });
  }
  // a job that's only here because it was picked by itself comes off completely; one that comes with the client gets hidden
  function hide(j: PJob) {
    const still = portalJobs({ ...f, include_job_ids: without(f.include_job_ids, j.id) }, [j]);
    set({ include_job_ids: without(f.include_job_ids, j.id), pending_job_ids: without(f.pending_job_ids, j.id), exclude_job_ids: still.on.length ? withIt(f.exclude_job_ids, j.id) : f.exclude_job_ids });
  }

  async function save() {
    if (email.trim()) return showError("Tap Add to put that email on the list first, or clear it.");
    if (!f.label?.trim() && !f.welcome_name?.trim()) return showError("Add the person's name.");
    if (row?.active !== false) {
      const before = row ? portalJobs(row, data.jobs).on.filter((j) => data.shared.has(j.id)) : [];
      const plus = live.filter((j) => !before.some((b) => b.id === j.id)), minus = before.filter((b) => !live.some((j) => j.id === b.id));
      if (plus.length || minus.length) {
        const who = first(f.welcome_name) || personOf(f);
        const body = [plus.length ? `Will show:\n${list(plus)}` : "", minus.length ? `Will no longer show:\n${list(minus)}` : ""].filter(Boolean).join("\n\n");
        if (!(await ask({ title: row ? `Change what ${who} sees?` : `Make ${who}'s page?`, body: `${body}\n\nNobody is emailed.`, confirm: row ? "Save" : "Make page" }))) return;
      }
    }
    setBusy(true);
    const text = (s: string | null) => s?.trim() || null;
    const v: Draft = { ...f, label: text(f.label), welcome_name: text(f.welcome_name), title: text(f.title) };
    // only what changed goes up, so a change made somewhere else at the same time isn't written over
    const patch = row ? Object.fromEntries(KEYS.filter((k) => JSON.stringify(v[k]) !== JSON.stringify(row[k])).map((k) => [k, v[k]])) : { ...v, active: true };
    const r = !row ? await sb.from("siteline_contact_portals").insert(patch).select("*").single()
      : Object.keys(patch).length ? await sb.from("siteline_contact_portals").update(patch).eq("id", row.id).select("*").single() : { data: row, error: null };
    setBusy(false);
    if (r.error || !r.data) return showError("Couldn't save: " + (r.error?.message ?? "try again"));
    showToast(row ? "Saved. Nothing was sent." : "Page made. Copy the link when you're ready to send it.");
    onSaved();
    if (row) return onClose();
    setRow(r.data); setF(Object.fromEntries(KEYS.map((k) => [k, r.data[k]])) as Draft);
  }
  async function change(patch: Partial<Portal>, done: string) {
    if (!row) return;
    setBusy(true);
    const { data: d, error } = await sb.from("siteline_contact_portals").update(patch).eq("id", row.id).select("*").single();
    setBusy(false);
    if (error || !d) return showError("Couldn't change it: " + (error?.message ?? "try again"));
    setRow(d); showToast(done); onSaved();
  }
  async function power() {
    if (!row) return;
    if (row.active && !(await ask({ title: `Turn off ${personOf(row)}'s page?`, body: "Their link stops working and they get no update emails. Everything is kept, and the same link works again when you turn it back on.", confirm: "Turn off", danger: true }))) return;
    await change({ active: !row.active }, row.active ? "Page turned off" : "Page turned back on");
  }
  async function replaceLink() {
    if (!row || !(await ask({ title: "Make a new link?", body: `The link ${personOf(row)} has now stops working right away, so you'd need to send the new one.`, confirm: "New link", danger: true }))) return;
    await change({ token: newToken() }, "New link made. The old one is off.");
  }
  async function close() {
    if (dirty && (row || JSON.stringify(f) !== JSON.stringify(start)) && !(await ask({ title: "Leave without saving?", confirm: "Leave", cancel: "Keep editing" }))) return;
    onClose();
  }

  return (
    <Sheet open onOpenChange={(o) => { if (!o) close(); }}>
      <SheetContent title={row ? `${personOf(row)}'s page` : "New client page"} aria-describedby={undefined}>
        <div className="border-b border-border px-5 py-4 pr-14">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white"><span className="truncate">{row ? personOf(row) : "New client page"}</span>{row && !row.active ? <Badge variant="muted">Off</Badge> : null}</h2>
          <p className="text-[13px] text-neutral-400">{row ? `Shows ${live.length} ${live.length === 1 ? "job" : "jobs"}${row.active ? "" : " when it's turned on"}` : "Pick the jobs first, then save to get the link."}</p>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5 scroll-thin">
          {row ? (
            <section>
              <Head sub="Anyone with this link sees the page, so send it only to them.">Their link</Head>
              <div className="grid grid-cols-3 gap-2">
                <Button variant="outline" disabled={!row.active} onClick={() => copyText(portalUrl(row.token), "Link copied")}><Copy size={15} /> Copy</Button>
                <Button variant="outline" disabled={!row.active} asChild={row.active}>{row.active ? <a href={`sms:?&body=${encodeURIComponent(portalUrl(row.token))}`}><MessageSquare size={15} /> Text</a> : <span>Text</span>}</Button>
                <Button variant="outline" disabled={!row.active} asChild={row.active}>{row.active ? <a href={portalUrl(row.token)} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open</a> : <span>Open</span>}</Button>
              </div>
              <p className="mt-1.5 text-[13px] text-neutral-500">{row.view_count ? `Opened ${row.view_count} ${row.view_count === 1 ? "time" : "times"}.` : "Never opened."} Opening it yourself counts too.</p>
            </section>
          ) : null}

          <section>
            <Head>Name on the page</Head>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Person"><Input value={f.label ?? ""} onChange={(e) => set({ label: e.target.value })} placeholder="Dana Sample" /></Field>
              <Field label={'Greeting ("Hi ...")'}><Input value={f.welcome_name ?? ""} onChange={(e) => set({ welcome_name: e.target.value })} placeholder="Dana" /></Field>
              <Field label="Page title" className="col-span-2"><Input value={f.title ?? ""} onChange={(e) => set({ title: e.target.value })} placeholder="Your projects" /></Field>
            </div>
          </section>

          <section>
            <Head sub="Pick a whole client or property and new jobs show up by themselves, or pick one job at a time.">Jobs they see</Head>
            <div className="mb-2 flex flex-wrap gap-2">
              {f.customer_ids.map((id) => <Chip key={id} label={cust(id)?.name ?? "client"} onX={() => set({ customer_ids: without(f.customer_ids, id) })}>All of {cust(id)?.name ?? "a removed client"}</Chip>)}
              {f.property_ids.map((id) => <Chip key={id} label={propName(prop(id))} onX={() => set({ property_ids: without(f.property_ids, id) })}>All at {propName(prop(id))}</Chip>)}
            </div>
            <NativeSelect value="" aria-label="Add jobs" onChange={(e) => addScope(e.target.value)}>
              <option value="">Add a client, property or job…</option>
              <optgroup label="Everything for a client">{liveCust.filter((c) => !f.customer_ids.includes(c.id)).map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}</optgroup>
              <optgroup label="Everything at a property">{data.props.filter((p) => !f.property_ids.includes(p.id)).map((p) => <option key={p.id} value={`p:${p.id}`}>{propName(p)}{cust(p.customer_id) ? ` (${cust(p.customer_id).name})` : ""}</option>)}</optgroup>
              <optgroup label="One job">{data.jobs.filter((j) => !inList.has(j.id) && j.status !== "lost").sort((a, b) => nameOf(a).localeCompare(nameOf(b))).map((j) => <option key={j.id} value={`j:${j.id}`}>{nameOf(j)}{j.customer ? ` (${j.customer})` : ""}</option>)}</optgroup>
            </NativeSelect>
            {on.length || hidden.length ? (
              <div className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border">
                {on.map((j) => {
                  const pending = f.pending_job_ids.includes(j.id), off = !data.shared.has(j.id);
                  return (
                    <div key={j.id} className="flex items-center gap-2 py-2 pl-3.5 pr-1.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-white">{nameOf(j)}</div>
                        <div className="text-[13px] text-neutral-400">{off ? <span className="text-amber-300">Not showing, its client page is off</span> : pending ? "Shows as Pending" : `Shows as ${phaseOf(j)}`}{mixed && j.customer ? ` · ${j.customer}` : ""}</div>
                      </div>
                      {j.status === "complete" && !pending ? null : <Button variant="ghost" size="sm" onClick={() => set({ pending_job_ids: pending ? without(f.pending_job_ids, j.id) : withIt(f.pending_job_ids, j.id) })}>{pending ? "Not pending" : "Mark pending"}</Button>}
                      <Button variant="ghost" size="icon" aria-label={`Hide ${nameOf(j)}`} title="Take off their page" onClick={() => hide(j)}><Eye size={16} /></Button>
                    </div>
                  );
                })}
                {hidden.map((j) => (
                  <div key={j.id} className="flex items-center gap-2 py-2 pl-3.5 pr-1.5">
                    <div className="min-w-0 flex-1"><div className="text-sm font-semibold text-neutral-500">{nameOf(j)}</div><div className="text-[13px] text-neutral-500">Hidden from them</div></div>
                    <Button variant="ghost" size="icon" aria-label={`Show ${nameOf(j)}`} title="Show it again" onClick={() => set({ exclude_job_ids: without(f.exclude_job_ids, j.id) })}><EyeOff size={16} className="text-neutral-500" /></Button>
                  </div>
                ))}
              </div>
            ) : <p className="mt-2 text-sm text-neutral-500">No jobs on this page yet.</p>}
            {more.length ? (
              <div className="mt-3">
                <p className="text-[13px] text-neutral-400">Same client, not on this page:</p>
                <div className="mt-1 flex flex-wrap gap-1.5">{more.slice(0, 6).map((j) => <Button key={j.id} variant="outline" size="sm" className="max-w-full" onClick={() => addScope(`j:${j.id}`)}><span className="truncate">+ {nameOf(j)}</span></Button>)}</div>
                {more.length > 6 ? <p className="mt-1 text-[13px] text-neutral-500">{more.length - 6} more in the list above.</p> : null}
              </div>
            ) : null}
            <div className="mt-3 flex items-center gap-2 text-sm text-neutral-300">
              <span>Finished jobs stay on for</span>
              <NativeSelect className="w-auto" aria-label="How long finished jobs stay" value={String(f.recent_days)} onChange={(e) => set({ recent_days: Number(e.target.value) })}>
                {[...new Set([30, 60, 90, 180, 365, f.recent_days])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x} days</option>)}
              </NativeSelect>
            </div>
            {old.length ? <p className="mt-1.5 text-[13px] text-neutral-500">{old.length} older finished {old.length === 1 ? "job is" : "jobs are"} off the page now.</p> : null}
          </section>

          <section>
            <Head sub="For the 6 PM email when a job on this page gets an update. That email isn't switched on yet.">Who gets notified</Head>
            {f.notify_emails.length ? <div className="mb-2 flex flex-wrap gap-2">{f.notify_emails.map((e) => <Chip key={e} label={e} onX={() => set({ notify_emails: without(f.notify_emails, e) })}>{e}</Chip>)}</div> : <p className="mb-2 text-sm text-amber-300">Nobody yet.</p>}
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addEmail(email); }}>
              <Input type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" aria-label="Email to add" />
              <Button type="submit" variant="outline" disabled={!email.trim()}>Add</Button>
            </form>
            {known.length ? <div className="mt-2 flex flex-wrap gap-2">{known.slice(0, 5).map((e) => <Button key={e} variant="ghost" size="sm" className="max-w-full" onClick={() => addEmail(e)}><span className="truncate">+ {e}</span></Button>)}</div> : null}
          </section>

          {row ? (
            <section className="flex flex-wrap gap-2 border-t border-border pt-4">
              <Button variant="outline" size="sm" className={cn(row.active && "text-red-300")} onClick={power} disabled={busy}><Power size={14} /> {row.active ? "Turn page off" : "Turn page on"}</Button>
              <Button variant="ghost" size="sm" onClick={replaceLink} disabled={busy}><RefreshCw size={14} /> New link</Button>
            </section>
          ) : null}
        </div>

        <div className="flex items-center gap-3 border-t border-border px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
          <span className="flex-1 text-[13px] text-neutral-400">Saving never emails or texts anyone.</span>
          <Button className="h-11 px-6" onClick={save} disabled={busy || !dirty}>{busy ? "Saving…" : row ? "Save" : "Make page"}</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
