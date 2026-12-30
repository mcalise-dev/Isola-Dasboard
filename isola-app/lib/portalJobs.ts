// Which jobs a client's private page (/portal/<token>) shows. This is the same rule as the database function
// contact_portal_job_ids, plus the words public_contact_portal puts on each job. If one changes, change the other.
export type Portal = {
  id: string; token: string; label: string | null; welcome_name: string | null; title: string | null; active: boolean;
  customer_ids: string[]; property_ids: string[]; include_job_ids: string[]; exclude_job_ids: string[]; pending_job_ids: string[];
  recent_days: number; notify_emails: string[]; last_viewed_at: string | null; view_count: number; created_at: string;
};
export type PJob = { id: string; job_name: string | null; customer: string | null; customer_id: string | null; property_id: string | null; location: string | null; status: string | null; completed_date: string | null; created_at: string };
type Pick_ = Pick<Portal, "customer_ids" | "property_ids" | "include_job_ids" | "exclude_job_ids" | "recent_days">;

export const nyToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const minus = (iso: string, days: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - days); return d.toISOString().slice(0, 10); };

const covered = (p: Pick_, j: PJob) =>
  (!!j.customer_id && p.customer_ids.includes(j.customer_id)) || (!!j.property_id && p.property_ids.includes(j.property_id)) || p.include_job_ids.includes(j.id);

/** on: on the page. hidden: taken off by hand. old: finished too long ago to show. */
export function portalJobs(p: Pick_, jobs: PJob[], today = nyToday()) {
  const cut = minus(today, p.recent_days);
  const on: PJob[] = [], hidden: PJob[] = [], old: PJob[] = [];
  for (const j of jobs) {
    if (!covered(p, j)) continue;
    if (p.exclude_job_ids.includes(j.id)) { hidden.push(j); continue; }
    if (p.include_job_ids.includes(j.id)) { on.push(j); continue; }
    if (j.status === "lost") continue;
    if (j.status === "complete" && (j.completed_date ?? j.created_at.slice(0, 10)) < cut) { old.push(j); continue; }
    on.push(j);
  }
  const rank = (j: PJob) => ({ progress: 0, booked: 1, future: 1, awaiting: 2, complete: 4 } as Record<string, number>)[j.status ?? ""] ?? 3;
  const sort = (l: PJob[]) => l.sort((a, b) => rank(a) - rank(b) || nameOf(a).localeCompare(nameOf(b)));
  return { on: sort(on), hidden: sort(hidden), old: sort(old) };
}

export const nameOf = (j: PJob) => (j.job_name ?? "").trim() || j.location || "Project";
/** the word the client sees on the job */
export const phaseOf = (j: PJob) => ({ complete: "Complete", progress: "In progress", booked: "Scheduled", future: "Scheduled", awaiting: "Awaiting approval", lost: "Closed" } as Record<string, string>)[j.status ?? ""] ?? "Planning";
export const personOf = (p: Pick<Portal, "label" | "welcome_name" | "title">) => p.label?.trim() || p.welcome_name?.trim() || p.title?.trim() || "Client page";

export const EMAIL_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const portalUrl = (token: string) => `https://app.isola-ri.com/portal/${token}`;
