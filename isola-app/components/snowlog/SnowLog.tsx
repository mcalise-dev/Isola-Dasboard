"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { pendingCount } from "@/lib/offlineQueue";
import Dictate from "@/components/Dictate";
import { ask, copyText } from "@/components/Dialogs";
import {
  KIND_LABEL, TRUCKS, checks, dur, hhmm, isWork, lotOf, mmdd, nearest, nextUp, optionText, shiftMs, shiftReport, stops, street, walkOf,
  type Check, type Kind, type Log, type Shift, type Site, type Storm, type Work,
} from "@/lib/snowLog";

/* THM SNOW LOG. Built for a tired driver at 3 AM: log, see it saved, move to the next stop.
   After a log: a small line confirms it for 4s; the property clears 10s later (long enough to
   log the other half); then the next unchecked stop on the route is offered, never auto-logged. */
const SAY_MS = 4000;
const CLEAR_MS = 10000;
const CACHE = "thm.snowlog.v1";
type Tab = "home" | "salt" | "clear" | "logs";
type Say = { where: "work" | "fill" | "shift"; text: string; tone: "ok" | "bad" | "wait" | "queued" };
type Data = { sites: Site[]; logs: Log[]; shifts: Shift[]; storms: Storm[]; hours: number; driver: string };
const EMPTY: Data = { sites: [], logs: [], shifts: [], storms: [], hours: 2, driver: "Mike" };

const toLocal = (iso: string) => { const d = new Date(iso); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const place = () => new Promise<GeolocationPosition | null>((res) => {
  if (!navigator.geolocation) return res(null);
  navigator.geolocation.getCurrentPosition(res, () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 });
});

