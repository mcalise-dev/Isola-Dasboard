// Ties a QuickBooks invoice to a job through jobs.qbo_invoice_ref.
// That field can hold one number ("CHEMOWA-2"), several ("113, 119"), a number with a note
// ("ISOLA-2026-9676 (QBO txn 9808)"), or a name: QuickBooks lists some invoices under the client's name
// ("LTE Holdings"). A name is not unique, so a name only counts together with the due date the link saved.
// When it's still not clear which job it is, nothing matches and the invoice stays on the list: a wrong match
// could hide money that's owed.
import { parsePrice } from "@/lib/format";

type Inv = { ref?: string | null; customer?: string | null; amount?: number | string | null; due?: string | null };
const norm = (s: unknown) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const day = (s: unknown) => String(s ?? "").slice(0, 10);
/** the name or number an invoice goes by; some come without a number */
export const invoiceKey = (i: Inv) => String(i.ref || i.customer || "").trim();
const isNumber = (key: string) => /\d/.test(key) && !/\s/.test(key);
/** "The Hennessy Group (QBO txn 9448)" → ["the hennessy group"]; "113, 119" → ["113", "119"] */
const parts = (ref: unknown) => String(ref ?? "").replace(/\([^)]*\)/g, " ").split(",").map(norm).filter(Boolean);
const holds = (ref: unknown, key: string) => norm(ref) === norm(key) || parts(ref).includes(norm(key));

export function jobForInvoice<J extends Record<string, any>>(jobs: J[], i: Inv): J | null {
  const key = invoiceKey(i);
  if (!key) return null;
  if (isNumber(key)) {
    const k = norm(key);
    return jobs.find((j) => j.qbo_invoice_ref && norm(j.qbo_invoice_ref) === k)
      ?? jobs.find((j) => j.qbo_invoice_ref && norm(j.qbo_invoice_ref).split(/[,\s]+/).includes(k)) ?? null;
  }
  const amt = (j: J) => [j.price_amount, parsePrice(j.price), j.paid_amount].some((x) => Number(x) > 0 && Math.abs(Number(x) - Number(i.amount)) < 1);
  let hit = jobs.filter((j) => holds(j.qbo_invoice_ref, key) && (j.due_date ? day(j.due_date) === day(i.due) : amt(j)));
  if (hit.length > 1) hit = hit.filter(amt);
  return hit.length === 1 ? hit[0] : null;
}

/** What to save on the job when Mike links an invoice: adds to what's there, never wipes it. */
export function linkFields(job: Record<string, any>, i: Inv) {
  const key = invoiceKey(i), had = String(job.qbo_invoice_ref ?? "").trim();
  const known = !!had && (holds(had, key) || (isNumber(key) && norm(had).split(/[,\s]+/).includes(norm(key))));
  const due = day(i.due) || null;
  return {
    qbo_invoice_ref: !key ? had || null : !had ? key : known ? had : `${had}, ${key}`,
    due_date: due ?? job.due_date ?? null,
    // QuickBooks' list has no invoice date; 30 days before it's due is only a stand-in for a job that has none
    invoiced_date: job.invoiced_date ?? (due ? new Date(new Date(due).getTime() - 30 * 86400000).toISOString().slice(0, 10) : null),
  };
}
