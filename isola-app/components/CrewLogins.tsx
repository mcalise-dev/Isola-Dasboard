"use client";
// v4.4 crew app logins; v108: one line per person, and one sheet to change their login name, password or both.
// Everything goes through the crew-accounts server function, which checks that the owner is asking. Passwords are
// only ever sent to be set: an existing one can't be read by anyone, this page included.
// A partner's login (is_thm) keeps its name here; only its password and on/off can change, as before.
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { showToast } from "@/components/Toaster";
import { ask, copyText } from "@/components/Dialogs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Field } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SectionTitle } from "@/components/ui/bits";
import { cn } from "@/lib/utils";
import { Copy, KeyRound, Plus, Power, RefreshCw } from "lucide-react";

type Login = { user_id: string; worker_id: string | null; username: string; active: boolean };
const WORDS = ["stone", "brick", "slab", "rebar", "grout", "mortar", "gravel", "trowel", "level", "footing", "anchor", "chisel", "ledger", "girder", "screed", "paver"];
function suggest() {
  const r = crypto.getRandomValues(new Uint32Array(4));
  return `${WORDS[r[0] % WORDS.length]}-${WORDS[r[1] % WORDS.length]}-${WORDS[r[2] % WORDS.length]}-${10 + (r[3] % 90)}`;
}
const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9._-]/g, "");

