// v95 (11/29/26): job partners besides THM. THM keeps its own screens and tables (thm_*);
// every other partner runs on the generic partner_* tables, keyed by jobs.partner = code.
// Nature's Frontier: Isola pays them for the labor and equipment they provide, Mike's own labor
// is a job cost, and what's left is split 50/50 (partners.split_pct) — same math as a THM split.
export type PartnerInfo = {
  code: string;      // jobs.partner value
  name: string;      // full name
  short: string;     // how it reads in a sentence
  route: string;     // owner tab
  brand: string;     // co-brand image (Isola × partner) in /public
  section: string;   // job page section id (sec-<section>)
};

export const PARTNERS: PartnerInfo[] = [
  { code: "NF", name: "Nature's Frontier Landscaping", short: "Nature's Frontier", route: "/partnerships/nf", brand: "/nf-isola-partnership.png", section: "nf" },
];

export const partnerInfo = (code: string | null | undefined) => PARTNERS.find((p) => p.code === code) ?? null;

/** What to call jobs.partner on screen: THM stays THM, NF reads as Nature's Frontier. */
export const partnerLabel = (code: string | null | undefined) => (code ? partnerInfo(code)?.short ?? code : "");
