"use client";
import Link from "next/link";
import { useState } from "react";
import { MapPin, ChevronRight, ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { locale, useT } from "@/lib/crewLang";

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const dayLabel = (s: string) => {
  const today = iso(new Date()), tmr = iso(addDays(new Date(), 1));
  const [y, m, d] = s.split("-").map(Number);
  const nice = new Date(y, m - 1, d).toLocaleDateString(locale(), { weekday: "long", month: "short", day: "numeric" });
  const es = locale() !== "en-US";
  return s === today ? `${es ? "Hoy" : "Today"} · ${nice}` : s === tmr ? `${es ? "Mañana" : "Tomorrow"} · ${nice}` : nice;
};
/** "Wed, Dec 30" */
export const dayShort = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale(), { weekday: "short", month: "short", day: "numeric" });
};
export const mapsTo = (a: string) => "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(a);

// v10: one box with lines between the rows, instead of a box per row
export const Box = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn("overflow-hidden rounded-xl border border-border bg-card divide-y divide-border", className)}>{children}</div>
);

// a long list shows its first few rows; the rest is one tap
export function Rows({ items, first = 4, render }: { items: any[]; first?: number; render: (x: any, i: number) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  const { t } = useT();
  const more = items.length > first + 1;
  return (
    <Box>
      {(all || !more ? items : items.slice(0, first)).map(render)}
      {more ? <button onClick={() => setAll(!all)} className="flex min-h-[46px] w-full items-center justify-center text-[14px] font-semibold text-neutral-300">{all ? t("Show fewer") : t("Show all {n}", { n: items.length })}</button> : null}
    </Box>
  );
}

// one line that opens (phases, places, long lists)
export function Fold({ title, hint, children, open: start = false }: { title: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(start);
  return (
    <div>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-[48px] w-full items-center gap-2 px-3.5 text-left">
        <span className="shrink-0 text-[15px] font-semibold text-white">{title}</span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-neutral-400">{hint}</span>
        <ChevronDown size={18} className={cn("shrink-0 text-neutral-500 transition-transform", open && "rotate-180")} />
      </button>
      {open ? <div className="border-t border-border">{children}</div> : null}
    </div>
  );
}

export type Stop = {
  entry_id: string; entry_date: string; job_id: string | null; job_name: string | null; customer: string | null;
  location: string | null; work_type: string | null; label: string | null; notes: string | null; assignee: string | null; mine: boolean;
};

export function StopCard({ s, n }: { s: Stop; n?: number }) {
  const { t } = useT();
  const body = (
    <div className={cn("flex items-center gap-3 border-l-[3px] px-3 py-2.5 min-h-[56px]", s.mine ? "border-l-brand" : "border-l-transparent")}>
      {n ? <span className="shrink-0 w-7 h-7 rounded-full bg-neutral-800 text-white text-sm font-bold flex items-center justify-center">{n}</span> : null}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[15px] font-semibold text-white">{s.job_name || s.label || "—"}</span>
          {s.mine ? <span className="shrink-0 rounded-full bg-brand text-neutral-950 px-2 text-[12px] font-bold leading-5">{t("You")}</span> : null}
        </div>
        {s.location ? <div className="truncate text-[13px] text-neutral-300 flex items-center gap-1"><MapPin size={13} className="shrink-0 text-neutral-500" />{s.location}</div> : null}
        <div className="truncate text-[13px] text-neutral-400">{[s.work_type, s.assignee ? t("Crew: {n}", { n: s.assignee }) : null].filter(Boolean).join(" · ")}</div>
        {s.notes ? <div className="mt-0.5 text-[13px] text-amber-200/90">{s.notes}</div> : null}
      </div>
      {s.job_id ? <ChevronRight size={18} className="shrink-0 text-neutral-500" /> : null}
    </div>
  );
  return s.job_id ? <Link href={`/field/job/${s.job_id}`} className="block active:bg-white/[0.04]">{body}</Link> : body;
}

// a row in a Box: tap the square to check it off
export function CheckRow({ done, title, sub, onToggle, href }: { done: boolean; title: string; sub?: string; onToggle: () => void; href?: string }) {
  return (
    <div className="flex items-center gap-1 pl-1 pr-3.5 min-h-[52px]">
      <button onClick={onToggle} aria-label={(done ? "Mark not done: " : "Mark done: ") + title} className="flex h-12 w-12 shrink-0 items-center justify-center">
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg border-2", done ? "bg-emerald-400 border-emerald-400 text-neutral-900" : "border-neutral-500 text-transparent")}><Check size={17} strokeWidth={3} /></span>
      </button>
      <div className="min-w-0 flex-1 py-2">
        <div className={cn("text-[15px] leading-snug", done ? "text-neutral-500 line-through" : "text-white font-medium")}>{title}</div>
        {sub ? (href ? <Link href={href} className="block truncate text-[13px] text-neutral-400 underline decoration-neutral-700 underline-offset-2">{sub}</Link> : <div className="text-[13px] text-neutral-400">{sub}</div>) : null}
      </div>
    </div>
  );
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-neutral-700 px-4 py-4 text-center">
      <p className="text-[15px] font-semibold text-white">{title}</p>
      {sub ? <p className="mt-0.5 text-[13px] text-neutral-400">{sub}</p> : null}
    </div>
  );
}

export const Title = ({ children, sub, right }: { children: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode }) => (
  <div className="flex items-center gap-3">
    <div className="min-w-0 flex-1">
      <h1 className="text-xl font-semibold leading-tight text-white first-letter:uppercase">{children}</h1>
      {sub ? <p className="text-[13px] text-neutral-400">{sub}</p> : null}
    </div>
    {right}
  </div>
);

export const H = ({ children, n, right }: { children: React.ReactNode; n?: number; right?: React.ReactNode }) => (
  <div className="mt-5 mb-1.5 flex items-baseline gap-2">
    <h2 className="text-[15px] font-semibold text-white">{children}{n ? <span className="ml-1.5 text-[13px] font-normal text-neutral-500">{n}</span> : null}</h2>
    {right ? <span className="ml-auto">{right}</span> : null}
  </div>
);

/** Shown when a page couldn't be read, so an empty list never looks like "nothing there". */
export function NotLoaded({ retry }: { retry: () => void }) {
  const { t } = useT();
  return (
    <div role="status" className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-card p-3">
      <p className="min-w-0 flex-1 text-[15px] text-neutral-200">{t("This page couldn't load. Check your signal.")}</p>
      <button type="button" onClick={retry} className="min-h-[44px] shrink-0 rounded-lg border border-white/[0.14] px-3 text-[14px] font-semibold text-white">{t("Try again")}</button>
    </div>
  );
}