export default function SnowLog() {
  const sb = useMemo(() => createClient(), []);
  const [d, setD] = useState<Data>(EMPTY);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState<Tab>("home");
  const [pick, setPick] = useState("");
  const [via, setVia] = useState<"hand" | "gps">("hand");
  const [half, setHalf] = useState(false);
  const [clearAt, setClearAt] = useState<number | null>(null);
  const [say, setSay] = useState<Say | null>(null);
  const [fading, setFading] = useState(false);
  const [dir, setDir] = useState("");
  const [fix, setFix] = useState<Log | null>(null);
  const [fixShift, setFixShift] = useState<Shift | null>(null);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const [setup, setSetup] = useState(false);
  const [truckOpen, setTruckOpen] = useState(false);
  const [report, setReport] = useState<{ s: Shift; logs: Log[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef(d); ref.current = d;
  const pickRef = useRef(pick); pickRef.current = pick;
  const sayT = useRef<ReturnType<typeof setTimeout>[]>([]);

  const load = useCallback(async () => {
    // anything still waiting for signal is only on this phone; a reload would hide it
    if ((await pendingCount()) > 0 && ref.current.sites.length) return;
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    try {
      const [si, lo, sh, st, se] = await Promise.all([
        sb.from("snowlog_sites").select("*").eq("active", true).order("seq"),
        sb.from("snowlog_logs").select("*").gte("at", since).order("at", { ascending: false }).limit(1000),
        sb.from("snowlog_shifts").select("*").order("started_at", { ascending: false }).limit(100),
        sb.from("snowlog_storms").select("*").order("started_at", { ascending: false }).limit(20),
        sb.from("snowlog_settings").select("*").eq("id", 1).maybeSingle(),
      ]);
      const bad = [si, lo, sh, st, se].find((r) => r.error);
      if (bad?.error) throw new Error(bad.error.message);
      setD({ sites: si.data ?? [], logs: lo.data ?? [], shifts: sh.data ?? [], storms: st.data ?? [], hours: se.data?.check_hours ?? 2, driver: se.data?.driver ?? "Mike" });
      setErr("");
    } catch (e: any) {
      if (!ref.current.sites.length) setErr(e?.message ?? String(e));
    }
    setReady(true);
  }, [sb]);

  useEffect(() => {
    try { const c = JSON.parse(localStorage.getItem(CACHE) || "null"); if (c?.sites?.length) { ref.current = c; setD(c); setReady(true); } } catch {}
    load();
    const t = setInterval(() => setNow(Date.now()), 1000);
    const vis = () => { if (document.visibilityState === "visible") { setNow(Date.now()); load(); } };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("isola:changed", load);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); window.removeEventListener("isola:changed", load); };
  }, [load]);
  useEffect(() => { if (d.sites.length) try { localStorage.setItem(CACHE, JSON.stringify(d)); } catch {} }, [d]);

  const tell = (s: Say) => {
    sayT.current.forEach(clearTimeout); sayT.current = [];
    setFading(false); setSay(s);
    if (s.tone === "ok" || s.tone === "queued") sayT.current = [setTimeout(() => setFading(true), SAY_MS), setTimeout(() => setSay(null), SAY_MS + 500)];
  };

  // Every save carries its own id, so a replay after a dropped signal can't make a second copy.
  async function save(table: string, row: any): Promise<"ok" | "queued" | string> {
    try {
      const { error } = await sb.from(table).upsert(row, { onConflict: "id" });
      if (error) return error.message;
      return (await pendingCount()) > 0 ? "queued" : "ok";
    } catch (e: any) { return e?.message || "no connection"; }
  }
  const put = (key: "logs" | "shifts" | "storms", row: any) => setD((x) => {
    const rest = (x[key] as any[]).filter((r) => r.id !== row.id);
    const f = key === "logs" ? "at" : "started_at";
    return { ...x, [key]: [row, ...rest].sort((a, b) => +new Date(b[f]) - +new Date(a[f])) };
  });
  const drop = (key: "logs" | "shifts" | "storms", id: string) => setD((x) => ({ ...x, [key]: (x[key] as any[]).filter((r) => r.id !== id) }));

  const shift = d.shifts.find((s) => !s.ended_at) ?? null;
  const storm = d.storms.find((s) => !s.ended_at) ?? null;
  const salted = useMemo(() => checks(d.logs, "salt", d.hours, now), [d.logs, d.hours, now]);
  const cleared = useMemo(() => checks(d.logs, "clear", d.hours, now), [d.logs, d.hours, now]);
  const work: Work = tab === "clear" ? "clear" : "salt";
  const done = work === "salt" ? salted : cleared;
  const site = d.sites.find((s) => s.id === pick) ?? null;
  // off the clock, the log shows the last 12 hours
  const mine = d.logs.filter((l) => (shift ? l.shift_id === shift.id : now - +new Date(l.at) < 12 * 3600000));
  const saltStops = new Set(mine.filter((l) => isWork(l.kind, "salt")).map((l) => l.site_id)).size;

  const findMe = useCallback(async (w: Work) => {
    const p = await place();
    if (!p || p.coords.accuracy > 150 || pickRef.current) return;
    const s = nearest(ref.current.sites, checks(ref.current.logs, w, ref.current.hours, Date.now()), p.coords.latitude, p.coords.longitude);
    if (s) { setPick(s.id); setVia("gps"); }
  }, []);
  const clearSite = useCallback((w: Work) => { setPick(""); pickRef.current = ""; setClearAt(null); setHalf(false); findMe(w); }, [findMe]);
  useEffect(() => { if (clearAt && now >= clearAt) clearSite(work); }, [now, clearAt, clearSite, work]);

  function go(t: Tab, id?: string) {
    setTab(t); setClearAt(null); setSay(null); setHalf(false);
    if (id) { choose(id); } else if (clearAt || t !== tab) { setPick(""); pickRef.current = ""; if (t === "salt" || (t === "clear" && storm)) findMe(t === "salt" ? "salt" : "clear"); }
    window.scrollTo(0, 0);
  }
  function choose(id: string) { setPick(id); pickRef.current = id; setVia("hand"); setClearAt(null); setHalf(false); }

  async function log(kind: Kind) {
    const fill = !isWork(kind, "salt") && !isWork(kind, "clear");
    if (!fill && !site) return;
    const where = fill ? "fill" : "work";
    const same = d.logs.find((l) => l.kind === kind && l.site_id === (fill ? null : site!.id) && Date.now() - +new Date(l.at) < 120000);
    if (same && !(await ask({ title: "Log it again?", body: `${KIND_LABEL[kind]} was already logged at ${hhmm(same.at)}.`, confirm: "Log again" }))) return;
    const row: Log = {
      id: crypto.randomUUID(), kind, site_id: fill ? null : site!.id, shift_id: shift?.id ?? null,
      storm_id: isWork(kind, "clear") ? storm?.id ?? null : null, driver: d.driver,
      amount: isWork(kind, "salt") ? (half ? "half" : "full") : null, note: null, at: new Date().toISOString(), truck: shift?.truck ?? null,
    };
    setClearAt(null);
    const name = `${KIND_LABEL[kind]}${row.amount === "half" ? " (half)" : ""}${fill ? "" : " · " + street(site!.address)} · ${hhmm(row.at)}`;
    tell({ where, text: "Saving…", tone: "wait" });
    setBusy(true); put("logs", row);
    const r = await save("snowlog_logs", row);
    setBusy(false);
    if (r !== "ok" && r !== "queued") { drop("logs", row.id); return tell({ where, text: `Not saved. ${r}. Tap again.`, tone: "bad" }); }
    tell({ where, text: r === "ok" ? `✓ ${name}` : `✓ Saved on phone, will sync · ${name}`, tone: r });
    if (!fill && pickRef.current === row.site_id) setClearAt(Date.now() + CLEAR_MS);
    // keep where the phone was with the entry, and learn the property's spot so GPS can bring it up
    place().then((p) => {
      if (!p) return;
      const at = { lat: p.coords.latitude, lng: p.coords.longitude };
      const got = { ...at, accuracy_m: Math.round(p.coords.accuracy) };
      setD((x) => ({ ...x, logs: x.logs.map((l) => (l.id === row.id ? { ...l, ...got } : l)) }));
      sb.from("snowlog_logs").update(got).eq("id", row.id).then(() => {});
      if (fill || p.coords.accuracy > 60) return;
      setD((x) => ({ ...x, sites: x.sites.map((s) => (s.id === row.site_id ? { ...s, ...at } : s)) }));
      sb.from("snowlog_sites").update(at).eq("id", row.site_id!).then(() => {});
    });
  }

  async function saveShift(row: Shift, msg: string) {
    const before = d.shifts.find((s) => s.id === row.id);
    setBusy(true); put("shifts", row);
    const r = await save("snowlog_shifts", row);
    setBusy(false);
    if (r !== "ok" && r !== "queued") { before ? put("shifts", before) : drop("shifts", row.id); tell({ where: "shift", text: `Not saved. ${r}`, tone: "bad" }); return false; }
    tell({ where: "shift", text: r === "ok" ? `✓ ${msg}` : `✓ ${msg}. Saved on phone, will sync`, tone: r });
    return true;
  }
  const start = (truck: string) => saveShift({ id: crypto.randomUUID(), driver: d.driver, truck, started_at: new Date().toISOString(), ended_at: null, paused_at: null, paused_ms: 0 }, `Clocked in · Truck #${truck}`);
  const resumed = (s: Shift, t: number): Shift => ({ ...s, paused_ms: Number(s.paused_ms) + (s.paused_at ? t - +new Date(s.paused_at) : 0), paused_at: null });
  const pause = () => shift && saveShift(shift.paused_at ? resumed(shift, Date.now()) : { ...shift, paused_at: new Date().toISOString() }, shift.paused_at ? "Back on the clock" : "Paused");
  async function end(notes: string) {
    if (!shift) return "";
    const t = Date.now();
    const done: Shift = { ...resumed(shift, t), ended_at: new Date(t).toISOString(), notes: notes.trim() || null };
    if (!(await saveShift(done, "Shift ended"))) return "Not saved. Try again.";
    setEnding(false); openReport(done);
    return "";
  }
  async function openReport(s: Shift) {
    const mine = ref.current.logs.filter((l) => l.shift_id === s.id);
    if (Date.now() - +new Date(s.started_at) < 13 * 86400000) return setReport({ s, logs: mine });
    const { data, error } = await sb.from("snowlog_logs").select("*").eq("shift_id", s.id);
    if (error) return void ask({ title: "Couldn't load that shift", body: error.message, confirm: "OK" });
    setReport({ s, logs: (data as Log[]) ?? [] });
  }
  async function stormTo(on: boolean) {
    if (!on && !(await ask({ title: "End this storm?", body: "The clearing checklist closes. Your logs stay.", confirm: "End storm" }))) return;
    const row: Storm = on ? { id: crypto.randomUUID(), started_at: new Date().toISOString(), ended_at: null } : { ...storm!, ended_at: new Date().toISOString() };
    const before = storm; put("storms", row);
    const r = await save("snowlog_storms", row);
    if (r !== "ok" && r !== "queued") { before ? put("storms", before) : drop("storms", row.id); return tell({ where: "work", text: `Not saved. ${r}`, tone: "bad" }); }
    if (on) findMe("clear"); else { setPick(""); setClearAt(null); }
  }
  async function setHours(h: number) {
    const old = d.hours; setD((x) => ({ ...x, hours: h }));
    const { error } = await sb.from("snowlog_settings").update({ check_hours: h }).eq("id", 1);
    if (error) { setD((x) => ({ ...x, hours: old })); await ask({ title: "Not saved", body: error.message, confirm: "OK" }); }
  }

  const Line = ({ where }: { where: Say["where"] }) => (
    <div role="status" aria-live="polite">{say?.where === where ? <p className={`say ${say.tone} ${fading ? "out" : ""}`}>{say.text}</p> : null}</div>
  );
  const Picker = ({ value, onPick, marks, shop }: { value: string; onPick: (id: string) => void; marks: Map<string, Check>; shop?: boolean }) => {
    const routes = [...new Set(stops(d.sites).map((s) => s.route))];
    return (
      <select className="line" value={value} onChange={(e) => onPick(e.target.value)}>
        <option value="">Select a property…</option>
        {shop ? d.sites.filter((s) => s.is_shop).map((s) => <option key={s.id} value={s.id}>{s.address}</option>) : null}
        {routes.map((r) => (
          <optgroup key={r} label={r}>{stops(d.sites).filter((s) => s.route === r).map((s) => <option key={s.id} value={s.id}>{optionText(s, marks.get(s.id))}</option>)}</optgroup>
        ))}
      </select>
    );
  };

  const siteName = (id: string | null) => d.sites.find((s) => s.id === id)?.address ?? "Property";
  const chip = (l: Log) => (
    <button key={l.id} className="chip" onClick={() => setFix(l)}>{KIND_LABEL[l.kind]} · {now - +new Date(l.at) > 18 * 3600000 ? `${mmdd(l.at)} ` : ""}{hhmm(l.at)}{l.amount === "half" ? " · half" : ""}{l.note ? ` · ${l.note}` : ""}</button>
  );

  const workCard = () => {
    const last = d.logs.find((l) => l.site_id && isWork(l.kind, work));
    const next = nextUp(d.sites, done, last?.site_id ?? null);
    const here = site ? d.logs.filter((l) => l.site_id === site.id && isWork(l.kind, work) && now - +new Date(l.at) < 12 * 3600000) : [];
    const left = clearAt ? Math.min(CLEAR_MS / 1000, Math.max(0, Math.ceil((clearAt - now) / 1000))) : 0;
    const v = work === "salt" ? "Salted" : "Cleared";
    return (
      <section className={`card ${work === "salt" ? "o" : "b"} stack`}>
        <h2>{work === "salt" ? "Salt" : "Clearing"}</h2>
        {site ? (
          <>
            <div>
              <h3 className="site">{site.address}</h3>
              <p className="mut">{[site.note, via === "gps" ? "Found by GPS. Check it's right." : null].filter(Boolean).join(" · ")}</p>
            </div>
            {here.length ? <div className="chips">{here.map(chip)}</div> : null}
            {work === "salt" ? (
              <div className="seg" role="group" aria-label="Application size">
                <button aria-pressed={!half} onClick={() => setHalf(false)}>Full</button>
                <button aria-pressed={half} onClick={() => setHalf(true)}>Half</button>
              </div>
            ) : null}
            <div className="two">
              <button className="big or" disabled={busy} onClick={() => log(lotOf(work))}>{v} parking lot(s)</button>
              <button className="big" disabled={busy} onClick={() => log(walkOf(work))}>{v} walkways</button>
            </div>
          </>
        ) : next ? (
          <button className="next" onClick={() => choose(next.id)}>
            <span className="mut">Next up · {next.route}</span><br /><span className="cond" style={{ fontSize: 24 }}>{next.address}</span>
          </button>
        ) : d.sites.length ? <p>Every property is done in the last {d.hours} hour{d.hours === 1 ? "" : "s"}.</p> : null}
        {!shift ? <p className="mut">You're not on the clock. This will save without a shift.</p> : null}
        <Line where="work" />
        {clearAt ? (
          <div className="row"><span className="mut">Moving on in {left}s</span>
            <span><button className="txt" onClick={() => setClearAt(null)}>Stay here</button><button className="txt" onClick={() => clearSite(work)}>Next now</button></span></div>
        ) : null}
        {site && here[0] ? <button className="line" style={{ textAlign: "center", fontWeight: 600 }} onClick={() => { setClearAt(null); setNoteId(here[0].id); }}>{here[0].note ? "Change note" : "Add a note by voice"}</button> : null}
        <div className="sep" />
        <label className="f">Or choose a property{Picker({ value: pick, onPick: choose, marks: done })}</label>
      </section>
    );
  };

  const shiftLog = (logs: Log[]) => {
    const ids = [...new Set(logs.filter((l) => l.site_id).map((l) => l.site_id!))];
    const fills = logs.filter((l) => !l.site_id);
    if (!logs.length) return <p className="mut">Nothing logged yet.</p>;
    return (
      <div className="stack">
        {ids.map((id) => (
          <details key={id} className="line"><summary style={{ minHeight: 34, lineHeight: "34px", fontWeight: 600 }}>{siteName(id)}</summary><div className="chips" style={{ padding: "8px 0" }}>{logs.filter((l) => l.site_id === id).map(chip)}</div></details>
        ))}
        {fills.length ? <div className="chips">{fills.map(chip)}</div> : null}
      </div>
    );
  };

  const target = d.sites.find((s) => s.id === dir);
  const homeMarks = storm ? new Map([...salted, ...cleared].map(([k]) => [k, pickLatest(salted.get(k), cleared.get(k))] as const)) : salted;

  return (
    <div className="sl">
      <header><div className="hd">
        <span className="mark">THM<small>Snow</small></span>
        <button className="txt" onClick={() => setSetup(true)}>Settings</button>
        <Link className="txt" href="/home">Isola</Link>
      </div></header>

      <main className="wrap">
        {err ? <section className="card stack"><h3>Couldn&apos;t load</h3><p className="mut">{err}</p><button className="big sm" onClick={load}>Try again</button></section> : null}
        {!ready ? <p className="mut">Loading…</p> : null}

        {ready && !err && tab === "home" ? (<>
          <section className="card w stack">
            {shift ? (
              <div className="row">
                <div>
                  <p className="mut" style={{ color: shift.paused_at ? "#ffc46b" : "#6fe0a5", fontWeight: 600 }}>{shift.paused_at ? "Paused" : "On the clock"}</p>
                  <div className="cond" style={{ fontSize: 40 }}>{dur(shiftMs(shift, now))}</div>
                  <p className="mut">Clocked in {mmdd(shift.started_at)}, {hhmm(shift.started_at)}</p>
                  <button className="txt" style={{ padding: 0 }} onClick={() => setTruckOpen(true)}>{shift.truck ? `Truck #${shift.truck} · change` : "Pick a truck"}</button>
                </div>
                <div className="stack" style={{ width: 124 }}>
                  <button className="big sm rd" disabled={busy} onClick={() => setEnding(true)}>End</button>
                  <button className="big sm" disabled={busy} onClick={pause}>{shift.paused_at ? "Resume" : "Pause"}</button>
                </div>
              </div>
            ) : (<><h2>Hi, {d.driver}</h2><button className="big gr" disabled={busy} onClick={() => setTruckOpen(true)}>Start shift</button></>)}
            <Line where="shift" />
          </section>
          <div className="two">
            <button className="card o" style={{ textAlign: "left" }} onClick={() => go("salt")}><span className="cond" style={{ fontSize: 26 }}>Salt</span><br /><span className="mut">{saltStops} stop{saltStops === 1 ? "" : "s"} salted</span></button>
            <button className="card b" style={{ textAlign: "left" }} onClick={() => go("clear")}><span className="cond" style={{ fontSize: 26 }}>Clearing</span><br /><span className="mut">{storm ? `Storm since ${hhmm(storm.started_at)}` : "No storm right now"}</span></button>
          </div>
          <section className="card stack">
            <h2>Directions</h2>
            <label className="f">Pick a property{Picker({ value: dir, onPick: setDir, marks: homeMarks, shop: true })}</label>
            {target ? (<>
              <a className="big gr sm" style={{ display: "grid", placeItems: "center", textDecoration: "none" }} target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(target.is_shop ? "4 Murad St, Cranston, RI" : target.address)}`}>Go</a>
              {!target.is_shop ? <button className="big sm" onClick={() => { setDir(""); go("salt", target.id); }}>Log salt here</button> : null}
            </>) : null}
          </section>
        </>) : null}

        {ready && !err && tab === "salt" ? (<>
          {workCard()}
          <section className="card b stack">
            <h2>Salt fill-up / empty</h2>
            <div className="two">
              <button className="big or sm" disabled={busy} onClick={() => log("fill_sander")}>Sander</button>
              <button className="big sm" disabled={busy} onClick={() => log("load_bags")}>Bags</button>
              <button className="big gy sm wide" disabled={busy} onClick={() => log("empty_sander")}>Emptied sander</button>
            </div>
            <Line where="fill" />
            {mine.some((l) => !l.site_id) ? <div className="chips">{mine.filter((l) => !l.site_id).map(chip)}</div> : null}
          </section>
          <section className="card stack">
            <h2>Shift log</h2>
            <p className="mut">{saltStops} propert{saltStops === 1 ? "y" : "ies"} salted. Tap an entry to fix it.</p>
            {shiftLog(mine.filter((l) => isWork(l.kind, "salt")))}
          </section>
        </>) : null}

        {ready && !err && tab === "clear" ? (storm ? (<>
          {workCard()}
          <section className="card stack">
            <div className="row"><h2>This storm</h2><button className="txt" onClick={() => stormTo(false)}>End storm</button></div>
            {(() => { const s = d.logs.filter((l) => l.storm_id === storm.id); const n = new Set(s.map((l) => l.site_id)).size;
              return (<><p className="mut">Started {mmdd(storm.started_at)}, {hhmm(storm.started_at)} · {n} of {stops(d.sites).length} cleared</p>{shiftLog(s)}</>); })()}
          </section>
        </>) : (
          <section className="card stack"><h2>No storm in progress</h2><p className="mut">Start one to open the clearing checklist.</p><button className="big sm" onClick={() => stormTo(true)}>Start storm</button><Line where="work" /></section>
        )) : null}

        {ready && !err && tab === "logs" ? (<>
          <h2>My logs</h2>
          {(() => { const loose = d.logs.filter((l) => !l.shift_id); return loose.length ? (
            <section className="card stack"><div><h3 style={{ fontSize: 22 }}>Off the clock</h3><p className="mut">Logged with no shift running, last 14 days. Tap an entry to fix it.</p></div>{shiftLog(loose)}</section>
          ) : null; })()}
          {d.shifts.length ? d.shifts.map((s) => (
            <ShiftCard key={s.id} s={s} now={now} logs={d.logs} sb={sb} view={shiftLog} onFix={() => setFixShift(s)} onReport={() => openReport(s)} />
          )) : <p className="mut">Your shifts show up here once you clock in.</p>}
        </>) : null}
      </main>

      <nav className="tabs"><div>
        {([["home", "Home"], ["salt", "Salt"], ["clear", "Clearing"], ["logs", "My Logs"]] as [Tab, string][]).map(([k, l]) => (
          <button key={k} aria-current={tab === k ? "page" : undefined} onClick={() => go(k)}>{l}</button>
        ))}
      </div></nav>

      {fix ? <FixLog l={fix} sites={d.sites} close={() => setFix(null)}
        save={async (row) => { const r = await save("snowlog_logs", row); if (r !== "ok" && r !== "queued") return r; put("logs", row); setFix(null); return ""; }}
        remove={async () => { const { error } = await sb.from("snowlog_logs").delete().eq("id", fix.id); if (error) return error.message; drop("logs", fix.id); setFix(null); return ""; }} /> : null}
      {fixShift ? <FixShift s={fixShift} close={() => setFixShift(null)} save={async (row) => { if (await saveShift(row, "Shift fixed")) setFixShift(null); else return "Not saved. Try again."; return ""; }} /> : null}
      {truckOpen ? <Sheet title="Which truck are you using?" close={() => setTruckOpen(false)}>
        {TRUCKS.map((g) => (
          <div key={g.group} className="stack">
            <p className="mut" style={{ fontWeight: 600 }}>{g.group}</p>
            {g.list.map((t) => (
              <button key={t.no} className={`truck ${g.tone}`} disabled={busy} aria-current={shift?.truck === t.no || undefined}
                onClick={() => { setTruckOpen(false); if (!shift) start(t.no); else if (shift.truck !== t.no) saveShift({ ...shift, truck: t.no }, `Truck #${t.no}`); }}>
                <span>#{t.no} - {t.name}{shift?.truck === t.no ? " ✓" : ""}</span>{t.salter ? <small>{t.salter}</small> : null}
              </button>
            ))}
          </div>
        ))}
      </Sheet> : null}
      {noteId ? (() => { const l = d.logs.find((x) => x.id === noteId); return l ? <NoteSheet l={l} name={siteName(l.site_id)} close={() => setNoteId(null)}
        save={async (note) => { const row = { ...l, note }; const r = await save("snowlog_logs", row); if (r !== "ok" && r !== "queued") return `Not saved. ${r}`; put("logs", row); setNoteId(null); tell({ where: "work", text: r === "ok" ? "✓ Note saved" : "✓ Note saved on phone, will sync", tone: r }); return ""; }} /> : null; })() : null}
      {ending && shift ? <EndShift worked={dur(shiftMs(shift, now))} notes={shift.notes ?? ""} end={end} close={() => setEnding(false)} /> : null}
      {report ? (() => { const text = shiftReport(report.s, report.logs, d.sites, now); return (
        <Sheet title="Shift report" close={() => setReport(null)}>
          <pre className="rep">{text}</pre>
          <div className="two">
            <button className="big sm gr" onClick={() => { if (navigator.share) navigator.share({ text }).catch(() => {}); else copyText(text, "Report copied"); }}>Share</button>
            <button className="big sm" onClick={() => copyText(text, "Report copied")}>Copy</button>
          </div>
        </Sheet>); })() : null}
      {setup ? <Sheet title="Settings" close={() => setSetup(false)}>
        <p style={{ fontWeight: 600 }}>Keep the ✅ next to a property for</p>
        <div className="seg" role="group" aria-label="Check mark hours">{[1, 2, 3, 4].map((h) => <button key={h} aria-pressed={d.hours === h} onClick={() => setHours(h)}>{h} hr</button>)}</div>
      </Sheet> : null}
    </div>
  );
}

