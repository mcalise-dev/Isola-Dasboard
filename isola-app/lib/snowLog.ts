// THM snow log: the rules, kept free of React so they can be tested on their own.
export type Site = { id: string; route: string; seq: number; address: string; note?: string | null; is_shop: boolean; active: boolean; lat?: number | null; lng?: number | null };
export type Kind = "salt_lot" | "salt_walk" | "clear_lot" | "clear_walk" | "fill_sander" | "load_bags" | "empty_sander";
export type Log = { id: string; kind: Kind; site_id: string | null; shift_id: string | null; storm_id: string | null; driver: string; amount: "full" | "half" | null; note?: string | null; at: string; truck?: string | null; lat?: number | null; lng?: number | null; accuracy_m?: number | null };
export type Shift = { id: string; driver: string; truck: string | null; started_at: string; ended_at: string | null; paused_at: string | null; paused_ms: number; notes?: string | null };
export type Storm = { id: string; started_at: string; ended_at: string | null };
export type Work = "salt" | "clear";

export const KIND_LABEL: Record<Kind, string> = {
  salt_lot: "Parking lot(s) salted", salt_walk: "Walkways salted",
  clear_lot: "Parking lot(s) cleared", clear_walk: "Walkways cleared",
  fill_sander: "Sander filled", load_bags: "Bags loaded", empty_sander: "Sander emptied",
};
export const lotOf = (w: Work): Kind => (w === "salt" ? "salt_lot" : "clear_lot");
export const walkOf = (w: Work): Kind => (w === "salt" ? "salt_walk" : "clear_walk");
export const isWork = (k: Kind, w: Work) => k === lotOf(w) || k === walkOf(w);

