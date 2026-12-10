"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PARTNERS } from "@/lib/partners";

// Sub-tabs under Partnerships: THM first, then every partner in lib/partners.
export default function PartnershipTabs() {
  const path = usePathname();
  const tabs = [
    { href: "/partnerships/thm", label: "THM" },
    ...PARTNERS.map((p) => ({ href: `/partnerships/${p.code.toLowerCase()}`, label: p.short })),
  ];
  return (
    <div className="mb-5 flex gap-1 border-b border-border">
      {tabs.map((t) => {
        const on = path === t.href || path.startsWith(t.href + "/");
        return (
          <Link key={t.href} href={t.href}
            className={`-mb-px border-b-2 px-3.5 py-2 text-sm font-semibold ${on ? "border-brand text-white" : "border-transparent text-neutral-400 hover:text-white"}`}>
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