function pickLatest(a?: Check, b?: Check): Check { return !a ? b! : !b ? a : +new Date(a.at) >= +new Date(b.at) ? a : b; }

function Sheet({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && close(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [close]);
  return (
    <div className="ov" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sheet stack" role="dialog" aria-modal="true" aria-label={title}><div className="row"><h2>{title}</h2><button className="txt" onClick={close}>Close</button></div>{children}</div>
    </div>
  );
}

function FixLog({ l, sites, close, save, remove }: { l: Log; sites: Site[]; close: () => void; save: (l: Log) => Promise<string>; remove: () => Promise<string> }) {
  const [r, setR] = useState(l); const [t, setT] = useState(toLocal(l.at)); const [sure, setSure] = useState(false); const [msg, setMsg] = useState("");
  const swap: Kind[] = l.site_id ? (isWork(l.kind, "salt") ? ["salt_lot", "salt_walk"] : ["clear_lot", "clear_walk"]) : ["fill_sander", "load_bags", "empty_sander"];
  return (
    <Sheet title="Fix entry" close={close}>
      <label className="f">What<select className="line" value={r.kind} onChange={(e) => setR({ ...r, kind: e.target.value as Kind })}>{swap.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
      {l.site_id ? <label className="f">Property<select className="line" value={r.site_id!} onChange={(e) => setR({ ...r, site_id: e.target.value })}>{stops(sites).map((s) => <option key={s.id} value={s.id}>{s.address}</option>)}</select></label> : null}
      {isWork(l.kind, "salt") ? <div className="seg" role="group" aria-label="Application size">{(["full", "half"] as const).map((a) => <button key={a} aria-pressed={r.amount === a} onClick={() => setR({ ...r, amount: a })}>{a === "full" ? "Full" : "Half"}</button>)}</div> : null}
      <label className="f">Time<input className="line" type="datetime-local" value={t} onChange={(e) => setT(e.target.value)} /></label>
      <Talk label="Note" v={r.note ?? ""} set={(f) => setR((x) => ({ ...x, note: f(x.note ?? "") || null }))} />
      {msg ? <p className="say bad">{msg}</p> : null}
      <button className="big sm gr" disabled={!t} onClick={async () => setMsg(await save({ ...r, at: t === toLocal(l.at) ? l.at : new Date(t).toISOString() }))}>Save</button>
      <button className="txt" style={{ color: "#ff8d8d" }} onClick={async () => { if (!sure) return setSure(true); setMsg(await remove()); }}>{sure ? "Tap again to delete" : "Delete entry"}</button>
    </Sheet>
  );
}

/** A note box you can talk into. Falls back to the keyboard's own mic where the browser can't listen. */
function Talk({ label, v, set }: { label: string; v: string; set: (f: (x: string) => string) => void }) {
  return (
    <div className="stack">
      <label className="f">{label}<textarea className="line" rows={3} value={v} onChange={(e) => { const t = e.target.value; set(() => t); }} /></label>
      <Dictate big="big sm" hasText={!!v.trim()} onText={(t) => set((x) => x + t)} fallback={<p className="mut">To talk instead of type, tap the box, then the mic on your keyboard.</p>} />
    </div>
  );
}

function NoteSheet({ l, name, close, save }: { l: Log; name: string; close: () => void; save: (n: string | null) => Promise<string> }) {
  const [v, setV] = useState(l.note ?? ""); const [msg, setMsg] = useState("");
  return (
    <Sheet title="Note" close={close}>
      <p className="mut">{name} · {KIND_LABEL[l.kind]} · {hhmm(l.at)}</p>
      <Talk label="Note" v={v} set={setV} />
      {msg ? <p className="say bad">{msg}</p> : null}
      <button className="big sm gr" onClick={async () => setMsg(await save(v.trim() || null))}>Save note</button>
    </Sheet>
  );
}

function EndShift({ worked, notes, end, close }: { worked: string; notes: string; end: (n: string) => Promise<string>; close: () => void }) {
  const [v, setV] = useState(notes); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  return (
    <Sheet title="End your shift?" close={close}>
      <p>{worked} on the clock.</p>
      <Talk label="Shift notes" v={v} set={setV} />
      {msg ? <p className="say bad">{msg}</p> : null}
      <button className="big sm rd" disabled={busy} onClick={async () => { setBusy(true); const m = await end(v); if (m) { setMsg(m); setBusy(false); } }}>End shift</button>
    </Sheet>
  );
}

function FixShift({ s, close, save }: { s: Shift; close: () => void; save: (s: Shift) => Promise<string> }) {
  const [a, setA] = useState(toLocal(s.started_at)); const [b, setB] = useState(s.ended_at ? toLocal(s.ended_at) : "");
  const [p, setP] = useState(String(Math.round(Number(s.paused_ms) / 60000))); const [nt, setNt] = useState(s.notes ?? ""); const [msg, setMsg] = useState("");
  return (
    <Sheet title="Fix shift" close={close}>
      <label className="f">Clocked in<input className="line" type="datetime-local" value={a} onChange={(e) => setA(e.target.value)} /></label>
      {s.ended_at ? <label className="f">Clocked out<input className="line" type="datetime-local" value={b} onChange={(e) => setB(e.target.value)} /></label> : null}
      <label className="f">Minutes paused<input className="line" inputMode="numeric" value={p} onChange={(e) => setP(e.target.value.replace(/\D/g, ""))} /></label>
      <Talk label="Shift notes" v={nt} set={setNt} />
      {msg ? <p className="say bad">{msg}</p> : null}
      <button className="big sm gr" onClick={async () => {
        if (!a || (s.ended_at && !b)) return setMsg("Fill in both times.");
        const row = { ...s, notes: nt.trim() || null, started_at: a === toLocal(s.started_at) ? s.started_at : new Date(a).toISOString(), ended_at: !s.ended_at ? null : b === toLocal(s.ended_at) ? s.ended_at : new Date(b).toISOString(), paused_ms: p === String(Math.round(Number(s.paused_ms) / 60000)) ? s.paused_ms : Number(p || 0) * 60000 };
        if (+new Date(row.ended_at ?? Date.now()) < +new Date(row.started_at)) return setMsg("Clock out has to be after clock in.");
        setMsg(await save(row));
      }}>Save</button>
    </Sheet>
  );
}

function ShiftCard({ s, now, logs, sb, view, onFix, onReport }: { s: Shift; now: number; logs: Log[]; sb: ReturnType<typeof createClient>; view: (l: Log[]) => React.ReactNode; onFix: () => void; onReport: () => void }) {
  const [old, setOld] = useState<Log[] | null>(null);
  const [open, setOpen] = useState(false);
  const recent = now - +new Date(s.started_at) < 13 * 86400000;
  useEffect(() => { if (open && !recent && !old) sb.from("snowlog_logs").select("*").eq("shift_id", s.id).order("at", { ascending: false }).then(({ data }) => setOld((data as Log[]) ?? [])); }, [open, recent, old, sb, s.id]);
  const mine = recent ? logs.filter((l) => l.shift_id === s.id) : old ?? [];
  return (
    <section className="card stack">
      <div className="row">
        <div><h3 style={{ fontSize: 22 }}>{mmdd(s.started_at)} · {hhmm(s.started_at)} to {s.ended_at ? hhmm(s.ended_at) : "now"}</h3><p className="mut">{[s.truck ? `Truck #${s.truck}` : null, recent ? `${mine.length} entr${mine.length === 1 ? "y" : "ies"}` : null].filter(Boolean).join(" · ")}</p></div>
        <div className="cond" style={{ fontSize: 26 }}>{dur(shiftMs(s, now))}</div>
      </div>
      <div><button className="txt" style={{ paddingLeft: 0 }} onClick={() => setOpen(!open)}>{open ? "Hide log" : "View log"}</button><button className="txt" onClick={onReport}>Report</button><button className="txt" onClick={onFix}>Fix shift</button></div>
      {open ? <>{view(mine)}{s.notes ? <p><span className="mut">Shift notes</span><br />{s.notes}</p> : null}</> : null}
    </section>
  );
}