export const hhmm = (iso: string) => { const d = new Date(iso); return String(d.getHours()).padStart(2, "0") + String(d.getMinutes()).padStart(2, "0"); };
export const mmdd = (iso: string) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}`; };
export const street = (a: string) => a.replace(/,?\s*(East Providence|North Providence|North Kingstown|East Greenwich|Providence|Woonsocket|Cumberland|Lincoln|Smithfield|Johnston|Pawtucket|Cranston|Warwick)?,?\s*RI$/i, "");

export function shiftMs(s: Shift, now: number) {
  const end = s.ended_at ? +new Date(s.ended_at) : now;
  const paused = Number(s.paused_ms || 0) + (s.paused_at && !s.ended_at ? now - +new Date(s.paused_at) : 0);
  return Math.max(0, end - +new Date(s.started_at) - paused);
}
export const dur = (ms: number) => `${Math.floor(ms / 3600000)}h ${String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0")}m`;

export type Check = { at: string; lot: boolean; walk: boolean };
/** Which properties earn a check mark right now: logged inside the last `hours`. */
export function checks(logs: Log[], work: Work, hours: number, now: number): Map<string, Check> {
  const out = new Map<string, Check>();
  const since = now - hours * 3600000;
  for (const l of logs) {
    if (!l.site_id || !isWork(l.kind, work)) continue;
    const t = +new Date(l.at);
    if (t <= since) continue;
    const c = out.get(l.site_id) ?? { at: l.at, lot: false, walk: false };
    if (t > +new Date(c.at)) c.at = l.at;
    if (l.kind === lotOf(work)) c.lot = true; else c.walk = true;
    out.set(l.site_id, c);
  }
  return out;
}
export function optionText(s: Site, c?: Check) {
  if (!c) return s.address;
  const part = c.lot && c.walk ? "" : c.lot ? " Lot" : " Walks";
  return `✅ ${hhmm(c.at)}${part} · ${s.address}`;
}

const bySeq = (a: Site, b: Site) => a.seq - b.seq;
export const stops = (sites: Site[]) => sites.filter((s) => s.active && !s.is_shop).sort(bySeq);

/** The next unchecked stop: the rest of this route, back to its start, then the following routes. */
export function nextUp(sites: Site[], done: Map<string, unknown>, lastId: string | null): Site | null {
  const all = stops(sites);
  const i = all.findIndex((s) => s.id === lastId);
  const order = i < 0 ? all : [...all.slice(i + 1), ...all.slice(0, i)];
  const open = order.filter((s) => !done.has(s.id));
  const route = i < 0 ? null : all[i].route;
  return open.find((s) => s.route === route) ?? open[0] ?? null;
}

export function metres(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = Math.PI / 180, x = (bLng - aLng) * r * Math.cos(((aLat + bLat) / 2) * r), y = (bLat - aLat) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
}
/** Closest unchecked stop within 200 m of the phone. */
export function nearest(sites: Site[], done: Map<string, unknown>, lat: number, lng: number): Site | null {
  let best: Site | null = null, bd = 200;
  for (const s of stops(sites)) {
    if (s.lat == null || s.lng == null) continue;
    const d = metres(lat, lng, s.lat, s.lng);
    if (d < bd) { best = s; bd = d; }
  }
  return best && !done.has(best.id) ? best : null;
}

export type Truck = { no: string; name: string; salter?: string };
export const TRUCKS: { group: string; tone: "or" | ""; list: Truck[] }[] = [
  { group: "Plow / Salt Trucks", tone: "or", list: [
    { no: "4", name: "2026 F550 (SNG)", salter: "3.0yd Salter" },
    { no: "11", name: "2019 F550 (SNG)", salter: "3.0yd Salter" },
    { no: "46", name: "2020 F550 (SNG)", salter: "3.0yd Salter" },
    { no: "6", name: "2019 F250 (Extended Cab)", salter: "2.0yd Salter" },
    { no: "2", name: "2019 F250 (Crew Cab)", salter: "1.5yd Salter" },
  ] },
  { group: "Shovel Trucks", tone: "", list: [
    { no: "5", name: "2017 Chevy 2500" },
    { no: "15", name: "2017 Ford F150" },
  ] },
];

const truckName = (no: string | null | undefined) => {
  const t = TRUCKS.flatMap((g) => g.list).find((x) => x.no === no);
  return no ? `#${no}${t ? ` ${t.name}` : ""}` : "";
};
const n = (c: number, one: string, many = one + "s") => `${c} ${c === 1 ? one : many}`;
/** Plain-text record of a shift, by property in the order they were reached. Made to be copied or texted. */
export function shiftReport(s: Shift, all: Log[], sites: Site[], now: number): string {
  const logs = [...all].sort((a, b) => +new Date(a.at) - +new Date(b.at));
  const name = (id: string | null) => sites.find((x) => x.id === id)?.address ?? "Property";
  const trucks = [...new Set([...logs.map((l) => l.truck), s.truck].filter(Boolean))].map(truckName);
  const paused = Number(s.paused_ms || 0) + (s.paused_at && !s.ended_at ? now - +new Date(s.paused_at) : 0);
  const out = [
    `THM Snow: ${s.driver}, ${mmdd(s.started_at)}`,
    `${hhmm(s.started_at)} to ${s.ended_at ? hhmm(s.ended_at) : "now"} · ${dur(shiftMs(s, now))} worked${paused >= 60000 ? ` · ${dur(paused)} paused` : ""}`,
  ];
  if (trucks.length) out.push(`Truck ${trucks.join(", then ")}`);
  for (const [w, title] of [["salt", "SALTED"], ["clear", "CLEARED"]] as [Work, string][]) {
    const mine = logs.filter((l) => isWork(l.kind, w));
    if (!mine.length) continue;
    const lots = mine.filter((l) => l.kind === lotOf(w)).length;
    out.push("", `${title}: ${n(new Set(mine.map((l) => l.site_id)).size, "property", "properties")} · ${n(lots, "lot")} · ${n(mine.length - lots, "walkway")}`);
    for (const id of new Set(mine.map((l) => l.site_id))) {
      const each = mine.filter((l) => l.site_id === id).map((l) => `  ${l.kind === lotOf(w) ? "Parking lot(s)" : "Walkways"} · ${hhmm(l.at)}${l.amount ? ` · ${l.amount}` : ""}${l.note ? ` · ${l.note}` : ""}`);
      out.push(name(id), ...each);
    }
  }
  const fills = logs.filter((l) => !l.site_id);
  if (fills.length) { out.push("", "FILL-UPS / EMPTIES"); for (const l of fills) out.push(`${hhmm(l.at)}  ${KIND_LABEL[l.kind]}${l.note ? ` · ${l.note}` : ""}`); }
  if (s.notes) out.push("", "NOTES", s.notes);
  if (!logs.length) out.push("", "Nothing logged.");
  return out.join("\n");
}
