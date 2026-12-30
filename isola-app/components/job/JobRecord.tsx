"use client";
// v4.6 job record (Attio / HubSpot pattern): stage stepper on top, tabs in the main column,
// key facts in a right rail. Replaces the v4.5 job file sheet; all of its features are here.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { STATUS_META, LOST_REASONS, fmtDate, fmtPrice, parsePrice, todayISO, daysSince, money } from "@/lib/format";
import { undoable, showToast, showError } from "@/components/Toaster";
import { editJob, LEAD_SOURCES } from "@/components/job/JobForm";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { KV, Progress, Stepper, Empty } from "@/components/ui/bits";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NativeSelect, Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import JobChecklist from "@/components/JobChecklist";
import CrewSetup from "@/components/job/CrewSetup";
import JobPlaces from "@/components/job/JobPlaces";
import MyClock from "@/components/MyClock";
import { TmJobBill, computeBill } from "@/components/TmBilling";
import { CostsPanel, LaborPanel, TasksPanel, PhotosPanel, SchedulePanel, JobbookCard, ActivityPanel } from "@/components/job/panels";
import { MoneyPanel, ProposalPanel, DocsPanel } from "@/components/job/hub";
import { JobBuild } from "@/components/BuildTab";
import ThmPanel from "@/components/job/ThmPanel";
import { ThmJobOwed } from "@/components/field/ThmStatement";
import PostUpdate from "@/components/job/PostUpdate";
import SiteLinePanel from "@/components/job/SiteLinePanel";
import JobTimeline from "@/components/job/JobTimeline";
import BudgetPanel from "@/components/field/BudgetPanel";
import DocStudioPanel from "@/components/docs/DocStudio";
import PhasePlan from "@/components/job/PhasePlan";
import JobKitTab from "@/components/job/JobKitTab";
import PunchTab from "@/components/job/PunchTab";
import PartnerPanel from "@/components/partner/PartnerPanel";
import { partnerInfo, partnerLabel } from "@/lib/partners";
import { cn } from "@/lib/utils";
import { ask } from "@/components/Dialogs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { needsConfirm } from "@/lib/schedule";

