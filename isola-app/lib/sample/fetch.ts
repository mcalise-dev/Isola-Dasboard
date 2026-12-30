// PREVIEW ONLY. Answers every database call in the browser from made-up rows. Nothing reaches
// the real database: there is no network call in this file. Never merge to main.
import { db, rpc, newId } from "./data";

const reply = (body: any, status = 200, headers: Record<string, string> = {}) =>
  new Response(body === null || status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const lit = (v: string) => v.replace(/^"|"$/g, "");
function test(row: any, col: string, expr: string): boolean {
  let not = false;
  if (expr.startsWith("not.")) { not = true; expr = expr.slice(4); }
  const i = expr.indexOf("."); const op = expr.slice(0, i); const raw = expr.slice(i + 1); const v = row[col];
  const cmp = () => (typeof v === "number" ? v - Number(raw) : String(v) < raw ? -1 : String(v) > raw ? 1 : 0);
  let ok = true;
  if (op === "is") ok = raw === "null" ? v == null : String(v) === raw;
  else if (op === "eq") ok = String(v) === raw;
  else if (op === "neq") ok = v != null && String(v) !== raw;
  else if (op === "in") ok = raw.replace(/^\(|\)$/g, "").split(",").map(lit).includes(String(v));
  else if (op === "gt") ok = v != null && cmp() > 0;
  else if (op === "gte") ok = v != null && cmp() >= 0;
  else if (op === "lt") ok = v != null && cmp() < 0;
  else if (op === "lte") ok = v != null && cmp() <= 0;
  return not ? !ok : ok;
}
const SKIP = new Set(["select", "order", "limit", "offset", "on_conflict", "columns", "or", "and"]);
function embed(row: any, select: string) {
  const out = { ...row };
  if (/(^|,)\s*jobs(!\w+)?\(/.test(select)) out.jobs = db.jobs.find((j) => j.id === row.job_id) ?? null;
  if (/(^|,)\s*customers(!\w+)?\(/.test(select)) out.customers = db.customers.find((c) => c.id === row.customer_id) ?? null;
  return out;
}

export const sampleFetch: typeof fetch = async (input, init) => {
  const isReq = typeof Request !== "undefined" && input instanceof Request;
  const url = new URL(isReq ? (input as Request).url : String(input));
  const method = (init?.method ?? (isReq ? (input as Request).method : "GET")).toUpperCase();
  const h = new Headers(init?.headers ?? (isReq ? (input as Request).headers : undefined));
  const path = url.pathname;
  // ?off=1 acts like no signal, ?off=0 brings it back
  const off = new URLSearchParams(location.search).get("off"); if (off) sessionStorage.setItem("sample.off", off);
  if (sessionStorage.getItem("sample.off") === "1") throw new TypeError("Failed to fetch");
  if (path.includes("/auth/v1/")) return reply({ message: "Sample preview" }, 401);
  if (path.endsWith("/functions/v1/crew-accounts")) {
    // same checks as the real function, on made-up people; a password is checked for length and then forgotten
    const b = JSON.parse(String(init?.body ?? "{}")); const L = db.app_users; const bad = (m: string) => reply({ error: m }, 400);
    const me = L.find((x) => x.user_id === b.user_id && x.role === "crew");
    const nm = String(b.username ?? me?.username ?? "").toLowerCase().replace(/[^a-z0-9._-]/g, "");
    if (b.action !== "status" && L.some((x) => x.username === nm && x !== me)) return bad(`"${nm}" is already used`);
    if (b.password && b.password.length < 8) return bad("Password needs at least 8 characters");
    if (b.action === "create") { L.push({ user_id: newId(), role: "crew", worker_id: b.worker_id, username: nm, active: true }); return reply({ ok: true, username: nm }); }
    if (!me) return bad("Crew login not found");
    if (b.action === "update") { me.username = nm; return reply({ ok: true, username: nm, signed_out: true }); }
    if (b.action === "on" || b.action === "off") { me.active = b.action === "on"; return reply({ ok: true }); }
    return reply({ ok: true, banned: !me.active, last_sign_in_at: new Date(Date.now() - 86400000).toISOString() });
  }
  if (!path.includes("/rest/v1/")) return reply({ message: "Not in the sample preview" }, 404);
  const name = path.split("/rest/v1/")[1];
  if (name.startsWith("rpc/")) {
    const f = rpc[name.slice(4)]; let a: any = {}; try { a = JSON.parse(typeof init?.body === "string" ? init.body : "{}"); } catch { /* none */ }
    try { return reply((typeof f === "function" ? f(a) : f) ?? null); } catch (e: any) { return reply({ code: "P0001", message: e.message }, 400); }
  }
  const table = (db[name] = db[name] ?? []);
  const select = url.searchParams.get("select") ?? "*";
  const hit = (r: any) => [...url.searchParams.entries()].every(([k, v]) => SKIP.has(k) || k.includes(".") || test(r, k, v));
  const single = (h.get("accept") ?? "").includes("vnd.pgrst.object");
  const back = (h.get("prefer") ?? "").includes("return=representation");
  const send = (rows: any[]) => (single ? (rows.length === 1 ? reply(rows[0]) : reply({ code: "PGRST116", message: "0 rows", details: "The result contains 0 rows" }, 406)) : reply(rows));
  if (method === "GET" || method === "HEAD") {
    let rows = table.filter(hit).map((r) => embed(r, select));
    for (const o of (url.searchParams.get("order") ?? "").split(",").filter(Boolean).reverse()) {
      const [c, ...f] = o.split("."); const s = f.includes("desc") ? -1 : 1; const last = f.includes("nullslast") || (!f.includes("nullsfirst") && s === 1);
      rows = [...rows].sort((a, b) => (a[c] == null || b[c] == null ? (a[c] == null ? (b[c] == null ? 0 : 1) : -1) * (last ? 1 : -1) : (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0) * s));
    }
    const n = rows.length; const lim = url.searchParams.get("limit"); if (lim) rows = rows.slice(0, Number(lim));
    const range = { "content-range": `0-${Math.max(0, rows.length - 1)}/${n}` };
    if (method === "HEAD") return new Response(null, { status: 200, headers: range });
    return single ? send(rows) : reply(rows, 200, range);
  }
  const body = typeof init?.body === "string" && init.body ? JSON.parse(init.body) : null;
  if (method === "POST") {
    const rows = (Array.isArray(body) ? body : [body]).map((r) => ({ id: newId(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), done: false, ...(name === "time_clock" ? { clock_in: new Date().toISOString(), clock_out: null } : {}), ...r }));
    table.push(...rows); return back ? send(rows) : reply(null, 201);
  }
  if (method === "PATCH") { const rows = table.filter(hit); rows.forEach((r) => Object.assign(r, body)); return back ? send(rows) : reply(null, 204); }
  if (method === "DELETE") { db[name] = table.filter((r) => !hit(r)); return reply(null, 204); }
  return reply(null, 204);
};
