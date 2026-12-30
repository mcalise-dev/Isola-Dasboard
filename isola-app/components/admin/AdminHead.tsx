"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, HardHat } from "lucide-react";
import { PageHeader } from "@/components/ui/bits";
import { cn } from "@/lib/utils";

const PARTS = [
  { href: "/admin", label: "Client portals", sub: "Pages, sign-in, jobs and emails", icon: Building2 },
  { href: "/admin/crew", label: "Crew", sub: "Logins, passwords and pay rates", icon: HardHat },
];

export default function AdminHead() {
  const path = usePathname();
  return (
    <div>
      <PageHeader title="Admin" sub="Who gets in, and what they see. Only you can open this page." />
      <nav aria-label="Admin" className="mb-5 grid grid-cols-2 gap-2 md:mb-6 md:max-w-2xl md:gap-3">
        {PARTS.map((p) => {
          const on = path === p.href, Icon = p.icon;
          return (
            <Link key={p.href} href={p.href} aria-current={on ? "page" : undefined}
              className={cn("flex min-h-[52px] items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors", on ? "border-brand bg-brand/[0.08]" : "border-border hover:border-white/25")}>
              <Icon size={19} className={cn("shrink-0", on ? "text-brand" : "text-neutral-500")} />
              <span className="min-w-0">
                <span className={cn("block text-[15px] font-semibold", on ? "text-white" : "text-neutral-300")}>{p.label}</span>
                <span className="hidden truncate text-[13px] text-neutral-400 md:block">{p.sub}</span>
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