const addDaysISO = (s: string, n: number) => {
  const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
import {
  Phone, Navigation, Pencil, MoreHorizontal, Star, Trash2, XCircle, ChevronLeft, MapPin, Hammer, ThumbsUp,
  CalendarPlus, Play, CheckCircle2, PauseCircle, FileText, Banknote, ArrowRight, ListChecks, Briefcase, Building2, Camera,
  Truck, ChevronDown,
} from "lucide-react";
import MaterialVendors from "@/components/MaterialVendors";

const STEPS = [
  { key: "lead", label: "Lead" }, { key: "quote", label: "Awaiting quote" }, { key: "walked", label: "Walked" }, { key: "awaiting", label: "Sent" },
  { key: "booked", label: "Booked" }, { key: "scheduled", label: "Scheduled" }, { key: "progress", label: "In progress" },
  { key: "complete", label: "Complete" }, { key: "invoiced", label: "Invoiced" }, { key: "paid", label: "Paid" },
];
const ORDER = ["lead", "quote", "awaiting", "booked", "progress", "complete"];

// v7.2 (CompanyCam-style): the whole job lives on its record — Overview · Photos · Proposal ·
// Schedule · Money. Photos mark up in place; the proposal is built in place.
// Deep link with /jobs/<id>?tab=<key>. Old tab names (files, build, punch, billing…) still work:
// they open the tab that now holds that section and scroll to it.
// v8.2: five tabs. Costs folded into Money; Field (plans, RFIs, submittals, inspections) hidden —
// its old links land on Overview.
// v90: six tabs — Plan (phases: tasks, crew, tools, vendors, schedule) and Punch list (get out & bill) are their own tabs.
// v101: Tools & materials (kit) is its own tab: tools, materials and the checklist on one screen.
const TABS = ["overview", "kit", "plan", "punch", "money", "photos", "proposal"] as const;
const TAB_ALIAS: Record<string, string> = {
  partner: "thm", tyler: "thm", "natures-frontier": "nf",
  plans: "overview", drawings: "overview", rfi: "overview", rfis: "overview", submittals: "overview", inspections: "overview", forms: "overview",
  costs: "money", budget: "money", receipts: "money", materials_costs: "money",
  billing: "money", payments: "money", "change-orders": "money",
  build: "proposal", proposals: "proposal", estimate: "proposal", builder: "proposal",
  files: "photos", markup: "photos", pictures: "photos",
  documents: "docs", log: "docs", logs: "docs", "daily-log": "docs",
  labor: "money", schedule: "plan", phases: "plan", punchlist: "punch", "punch-list": "punch", closeout: "punch", "get-out": "punch",
  checklist: "kit", materials: "kit", tools: "kit", loadout: "kit", "load-out": "kit", field: "crew",
  site: "siteline", "site-line": "siteline", client: "siteline", updates: "siteline",
};
// which of the four tabs each section lives in now
const SECTION_TAB: Record<string, (typeof TABS)[number]> = {
  tasks: "overview", activity: "overview",
  crew: "plan", dispatch: "plan",
  thm: "money", nf: "money", studio: "money", invoice: "money", invoices: "money", rentals: "plan", equipment: "plan",
  docs: "proposal", siteline: "proposal",
};
const resolve = (t: string | null | undefined): { tab: string; section: string | null } | null => {
  const k = String(t ?? "").toLowerCase();
  const v = TAB_ALIAS[k] ?? k;
  if ((TABS as readonly string[]).includes(v)) return { tab: v, section: null };
  if (SECTION_TAB[v]) return { tab: SECTION_TAB[v], section: v };
  return null;
};
export const resolveTab = (t: string | null | undefined) => resolve(t)?.tab ?? null;

// a section that folds away — keeps the Plan tab to the phase plan unless you open more
function Fold({ id, title, hint, defaultOpen = false, children }: { id: string; title: string; hint?: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-white/[0.08]">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-white">{title}</span>
          {hint ? <span className="block truncate text-xs text-neutral-500">{hint}</span> : null}
        </span>
        <ChevronDown size={16} className={cn("shrink-0 text-neutral-500 transition-transform", open && "rotate-180")} />
      </button>
      {open ? <div className="border-t border-white/[0.06] p-3 sm:p-4">{children}</div> : null}
    </section>
  );
}

// v10: a right-rail card. Desktop: a card, as before. On a phone or tablet the rail sits under the page,
// so each one is a single line that opens. Tyler's page (plain) keeps the open card.
function RailCard({ title, desk, plain, gap = "", children }: { title: string; desk?: string; plain?: boolean; gap?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const head = desk ? <h3 className={cn(gap, "text-[15px] font-semibold text-white", !plain && "max-lg:hidden")}>{desk}</h3> : null;
  if (plain) return <Card className="p-4">{head}{children}</Card>;
  return (
    <Card className="max-lg:rounded-none max-lg:border-0 lg:p-4">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-[44px] w-full items-center px-3.5 text-left text-sm font-semibold text-white lg:hidden">
        {title}<ChevronDown size={16} className={cn("ml-auto text-neutral-500 transition-transform", open && "rotate-180")} />
      </button>
      <div className={cn("max-lg:px-3.5 max-lg:pb-3", !open && "max-lg:hidden")}>{head}{children}</div>
    </Card>
  );
}

// scope and notes: four lines on a phone, the rest on a tap
function LongText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 180 || text.split("\n").length > 4;
  return (
    <>
      <p className={cn("whitespace-pre-wrap text-sm leading-relaxed text-neutral-300", !open && "own:max-md:line-clamp-4")}>{text}</p>
      {long ? <button onClick={() => setOpen(!open)} className="hidden min-h-[36px] text-[13px] font-semibold text-neutral-400 own:max-md:inline-block">{open ? "Show less" : "Show all"}</button> : null}
    </>
  );
}

export function nextStep(j: any, ctx: { walked: boolean; drafting: boolean; scheduled: boolean }) {
  const today = todayISO();
  if (j.status === "lead") return { label: "Worth pricing, move to Awaiting quote", icon: ThumbsUp, patch: { status: "quote" }, toast: "Moved to Awaiting quote" };
  if (j.status === "quote") return !ctx.walked ? { label: "Log the site visit", icon: MapPin, href: "/visits" }
    : ctx.drafting ? { label: "Finish the proposal", icon: Hammer, tab: "proposal" } : { label: "Price it, build the proposal", icon: Hammer, tab: "proposal" };
  if (j.status === "future") return { label: "Ready to go, mark Booked", icon: ThumbsUp, patch: { status: "booked", won_date: j.won_date ?? today }, toast: "Moved to Booked" };
  if (j.status === "awaiting") return { label: "They said yes, mark Booked", icon: ThumbsUp, patch: { status: "booked", won_date: j.won_date ?? today }, toast: "Moved to Booked" };
  if (j.status === "booked") return !ctx.scheduled ? { label: "Put it on the schedule", icon: CalendarPlus, tab: "plan" }
    : { label: "Crew started, mark In progress", icon: Play, patch: { status: "progress" }, toast: "Moved to In progress" };
  if (j.status === "progress") return { label: "Work's done, mark Complete", icon: CheckCircle2, patch: { status: "complete", completed_date: j.completed_date ?? today }, toast: "Marked Complete" };
  if (j.status === "complete") return !j.invoiced_date ? { label: "Mark invoiced", icon: FileText, patch: { invoiced_date: today }, toast: "Marked invoiced" }
    : !j.paid_date ? { label: "Mark paid", icon: Banknote, patch: { paid_date: today }, toast: "Marked paid" } : null;
  return null;
}

// partner = Tyler (THM) opening a THM job from his crew app: same screens, no delete, back goes to /field/thm
export default function JobRecord({ id, partner = false }: { id: string; partner?: boolean }) {
  const home = partner ? "/field/thm" : "/";
  const sb = useMemo(() => createClient(), []);
  const router = useRouter();
  const [job, setJob] = useState<any | null | undefined>(undefined);
  const [costs, setCosts] = useState<any[]>([]);
  const [visits, setVisits] = useState<any[]>([]);
  const [sched, setSched] = useState<any[]>([]);
  const [drafting, setDrafting] = useState(false);
  // T&M jobs have no fixed price: the Money box measures against what has been billed so far
  const [tmBilled, setTmBilled] = useState<number | null>(null);
  const [vendorsOpen, setVendorsOpen] = useState(false);
  const [crew, setCrew] = useState<string[]>([]);
  const [customer, setCustomer] = useState<any | null>(null);
  const [property, setProperty] = useState<any | null>(null);
  const searchParams = useSearchParams();
  const urlKey = searchParams?.get("tab") ?? null;
  const urlTab = resolveTab(urlKey);
  const [tab, setTabState] = useState<string>(partner && urlTab === "proposal" ? "overview" : urlTab ?? "overview");
  const [scrollTo, setScrollTo] = useState<string | null>(resolve(urlKey)?.section ?? null);
  // follow ?tab= when it changes (links into this same job from elsewhere)
  useEffect(() => { const r = resolve(urlKey); if (r) { setTabState(r.tab); setScrollTo(r.section); } }, [urlKey]);
  // an old tab name (photos, costs, crew…) opens the tab that holds it, then scrolls to it
  useEffect(() => {
    if (!scrollTo) return;
    const id = window.setTimeout(() => { document.getElementById(`sec-${scrollTo}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); setScrollTo(null); }, 120);
    return () => window.clearTimeout(id);
  }, [scrollTo, tab]);
  // keep ?tab= in the address bar so refresh / share lands on the same tab
  const setTab = useCallback((key: string) => {
    const r = resolve(key) ?? { tab: "overview", section: null };
    setTabState(r.tab);
    setScrollTo(r.section);
    try {
      const u = new URL(window.location.href);
      if (r.tab === "overview") u.searchParams.delete("tab"); else u.searchParams.set("tab", r.tab);
      window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
    } catch { /* ignore */ }
  }, []);
  const [lostPick, setLostPick] = useState(false);
  const [punchOpen, setPunchOpen] = useState(0);
  const [kitLeft, setKitLeft] = useState(0);
  const [crewFoldOpen, setCrewFoldOpen] = useState(false);

  const load = useCallback(async () => {
    const [j, c, v, s, e] = await Promise.all([
      sb.from("jobs").select("*").eq("id", id).maybeSingle(),
      sb.from("job_costs").select("id,entry_date,category,vendor,worker,amount").eq("job_id", id).order("entry_date", { ascending: false }),
      sb.from("site_visits").select("id,visit_date,met_with,purpose").eq("job_id", id).order("visit_date"),
      sb.from("schedule_entries").select("id,entry_date,job_id,label,notes,assignee,assignees,item_type,vendor_id,company,start_time,end_time,qty,status,sort").eq("job_id", id).order("entry_date").order("start_time", { nullsFirst: false }),
      sb.from("estimates").select("id,sent_at").eq("job_id", id),
    ]);
    sb.from("punch_list").select("id", { count: "exact", head: true }).eq("job_id", id).eq("done", false).then(({ count }) => setPunchOpen(count ?? 0));
    setJob(j.data ?? null);
    setCosts(c.data ?? []); setVisits(v.data ?? []); setSched(s.data ?? []);
    setDrafting((e.data ?? []).some((x: any) => !x.sent_at));
    const jd: any = j.data;
    if (jd?.billing_type === "tm") {
      const [tc, tr, tw, tco] = await Promise.all([
        sb.from("job_costs").select("id,entry_date,category,worker,vendor,hours,rate,amount,bill_amount,notes").eq("job_id", id),
        sb.from("job_pay_rates").select("*").eq("job_id", id),
        sb.from("workers").select("id,name,rate,rate_type,is_owner"),
        sb.from("change_orders").select("id,amount,status").eq("job_id", id),
      ]);
      setTmBilled(computeBill({ job: jd, costs: tc.data ?? [], rates: tr.data ?? [], workers: tw.data ?? [], cos: tco.data ?? [] }).total);
    } else setTmBilled(null);
    if (jd?.customer_id) sb.from("customers").select("id,name,contact_name,phone,email,client_type,kind").eq("id", jd.customer_id).maybeSingle().then(({ data }) => setCustomer(data ?? null));
    if (jd?.property_id) sb.from("properties").select("id,label,address,city,access_notes").eq("id", jd.property_id).maybeSingle().then(({ data }) => setProperty(data ?? null));
  }, [id, sb]);

  useEffect(() => {
    load();
    sb.from("workers").select("name").eq("active", true).order("name").then(({ data }: any) => setCrew((data ?? []).map((w: any) => w.name)));
    const on = () => load();
    window.addEventListener("isola:changed", on);
    return () => window.removeEventListener("isola:changed", on);
  }, [load, sb]);

  if (job === undefined) return (
    <div className="space-y-4"><div className="skeleton h-8 w-64" /><div className="skeleton h-16" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]"><div className="skeleton h-80" /><div className="skeleton h-80" /></div></div>
  );
  if (job === null) return <Empty icon={<Briefcase size={28} />} title="Job not found" body="It may have been deleted." action={<Button asChild variant="outline"><Link href={home}>Back to jobs</Link></Button>} />;

  const ctx = { walked: visits.length > 0, drafting, scheduled: sched.length > 0 || !!job.start_date };
  const step = nextStep(job, ctx);
  const isTm = job.billing_type === "tm";
  const priceN = isTm ? (tmBilled ?? 0) : (Number(job.price_amount) || parsePrice(job.price));
  const spent = costs.reduce((a, c) => a + Number(c.amount ?? 0), 0);
  // T&M job still open after an earlier invoice was paid (e.g. Chemowa: CHEMOWA-1 paid, CHEMOWA-2 open):
  // the headline is what's owed on the current invoice, not everything billed since day one.
  const tmPrior = isTm && !job.paid_date ? Number(job.paid_amount) || 0 : 0;
  const tmOpen = Math.max(0, Math.round(((Number(job.tm_invoice_total) || tmBilled || 0) - tmPrior) * 100) / 100);
  const margin = priceN ? priceN - spent : null;
  const mPct = priceN ? Math.round(((priceN - spent) / priceN) * 100) : null;
  const usedPct = priceN ? Math.round((spent / priceN) * 100) : 0;
  const tel = String(job.contact_phone || customer?.phone || "").replace(/[^0-9+]/g, "");
  const today = todayISO();
  const withThm = job.partner === "THM" || job.contract_holder === "thm";
  const withPartner = job.contract_holder !== "thm" ? partnerInfo(job.partner) : undefined; // v95: Nature's Frontier etc.
  // outside companies coming in the next 3 days that nobody has confirmed yet
  const schedOpen = sched.filter((e) => needsConfirm(e) && e.entry_date >= today && e.entry_date <= addDaysISO(today, 3)).length;

  // where the job sits on the stepper
  const sIdx = ORDER.indexOf(job.status === "future" ? "awaiting" : job.status);
  const doneFlags = [
    sIdx >= 0, sIdx >= 1, ctx.walked || sIdx >= 2, sIdx >= 3 || !!job.quoted_date, sIdx >= 3, ctx.scheduled || sIdx >= 4,
    sIdx >= 5, sIdx >= 5, !!job.invoiced_date, !!job.paid_date,
  ];
  const current = job.status === "lost" ? -1 : doneFlags.findIndex((d) => !d) === -1 ? STEPS.length - 1 : doneFlags.findIndex((d) => !d);

  function patch(p: Record<string, any>, text: string) {
    const before = job;
    undoable({
      text, hide: () => setJob({ ...before, ...p }), restore: () => setJob(before),
      commit: async () => {
        const { error } = await sb.from("jobs").update({ ...p, updated_at: new Date().toISOString() }).eq("id", id);
        if (error) showError("Save failed: " + error.message);
        window.dispatchEvent(new Event("isola:changed"));
      },
    });
  }
  function pickStep(key: string) {
    if (key === "walked") { router.push("/visits"); return; }
    if (key === "scheduled") { setTab("plan"); return; }
    if (key === "invoiced") { patch({ invoiced_date: job.invoiced_date ? null : today }, job.invoiced_date ? "Invoice date cleared" : "Marked invoiced"); return; }
    if (key === "paid") { patch({ paid_date: job.paid_date ? null : today, ...(job.status !== "complete" ? { status: "complete", completed_date: job.completed_date ?? today } : {}) }, job.paid_date ? "Paid date cleared" : "Marked paid"); return; }
    const p: any = { status: key };
    if (key === "complete" && !job.completed_date) p.completed_date = today;
    if (key === "awaiting" && !job.quoted_date) { p.quoted_date = today; p.proposal_status = "sent"; }
    if ((key === "booked" || key === "progress") && !job.won_date) p.won_date = today;
    patch(p, `Moved to ${STATUS_META[key].label}`);
  }
  async function del() {
    if (!(await ask({ title: `Delete ${job.job_name || job.customer}?`, body: "This can't be undone.", confirm: "Delete", danger: true }))) return;
    const { error } = await sb.from("jobs").delete().eq("id", id);
    if (error) { showError("Delete failed: " + error.message); return; }
    window.dispatchEvent(new Event("isola:changed"));
    showToast("Job deleted");
    router.push(home);
  }
  async function setField(field: string, value: any) {
    setJob({ ...job, [field]: value });
    const { error } = await sb.from("jobs").update({ [field]: value, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) showError("Save failed: " + error.message); else showToast("Saved");
  }

  const StepIcon = step?.icon;
  const runStep = () => {
    if (!step) return;
    if ("href" in step && step.href) router.push(step.href);
    else if ("tab" in step && step.tab) setTab(step.tab);
    else if ("patch" in step && step.patch) patch(step.patch, step.toast!);
  };

  return (
    <div>
      {/* header */}
      <div className="mb-4 own:max-md:mb-3 own:max-md:pt-3">
        <div className="mb-2 flex items-center gap-1.5 text-[13px] text-neutral-500 own:max-md:hidden">
          <Link href={home} className="inline-flex items-center gap-1 hover:text-white"><ChevronLeft size={15} /> {partner ? "THM jobs" : "Pipeline"}</Link>
          {job.customer ? <><span>/</span>{job.customer_id ? <Link href={`/customers/${job.customer_id}`} className="truncate hover:text-white">{job.customer}</Link> : <span className="truncate">{job.customer}</span>}</> : null}
        </div>
        <div className="flex flex-wrap items-start gap-3 own:max-md:gap-2">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5 own:max-md:mb-1">
              <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold", STATUS_META[job.status]?.cls)}>{STATUS_META[job.status]?.label}</span>
              {job.paid_date ? <Badge variant="success">Paid</Badge> : job.invoiced_date ? <Badge variant="warning">Invoiced</Badge> : null}
              {job.status === "awaiting" && job.quoted_date ? <Badge variant={daysSince(job.quoted_date) > 30 ? "danger" : daysSince(job.quoted_date) > 14 ? "warning" : "muted"}>{daysSince(job.quoted_date)}d out</Badge> : null}
              {job.priority ? <Badge variant="warning"><Star size={11} /> Priority</Badge> : null}
              {job.contract_holder === "thm" ? <Badge variant="warning">THM contract</Badge> : job.partner ? <Badge variant="muted">With {partnerLabel(job.partner)}</Badge> : null}
            </div>
            <h1 className="text-2xl font-semibold leading-tight text-white own:max-md:text-xl md:text-[28px]">{job.job_name || job.customer}</h1>
            <p className="mt-1 truncate text-sm text-neutral-400 own:max-md:mt-0 own:max-md:text-[13px]">{[job.customer, job.location, job.job].filter(Boolean).join(" · ") || "—"}</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto own:max-sm:flex-nowrap own:max-sm:gap-1.5 own:max-sm:[&>*]:h-9 own:max-sm:[&>*]:px-1.5 own:max-sm:[&>a]:flex-1 own:max-sm:[&>button]:flex-1 own:max-sm:[&>button:last-child]:flex-none">
            {partner ? null : <PostUpdate jobId={job.id} jobName={job.job_name || job.customer} short />}
            {tel.length >= 7 ? <Button asChild variant="outline" size="sm"><a href={`tel:${tel.slice(0, 11)}`}><Phone size={15} /> Call</a></Button> : null}
            {job.location ? <Button asChild variant="outline" size="sm"><a href={`https://maps.google.com/?q=${encodeURIComponent(job.location)}`} target="_blank" rel="noreferrer"><Navigation size={15} /> Map</a></Button> : null}
            <Button variant="outline" size="sm" onClick={() => editJob(job)}><Pencil size={15} /> Edit</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="icon-sm" aria-label="More"><MoreHorizontal size={16} /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setField("priority", !job.priority)}><Star size={15} /> {job.priority ? "Remove priority" : "Mark priority"}</DropdownMenuItem>
                {job.status !== "lost" && job.status !== "future" && job.status !== "complete" ? <DropdownMenuItem onSelect={() => patch({ status: "future" }, "Moved to Future")}><PauseCircle size={15} /> Push to Future / follow up later</DropdownMenuItem> : null}
                {job.status !== "lost" ? <DropdownMenuItem onSelect={() => setLostPick(true)}><XCircle size={15} /> Mark lost / declined</DropdownMenuItem>
                  : <DropdownMenuItem onSelect={() => patch({ status: "lead", lost_reason: null, lost_date: null }, "Reopened")}><ArrowRight size={15} /> Reopen</DropdownMenuItem>}
                <DropdownMenuSeparator />
                {partner ? null : <DropdownMenuItem onSelect={del} className="text-red-300 data-[highlighted]:text-red-200"><Trash2 size={15} /> Delete job</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* stepper */}
      {job.status === "lost" ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-red-500/25 bg-red-500/[0.06] px-4 py-3">
          <XCircle size={18} className="text-red-300" />
          <span className="text-sm text-red-200">Lost{job.lost_reason ? `: ${job.lost_reason}` : ""}{job.lost_date ? ` · ${fmtDate(job.lost_date)}` : ""}</span>
          <Button size="sm" variant="outline" className="ml-auto" onClick={() => patch({ status: "lead", lost_reason: null, lost_date: null }, "Reopened")}>Reopen</Button>
        </div>
      ) : null}
      {job.status === "future" ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-sky-500/25 bg-sky-500/[0.06] px-4 py-3">
          <PauseCircle size={18} className="text-sky-300" />
          <span className="text-sm text-sky-100">Future work: warm, pushed back or not ready yet. Follow up when the timing's right.</span>
          <Button size="sm" variant="outline" className="ml-auto" onClick={() => patch({ status: job.quoted_date ? "awaiting" : "quote" }, "Back in the pipeline")}>Back to {job.quoted_date ? "Sent" : "Awaiting quote"}</Button>
        </div>
      ) : null}
      {job.status === "lost" ? null : <Stepper className="mb-4 own:max-md:mb-2" steps={STEPS} current={current} done={(i) => doneFlags[i]} onPick={pickStep} />}

      {lostPick ? (
        <Card className="mb-4 p-4">
          <div className="mb-2 text-sm font-semibold text-white">Why was it lost?</div>
          <div className="flex flex-wrap gap-1.5">
            {LOST_REASONS.map((r) => <Button key={r} size="sm" variant="outline" onClick={() => { setLostPick(false); patch({ status: "lost", lost_reason: r, lost_date: today, ...(job.proposal_status === "sent" ? { proposal_status: "declined" } : {}) }, "Marked lost"); }}>{r}</Button>)}
            <Button size="sm" variant="ghost" onClick={() => setLostPick(false)}>Cancel</Button>
          </div>
        </Card>
      ) : null}

      {step && StepIcon ? (
        <button onClick={runStep} className="mb-5 flex w-full items-center gap-3 rounded-xl bg-brand px-4 py-3 text-left text-neutral-950 transition-transform active:scale-[.995] own:max-md:mb-3 own:max-md:gap-2.5 own:max-md:px-3.5 own:max-md:py-2.5 lg:hidden">
          <StepIcon size={20} strokeWidth={2.4} /><span className="flex-1 text-base font-semibold own:max-md:text-[15px]">{step.label}</span><ArrowRight size={18} className="opacity-60" />
        </button>
      ) : null}

      {/* v10, phone: the three numbers first; tap for the Money tab. Desktop has them in the right rail. */}
      {partner ? null : (
        <button onClick={() => setTab("money")} className="mb-2 grid w-full grid-cols-3 gap-px overflow-hidden rounded-xl border border-border bg-border text-left lg:hidden">
          {[
            { k: tmPrior > 0 ? "Owed" : isTm ? "Billed" : "Contract", v: tmPrior > 0 ? money(tmOpen) : isTm ? (tmBilled == null ? "—" : `$${Math.round(tmBilled).toLocaleString()}`) : fmtPrice(job.price) || "—", c: "text-white" },
            { k: "Spent", v: `$${Math.round(spent).toLocaleString()}`, c: "text-white" },
            { k: "Margin", v: mPct == null ? "—" : `${mPct}%`, c: mPct == null ? "text-neutral-500" : mPct < 10 ? "text-red-300" : mPct < 30 ? "text-amber-300" : "text-emerald-300" },
          ].map((x) => (
            <span key={x.k} className="min-w-0 bg-card px-3 py-1.5">
              <span className="block text-xs text-neutral-500">{x.k}</span>
              <span className={cn("block truncate text-[15px] font-semibold tabular-nums", x.c)}>{x.v}</span>
            </span>
          ))}
        </button>
      )}

      <div className="grid items-start grid-cols-1 gap-6 own:max-lg:gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* main */}
        <div className="min-w-0">
          <Tabs value={tab} onValueChange={setTab}>
            {/* v8.1: seven tabs — scrolls sideways on a narrow phone */}
            <TabsList className="flex-nowrap gap-4 sm:gap-5 [&>*]:min-h-[40px]">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="kit">Tools & materials{kitLeft ? <span className="ml-1.5 rounded-full bg-white/10 px-1.5 text-[11px] font-bold text-white">{kitLeft}</span> : null}</TabsTrigger>
              <TabsTrigger value="plan">Plan{schedOpen ? <span className="ml-1.5 rounded-full bg-amber-500/20 px-1.5 text-[11px] font-bold text-amber-300">{schedOpen}</span> : null}</TabsTrigger>
              <TabsTrigger value="punch">Punch list{punchOpen ? <span className="ml-1.5 rounded-full bg-white/10 px-1.5 text-[11px] font-bold text-white">{punchOpen}</span> : null}</TabsTrigger>
              <TabsTrigger value="money">Money</TabsTrigger>
              <TabsTrigger value="photos">Photos</TabsTrigger>
              {partner ? null : <TabsTrigger value="proposal">Proposal</TabsTrigger>}
            </TabsList>
            <TabsContent value="overview">
              {/* phone order: clock, timeline, tasks, scope, notes, proposal, phase plan, activity */}
              <div className="space-y-6 own:max-md:flex own:max-md:flex-col own:max-md:gap-4 own:max-md:space-y-0">
              {/* v8.4: the shortcut tiles are gone — they repeated the tabs. The supplier phone book moved to Schedule. */}
              <div className="own:max-md:order-2"><JobTimeline jobId={job.id} onEditPlan={() => setTab("plan")} /></div>
              <section className="own:max-md:order-4">
                <h2 className="mb-2 text-[17px] font-semibold text-white own:max-md:text-[15px]">Scope of work</h2>
                {job.scope_of_work ? <LongText text={job.scope_of_work} />
                  : <button onClick={() => editJob(job)} className="text-sm text-neutral-500 hover:text-white">No scope written yet. Add one</button>}
              </section>
              {job.notes ? (
                <section className="own:max-md:order-5">
                  <h2 className="mb-2 text-[17px] font-semibold text-white own:max-md:text-[15px]">Notes</h2>
                  <LongText text={job.notes} />
                </section>
              ) : null}
              <section className="own:max-md:order-6">
                <h2 className="mb-2 text-[17px] font-semibold text-white own:max-md:text-[15px]">Proposal</h2>
                <div className="flex flex-wrap gap-1.5">
                  {["sent", "signed", "declined"].map((p) => (
                    <Button key={p} size="sm" variant={job.proposal_status === p ? "default" : "outline"} onClick={() => {
                      if (p === "declined" && job.proposal_status !== "declined") { setLostPick(true); return; }
                      const off = job.proposal_status === p;
                      const pp: any = { proposal_status: off ? "none" : p };
                      if (p === "sent" && !off && !job.quoted_date) pp.quoted_date = today;
                      patch(pp, off ? "Proposal status cleared" : `Proposal ${p}`);
                    }}>{p === "sent" ? "Sent" : p === "signed" ? "Signed" : "Declined"}</Button>
                  ))}
                </div>
                {job.proposal_status === "sent" && job.quoted_date ? (
                  <p className={cn("mt-2 text-sm", daysSince(job.quoted_date) > 30 ? "text-red-400" : daysSince(job.quoted_date) > 14 ? "text-amber-300" : "text-neutral-400")}>
                    Sent {fmtDate(job.quoted_date)}, {daysSince(job.quoted_date)} days out{daysSince(job.quoted_date) > 30 ? ". Past the 30-day validity" : daysSince(job.quoted_date) > 14 ? ". Getting stale, check in" : ""}
                  </p>
                ) : null}
              </section>
              <section className="grid grid-cols-1 gap-4 md:grid-cols-2 own:max-md:contents">
                <div className="own:max-md:order-1"><MyClock jobId={job.id} compact slim={!partner} /></div>
                <button onClick={() => setTab("plan")} className="own:max-md:order-7 own:max-md:p-3 own:md:py-2.5 flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 text-left hover:border-white/20">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-white"><ListChecks size={18} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-white">Phase plan</span>
                    <span className="block text-sm text-neutral-400">Tasks, crew, tools, materials, vendors & rentals by phase</span>
                  </span>
                  <ArrowRight size={16} className="shrink-0 text-neutral-500" />
                </button>
              </section>
              <section id="sec-tasks" className="scroll-mt-24 own:max-md:order-3"><TasksPanel jobId={job.id} /></section>
              <section id="sec-activity" className="scroll-mt-24 own:max-md:order-8"><ActivityPanel job={job} extra={{ costs: partner ? [] : costs, visits }} /></section>
              </div>
            </TabsContent>

            <TabsContent value="photos" className="space-y-8">
              <section id="sec-photos" className="scroll-mt-24"><PhotosPanel jobId={job.id} /></section>
            </TabsContent>

            {/* Tyler (partner) never sees sell price or cost — no Proposal tab for him */}
            {partner ? null : <TabsContent value="proposal" className="space-y-8">
              <JobBuild jobId={job.id} />
              <section className="space-y-3">
                <h2 className="text-[17px] font-semibold text-white own:max-md:text-[15px]">Proposal & document studio</h2>
                <DocStudioPanel job={job} />
              </section>
              <section id="sec-proposal-links" className="scroll-mt-24 space-y-3">
                <h2 className="text-[17px] font-semibold text-white own:max-md:text-[15px]">Client link, signature & change orders</h2>
                <ProposalPanel jobId={job.id} />
              </section>
              <section id="sec-siteline" className="scroll-mt-24 space-y-4">
                <h2 className="text-[17px] font-semibold text-white own:max-md:text-[15px]">SiteLine</h2>
                <SiteLinePanel jobId={job.id} />
              </section>
              <section id="sec-docs" className="scroll-mt-24"><DocsPanel jobId={job.id} /></section>
            </TabsContent>}

            {/* v90: Plan = the phase plan up top (each phase: tasks & who, days & crew, tools & materials,
                vendors/subs/rentals). The day-by-day schedule and the crew-app setup fold away below it. */}
            <TabsContent value="plan" className="space-y-4">
              <section id="sec-plan" className="scroll-mt-24 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[17px] font-semibold text-white own:max-md:text-[15px]">Phase plan</h2>
                  {partner ? null : (
                    <button onClick={() => setVendorsOpen(true)} className="ml-auto inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold text-neutral-400 hover:text-white">
                      <Truck size={16} /> Supplier phone book
                    </button>
                  )}
                </div>
                <PhasePlan jobId={job.id} />
              </section>
              <Fold id="sec-dispatch" title="Schedule — every day on this job" hint={sched.length ? `${sched.length} on the calendar${schedOpen ? ` · ${schedOpen} to confirm` : ""}` : "Nothing scheduled yet"} defaultOpen={schedOpen > 0}>
                <SchedulePanel job={job} entries={sched} crew={crew} onChange={load} />
              </Fold>
              <Fold id="sec-crew" title="Crew app — who's on it, notes & full step list" hint="What the crew sees on their phones" defaultOpen={crewFoldOpen}>
                <div className="space-y-6">
                  <CrewSetup jobId={job.id} crewNotes={job.crew_notes ?? null} onSaved={load} />
                  <JobPlaces jobId={job.id} jobLocation={job.location ?? null} />
                  <section className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:p-5"><JobChecklist jobId={job.id} jobType={job.job} /></section>
                </div>
              </Fold>
            </TabsContent>

            <TabsContent value="kit">
              <JobKitTab jobId={job.id} onCount={setKitLeft} onEdit={() => { setCrewFoldOpen(true); setTab("crew"); }} />
            </TabsContent>

            <TabsContent value="punch">
              <PunchTab job={job} onStep={(k) => pickStep(k)} onMoney={() => setTab("money")} onCount={setPunchOpen} />
            </TabsContent>

            {/* v8.2: one Money tab — budget, materials & costs, labor (was the Costs tab), then payments and THM */}
            <TabsContent value="money" className="space-y-8">
              {/* Tyler (partner) sees only what THM is owed: his split and what's paid back. No price, no job costs, no Isola numbers. */}
              {partner ? (
                <section id="sec-thm" className="scroll-mt-24 space-y-3">
                  <h2 className="text-[17px] font-semibold text-white own:max-md:text-[15px]">What THM is owed</h2>
                  <ThmJobOwed jobId={job.id} />
                  <ThmPanel job={job} onChange={load} partner />
                </section>
              ) : (<>
              {/* T&M: the running customer bill sits right where costs are logged; re-keyed so it refreshes on every entry */}
              {isTm ? <TmJobBill key={`${(costs ?? []).length}-${tmBilled ?? 0}`} jobId={job.id} onChanged={load} /> : null}
              <BudgetPanel job={job} onChange={load} />
              <section id="sec-costs" className="scroll-mt-24 space-y-8">
                <CostsPanel jobId={job.id} onChange={load} />
                <LaborPanel jobId={job.id} onChange={load} />
              </section>
              {partner ? null : (
                <section id="sec-studio" className="scroll-mt-24 space-y-3">
                  <h2 className="text-[17px] font-semibold text-white own:max-md:text-[15px]">Invoices, proposals & change orders</h2>
                  <DocStudioPanel job={job} />
                </section>
              )}
              <section className="space-y-6">
                <h2 className="text-[17px] font-semibold text-white own:max-md:text-[15px]">Payments & change orders</h2>
                <MoneyPanel job={job} />
                {isTm ? null : <TmJobBill jobId={job.id} onChanged={load} />}
              </section>
              {withThm ? (
                <section id="sec-thm" className="scroll-mt-24 space-y-4">
                  <h2 className="text-[17px] font-semibold text-white own:max-md:text-[15px]">THM</h2>
                  <ThmPanel job={job} onChange={load} showBill={!partner && job.billing_type === "tm"} />
                </section>
              ) : null}
              {withPartner ? (
                <section id={`sec-${withPartner.section}`} className="scroll-mt-24 space-y-4">
                  <h2 className="text-[17px] font-semibold text-white own:max-md:text-[15px]">{withPartner.short}</h2>
                  <PartnerPanel job={job} onChange={load} />
                </section>
              ) : null}
              </>)}
            </TabsContent>

          </Tabs>
              {!partner ? (
                <Dialog open={vendorsOpen} onOpenChange={setVendorsOpen}>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Material vendors</DialogTitle></DialogHeader>
                    <div className="max-h-[70vh] overflow-y-auto pr-1"><MaterialVendors compact /></div>
                  </DialogContent>
                </Dialog>
              ) : null}
        </div>

        {/* right rail */}
        <aside className="space-y-4 own:max-lg:space-y-0 own:max-lg:divide-y own:max-lg:divide-border own:max-lg:overflow-hidden own:max-lg:rounded-xl own:max-lg:border own:max-lg:border-border own:max-lg:bg-card lg:sticky lg:top-[76px]">
          {step && StepIcon ? (
            <button onClick={runStep} className="hidden w-full items-center gap-3 rounded-xl bg-brand px-4 py-3 text-left text-neutral-950 transition-colors hover:bg-brand-dark lg:flex">
              <StepIcon size={18} strokeWidth={2.4} /><span className="flex-1 text-sm font-semibold">{step.label}</span><ArrowRight size={16} className="opacity-60" />
            </button>
          ) : null}

          {partner ? (
            <Card className="p-4">
              <h3 className="mb-2 text-[15px] font-semibold text-white">What THM is owed</h3>
              <ThmJobOwed jobId={job.id} />
            </Card>
          ) : (
          <RailCard title="Invoice & payment" desk="Money" plain={partner} gap="mb-2">
            <div className="grid grid-cols-3 gap-2">
              {tmPrior > 0 ? (
                <div><div className="truncate text-xs text-neutral-500">Owed{job.qbo_invoice_ref ? ` · #${job.qbo_invoice_ref}` : ""}</div><div className="truncate text-lg font-semibold tabular-nums text-white">{money(tmOpen)}</div><div className="truncate text-[11px] text-neutral-500">${Math.round(tmBilled ?? 0).toLocaleString()} billed to date</div></div>
              ) : (
              <div><div className="text-xs text-neutral-500">{isTm ? "Billed (T&M)" : "Contract"}</div><div className="truncate text-lg font-semibold tabular-nums text-white">{isTm ? (tmBilled == null ? "—" : `$${Math.round(tmBilled).toLocaleString()}`) : fmtPrice(job.price) || "—"}</div></div>
              )}
              <button onClick={() => setTab("money")} className="text-left hover:opacity-80"><div className="text-xs text-neutral-500">Spent</div><div className="text-lg font-semibold tabular-nums text-white underline-offset-4 hover:underline">${Math.round(spent).toLocaleString()}</div></button>
              <div><div className="text-xs text-neutral-500">Margin</div>
                <div className={cn("text-lg font-semibold tabular-nums", mPct == null ? "text-neutral-500" : mPct < 10 ? "text-red-300" : mPct < 30 ? "text-amber-300" : "text-emerald-300")}>{margin == null ? "—" : `${mPct}%`}</div></div>
            </div>
            {priceN ? <><Progress className="mt-3" value={usedPct} tone={usedPct >= 90 ? "bad" : usedPct >= 70 ? "warn" : "ok"} /><p className="mt-1 text-xs text-neutral-500">{usedPct}% of {isTm ? "the billing" : "the price"} spent{margin != null ? ` · $${Math.round(margin).toLocaleString()} left` : ""}</p></> : null}
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant={job.invoiced_date ? "secondary" : "outline"} className="flex-1" onClick={() => pickStep("invoiced")}>{job.invoiced_date ? `Invoiced ${fmtDate(job.invoiced_date).replace(/^\w+, /, "")}` : "Mark invoiced"}</Button>
              <Button size="sm" variant={job.paid_date ? "success" : "outline"} className="flex-1" onClick={() => pickStep("paid")}>{job.paid_date ? `Paid ${fmtDate(job.paid_date).replace(/^\w+, /, "")}` : "Mark paid"}</Button>
            </div>
            <Button size="sm" variant="ghost" className="mt-2 h-10 w-full" onClick={() => setTab("money")}>Payments & change orders <ArrowRight size={14} /></Button>
            {job.qbo_invoice_ref ? <KV k="QuickBooks invoice" className="mt-2">#{job.qbo_invoice_ref}</KV> : null}
            {job.contract_holder === "thm" ? <KV k="Contract holder">THM</KV> : null}
            {withThm ? <KV k="THM deal"><button className="hover:underline" onClick={() => setTab("thm")}>{job.thm_deal === "split" ? (job.partner_share ? `50/50 of net · THM $${Math.round(Number(job.partner_share)).toLocaleString()}` : "50/50 of net") : "Reimburse time + equipment"}</button></KV> : null}
            {withPartner ? <KV k={`${withPartner.short} deal`}><button className="hover:underline" onClick={() => setTab(withPartner.section)}>{job.thm_deal === "split" ? (job.partner_share ? `50/50 of net · $${Math.round(Number(job.partner_share)).toLocaleString()} to them` : "50/50 of net") : "Pay labor + equipment"}</button></KV> : null}
          </RailCard>
          )}

          <RailCard title="Customer" desk="Customer" plain={partner} gap="mb-1">
            <KV k="Customer">{job.customer_id ? <Link href={`/customers/${job.customer_id}`} className="inline-flex items-center gap-1 hover:underline"><Building2 size={13} /> {job.customer}</Link> : job.customer}</KV>
            {job.contact_name || customer?.contact_name ? <KV k="Contact">{job.contact_name || customer?.contact_name}</KV> : null}
            {tel ? <KV k="Phone"><a href={`tel:${tel}`} className="hover:underline">{job.contact_phone || customer?.phone}</a></KV> : null}
            {customer?.email ? <KV k="Email"><a href={`mailto:${customer.email}`} className="hover:underline">{customer.email}</a></KV> : null}
            {job.location ? <KV k="Site">{property?.label ? `${property.label} · ` : ""}{job.location}</KV> : null}
            {property?.access_notes ? <KV k="Access">{property.access_notes}</KV> : null}
          </RailCard>

          <RailCard title="Dates" desk="Dates" plain={partner} gap="mb-1">
            <KV k="Added">{fmtDate(String(job.created_at).slice(0, 10))}</KV>
            <KV k="Quoted">{fmtDate(job.quoted_date)}</KV>
            <KV k="Won">{fmtDate(job.won_date)}</KV>
            <KV k="Start">{fmtDate(job.start_date)}</KV>
            <KV k="On the schedule">{sched.length ? `${sched.length} day${sched.length === 1 ? "" : "s"}` : "—"}</KV>
            <KV k="Completed">{fmtDate(job.completed_date)}</KV>
          </RailCard>

          <RailCard title="Where it came from" desk="Where it came from" plain={partner} gap="mb-2">
            <div className="grid grid-cols-2 gap-2">
              <NativeSelect value={job.lead_source ?? ""} onChange={(e) => setField("lead_source", e.target.value || null)} className="h-9 text-[13px]" aria-label="Lead source">
                <option value="">Source not set</option>
                {LEAD_SOURCES.map((s) => <option key={s}>{s}</option>)}
              </NativeSelect>
              <Input key={job.referred_by ?? ""} defaultValue={job.referred_by ?? ""} placeholder="Referred by" className="h-9 text-[13px]" onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== (job.referred_by ?? null)) setField("referred_by", v); }} />
            </div>
          </RailCard>

          <RailCard title="Jobbook" plain={partner}><JobbookCard jobId={job.id} /></RailCard>
        </aside>
      </div>
    </div>
  );
}
