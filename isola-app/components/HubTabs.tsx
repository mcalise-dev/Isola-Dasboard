"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { activeItem } from "@/lib/nav";

// v4.9: the screens under the current menu entry, as a tab strip at the top of the page —
// v10: plain words with an underline, one line on phone and desktop. The menu no longer repeats them.
export default function HubTabs() {
  const path = usePathname();
  const hit = activeItem(path);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>("[data-on='1']")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [path]);
  // hidden screens stay off the strip, except the one you're on (reached from search)
  const tabs = hit?.entry.tabs?.filter((t) => !t.hidden || t.href === hit.item.href);
  if (path.startsWith("/jobs/")) return null;
  if (!hit || !tabs || tabs.length < 2) return <div className="h-3 md:hidden" />;
  return (
    <div ref={strip} className="-mx-4 mb-3 flex gap-5 overflow-x-auto border-b border-border px-4 no-scrollbar md:mx-0 md:mb-5 md:gap-6 md:px-0">
      {tabs.map((it) => {
        const on = it.href === hit.item.href;
        return (
          <Link key={it.href} href={it.href} data-on={on ? "1" : "0"}
            aria-current={on ? "page" : undefined}
            className={`inline-flex min-h-[42px] shrink-0 items-center whitespace-nowrap border-b-2 text-sm font-semibold ${on ? "border-brand text-white" : "border-transparent text-neutral-400 hover:text-white"}`}>
            {it.label}
          </Link>
        );
      })}
    </div>
  );
}