export default function CrewLogins({ workers, onDetails, onAdd }: { workers: any[]; onDetails: (w: any) => void; onAdd: () => void }) {
  const sb = useMemo(() => createClient(), []);
  const [logins, setLogins] = useState<Login[] | null>(null);
  const [status, setStatus] = useState<Record<string, { banned: boolean; last?: string | null }>>({});
  const [who, setWho] = useState<any | null>(null);

  async function call(body: any) {
    const { data, error } = await sb.functions.invoke("crew-accounts", { body });
    if (error) {
      let msg = error.message;
      try { const j = await (error as any).context?.json?.(); if (j?.error) msg = j.error; } catch { /* keep the first message */ }
      throw new Error(msg);
    }
    return data;
  }
  async function load() {
    const { data } = await sb.from("app_users").select("user_id,worker_id,username,active").eq("role", "crew");
    const l = (data as Login[]) ?? [];
    setLogins(l);
    const st: Record<string, any> = {};
    await Promise.all(l.map(async (x) => { try { const r = await call({ action: "status", user_id: x.user_id }); st[x.user_id] = { banned: r.banned || !x.active, last: r.last_sign_in_at }; } catch { /* shown without a last sign-in */ } }));
    setStatus(st);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const crew = workers.filter((w) => !w.is_owner && w.active);
  const of = (w: any) => logins?.find((x) => x.worker_id === w.id);
  const off = (l?: Login) => !!l && (!l.active || !!status[l.user_id]?.banned);
  const without = logins ? crew.filter((w) => !of(w)) : [];

  return (
    <section id="logins" className="scroll-mt-24">
      <SectionTitle right={<Button size="sm" onClick={onAdd}><Plus size={15} /> Crew member</Button>}>Crew</SectionTitle>
      <p className="mb-2 text-sm text-neutral-400">Each person signs in with their own name and password, and clocks in and out on their page.</p>
      {without.length ? <p className="mb-2 text-sm text-amber-300">No login yet: {without.map((w) => w.name).join(", ")}. They can't clock themselves in until you give them one.</p> : null}
      <Card className="divide-y divide-border overflow-hidden">
        {crew.map((w) => {
          const l = of(w), last = l ? status[l.user_id]?.last : null;
          return (
            <div key={w.id} className="flex items-center gap-1 pr-2 hover:bg-white/[0.03]">
              <button onClick={() => onDetails(w)} aria-label={`${w.name}, name, phone and pay rate`} className="min-h-[56px] min-w-0 flex-1 py-2 pl-4 text-left">
                <span className="block text-[15px] font-semibold text-white">{w.name}<span className="ml-2 text-[13px] font-normal tabular-nums text-neutral-400">{w.rate ? `$${w.rate}/${w.rate_type === "daily" ? "day" : "hr"}` : "no rate"}</span></span>
                <span className="block truncate text-[13px] text-neutral-400">
                  {!logins ? "…" : !l ? "No login yet" : <>Signs in as <b className="font-semibold text-neutral-200">{l.username}</b>{off(l) ? <span className="text-red-300"> · turned off</span> : last ? ` · last in ${new Date(last).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}</>}
                </span>
              </button>
              <Button variant="ghost" size="sm" onClick={() => onDetails(w)}>Edit</Button>
              <Button variant={l || !logins ? "outline" : "default"} size="sm" disabled={!logins} onClick={() => setWho(w)}><KeyRound size={14} /> {l || !logins ? "Login" : "Give login"}</Button>
            </div>
          );
        })}
      </Card>
      <Dialog open={!!who} onOpenChange={(o) => { if (!o) setWho(null); }}>
        {who ? <Editor key={who.id} worker={who} login={of(who)} isOff={off(of(who))} call={call} reload={load} close={() => setWho(null)} /> : null}
      </Dialog>
    </section>
  );
}

function Editor({ worker, login, isOff, call, reload, close }: { worker: any; login?: Login; isOff: boolean; call: (b: any) => Promise<any>; reload: () => void; close: () => void }) {
  const [name, setName] = useState(login?.username ?? clean(String(worker.name ?? "").split(" ")[0]));
  const [pw, setPw] = useState(login ? "" : suggest());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ username: string; password: string; old?: boolean } | null>(null);
  const renamed = !!login && name !== login.username;
  const ok = name.length >= 2 && (login ? (renamed || !!pw) && (!pw || pw.length >= 8) : pw.length >= 8);
  const site = typeof window !== "undefined" ? window.location.origin : "";

  async function save() {
    setBusy(true); setErr("");
    try {
      const r = login ? await call({ action: "update", user_id: login.user_id, username: name, ...(pw ? { password: pw } : {}) }) : await call({ action: "create", worker_id: worker.id, username: name, password: pw });
      setDone({ username: r?.username ?? name, password: pw, old: !!login && r?.signed_out === false });
      reload();
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  async function power() {
    if (!login) return;
    if (!isOff && !(await ask({ title: `Turn off ${worker.name}'s login?`, body: "They can't sign in or clock in until you turn it back on. Their hours stay.", confirm: "Turn off", danger: true }))) return;
    try { await call({ action: isOff ? "on" : "off", user_id: login.user_id }); showToast(isOff ? "Login turned on" : "Login turned off"); reload(); close(); }
    catch (e: any) { setErr(e.message); }
  }

  if (done) return (
    <DialogContent aria-describedby={undefined}>
      <DialogHeader><DialogTitle>Give {worker.name} this</DialogTitle></DialogHeader>
      <div className="space-y-1 rounded-xl border border-border p-3 text-[15px] text-neutral-200">
        <div>Go to: <b className="text-white">{site}</b></div>
        <div>Name: <b className="text-white">{done.username}</b></div>
        <div>Password: <b className="text-white">{done.password || "same as before"}</b></div>
      </div>
      {done.password ? <p className="text-sm text-neutral-400">Copy it now. It can't be shown again, only changed.</p> : null}
      {login ? <p className={cn("text-sm", done.old ? "text-amber-300" : "text-neutral-400")}>{done.old ? "Saved, but their old phones may stay signed in for a while. Turn the login off and on to be sure." : "Their old sign-ins are ended, so they need to sign in again."}</p> : null}
      <div className="mt-1 grid grid-cols-2 gap-2">
        <Button className="h-12" onClick={() => copyText(`Isola crew app: ${site}\nName: ${done.username}${done.password ? `\nPassword: ${done.password}` : ""}`, "Copied")}><Copy size={16} /> Copy</Button>
        <Button variant="outline" className="h-12" onClick={close}>Done</Button>
      </div>
    </DialogContent>
  );

  return (
    <DialogContent aria-describedby={undefined}>
      <DialogHeader><DialogTitle>{login ? `${worker.name}'s login` : `Give ${worker.name} a login`}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <Field label="Login name"><Input value={name} disabled={!!login && worker.is_thm} onChange={(e) => { setName(clean(e.target.value)); setErr(""); }} autoCapitalize="none" autoCorrect="off" autoComplete="off" className="h-12 text-[16px]" /></Field>
        <Field label={login ? "New password (leave empty to keep the one they have)" : "Password"}>
          <div className="flex gap-2">
            <Input value={pw} onChange={(e) => setPw(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="new-password" placeholder={login ? "Keep the same" : ""} className="h-12 text-[16px]" />
            <Button variant="outline" className="h-12 shrink-0" onClick={() => setPw(suggest())}><RefreshCw size={15} /> Make one</Button>
          </div>
          {pw && pw.length < 8 ? <p className="mt-1 text-[13px] text-amber-300">Use at least 8 characters.</p> : null}
        </Field>
        {login ? <p className="text-[13px] text-neutral-400">Saving signs {worker.name} out everywhere, so tell them the new {renamed && pw ? "name and password" : renamed ? "name" : "password"}.</p> : null}
      </div>
      {err ? <p role="alert" className="text-sm font-semibold text-red-300">{err}</p> : null}
      <div className="mt-1 flex gap-2">
        {login ? <Button variant="outline" className={cn("h-12", !isOff && "text-red-300")} onClick={power} disabled={busy}><Power size={15} /> {isOff ? "Turn on" : "Turn off"}</Button> : null}
        <Button className="h-12 flex-1 text-[15px]" onClick={save} disabled={busy || !ok}>{busy ? "Saving…" : login ? "Save" : "Create login"}</Button>
      </div>
    </DialogContent>
  );
}
