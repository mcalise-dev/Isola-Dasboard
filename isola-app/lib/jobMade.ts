// What MIKE made and what ISOLA made on a finished job (Money > Reports).
//
//   Isola made = the day overhead for each working day, plus the machine charge each time the machine was on the job
//   Mike made  = everything left after the real costs, the partner's half and Isola's amount.
//                His own labor and any handling or management fee are money to him, not costs.
//   Together   = the two added up
//
// Day overhead: $200 a working day, $250 from Dec 7, 2026 (when the machine arrived).
// Working days: the Days on the job when filled in, otherwise the days with crew hours logged on it.
//   An "Overhead" cost line logged on the job is Isola's amount for that job and replaces days x rate.
// Machine charge: only where one is logged. Never assumed.
//   A line for Isola's own machine is never a cost, since no cash went out. A machine charge line, or an own
//   machine line of $500 or more, is Isola's on top of the day overhead. A smaller one (a short visit) is
//   already covered by that day's overhead, so it isn't added a second time.
// Partner splits:
//   Nature's Frontier: Mike's half with no day overhead taken out, so Isola shows $0.
//   THM: THM's half of the base price after costs. Change orders stay with Isola. A recorded THM amount above
//        half is THM's own truck, machine and materials being paid back, and those are already cost lines.
// A job with no price, no costs or no days is marked and left out of every total. Nothing is guessed.

export const MACHINE_CHARGE = 500;
export const DAY_OVERHEAD = 200;
export const DAY_OVERHEAD_NOW = 250;
export const DAY_OVERHEAD_NOW_FROM = "2026-12-07";
export const dayOverhead = (d?: string | null) => (d && String(d).slice(0, 10) >= DAY_OVERHEAD_NOW_FROM ? DAY_OVERHEAD_NOW : DAY_OVERHEAD);

export type Made = {
  ok: boolean; reason: string | null;
  mike: number; isola: number; together: number;
  contract: number; cost: number; partner: number;
  overhead: number; machine: number; ownLabor: number; fee: number;
  days: number | null; daysFrom: "entered" | "estimated" | "logged" | "line" | null;
  note: string;
};

const num = (x: any) => Number(x) || 0;
/** Isola's own machine on the job, not a rental and not THM's. */
const ownMachine = (c: any) => /^(isola|mike)\b.*kubota/i.test(String(c.vendor ?? "").trim()) && !/^(fuel|labor)/i.test(String(c.category ?? ""));
const low = (x: any) => String(x ?? "").trim().toLowerCase();
const cents = (n: number) => Math.round(n * 100) / 100;

/** f: job_financials row. j: jobs row. costs: that job's job_costs rows. owners: names of the workers who are the owner. */
export function jobMade(f: any, j: any, costs: any[], owners: string[]): Made {
  const own = new Set(owners.map(low));
  const thmHeld = j?.contract_holder === "thm";
  const contract = num(f?.contract_total);
  let cost = 0, booked = 0, overhead = 0, ohLines = 0, machine = 0, shortVisit = 0, ownLabor = 0, fee = 0;
  const dates = new Set<string>();
  for (const c of thmHeld ? [] : costs) {
    const a = num(c.amount), cat = low(c.category);
    if (low(c.status) !== "pending") booked += a;
    if (cat === "labor" && c.entry_date) dates.add(String(c.entry_date).slice(0, 10));
    if (cat === "overhead") { overhead += a; ohLines++; }
    else if (/machine charge/i.test(String(c.notes ?? "")) || cat === "machine charge" || (ownMachine(c) && a >= MACHINE_CHARGE)) machine += a;
    else if (ownMachine(c)) shortVisit += a;
    else if (cat === "management fee") fee += a;
    else if (cat === "labor" && own.has(low(c.worker))) ownLabor += a;
    else cost += a;
  }

  const deal = !thmHeld && j?.partner && j?.thm_deal === "split";
  const nf = deal && j.partner !== "THM";
  const set = num(j?.partner_share);
  const half = Math.max(0, cents((num(j?.price_amount) - booked) / 2));
  const partner = !deal ? 0 : nf ? set || half : set > 0 && set < half ? set : half;

  const entered = num(j?.mike_days);
  let days: number | null = null, daysFrom: Made["daysFrom"] = null;
  if (entered > 0) { days = entered; daysFrom = j.mike_days_est ? "estimated" : "entered"; }
  else if (dates.size) { days = dates.size; daysFrom = "logged"; }

  if (nf) overhead = 0;
  else if (ohLines) daysFrom = "line";
  else if (daysFrom === "logged") dates.forEach((d) => { overhead += dayOverhead(d); });
  else if (days) overhead = days * dayOverhead(j?.completed_date ?? [...dates].sort().pop());

  const isola = cents(overhead + machine);
  const together = cents(contract - cost - partner);
  const mike = cents(together - isola);

  const reason = f?.status !== "complete" ? "Not finished yet"
    : !(contract > 0) ? "No price on it"
    : !thmHeld && !costs.length ? "No costs logged"
    : !nf && !ohLines && !days ? "Days on the job missing" : null;

  const m = (n: number) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  const bits: string[] = [];
  if (nf) bits.push("Your half of the split, no day overhead taken out");
  else if (ohLines) bits.push("Isola: day overhead as logged on the job");
  else if (days) bits.push(`Isola: ${days} day${days === 1 ? "" : "s"} of overhead${daysFrom === "estimated" ? " (days estimated)" : daysFrom === "logged" ? " (days with crew hours)" : ""}`);
  if (machine) bits.push(`machine ${m(machine)}`);
  if (shortVisit) bits.push("Kubota covered by the day overhead");
  if (ownLabor || fee) bits.push(`yours includes ${[ownLabor ? `${m(ownLabor)} own labor` : "", fee ? `${m(fee)} fee` : ""].filter(Boolean).join(" and ")}`);

  return { ok: !reason, reason, mike, isola, together, contract, cost: cents(cost), partner, overhead: cents(overhead), machine, ownLabor: cents(ownLabor), fee, days, daysFrom, note: bits.join(" · ") };
}

export type MadeTotal = { n: number; left: number; mike: number; isola: number; together: number; contract: number };
export function madeTotal(rows: Made[]): MadeTotal {
  const t = { n: 0, left: 0, mike: 0, isola: 0, together: 0, contract: 0 };
  for (const r of rows) {
    if (!r.ok) { t.left++; continue; }
    t.n++; t.mike += r.mike; t.isola += r.isola; t.together += r.together; t.contract += r.contract;
  }
  return t;
}
