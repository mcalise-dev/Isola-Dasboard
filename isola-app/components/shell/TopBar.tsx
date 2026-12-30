"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Bell, Plus, Briefcase, UserPlus, Camera, ListChecks, Target, LogOut, CircleDot } from "lucide-react";
import { SearchButton, openNew } from "@/components/SearchPalette";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/bits";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger, PopoverClose } from "@/components/ui/popover";
import { useAttention, dismissAlerts } from "@/lib/attention";
import { showError, showToast } from "@/components/Toaster";
import { logout } from "@/app/login/actions";
import { cn } from "@/lib/utils";
import ThemeToggle from "@/components/ThemeToggle";

const DOT = { high: "bg-red-400", mid: "bg-amber-400", low: "bg-neutral-500" } as const;

// v8.3: back arrow — returns to the screen you were just on. It only steps back inside the app;
// opened straight from a link or bookmark (nothing to go back to), it goes Home instead.
function BackButton() {
  const router = useRouter();
  const path = usePathname();
  const first = useRef<string | null>(null);
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    if (first.current === null) {
      first.current = path;
      try { if (sessionStorage.getItem("isola:moved") === "1") setMoved(true); } catch { /* private mode */ }
    } else if (path !== first.current) {
      setMoved(true);
      try { sessionStorage.setItem("isola:moved", "1"); } catch { /* private mode */ }
    }
  }, [path]);
  if (path === "/home" && !moved) return null;
  return (
    <button type="button" aria-label="Back" title="Back"
      onClick={() => (moved && window.history.length > 1 ? router.back() : router.push("/home"))}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-200 hover:bg-accent hover:text-white">
      <ArrowLeft size={22} strokeWidth={2.4} />
    </button>
  );
}

export default function TopBar() {
  const a = useAttention();
  const router = useRouter();
  const n = a ? a.alerts.filter((i) => i.level !== "low").length : 0;
  const clearAll = () => {
    if (!a?.alerts.length) return;
    const count = a.alerts.length;
    dismissAlerts(a.alerts)
      .then(() => showToast(`Cleared ${count} alert${count === 1 ? "" : "s"}`))
      .catch((e) => showError("Couldn't clear alerts: " + (e?.message ?? e)));
  };
  return (
    <header className="sticky top-0 z-40 border-b-2 border-brand bg-background/90 backdrop-blur-md pt-[env(safe-area-inset-top)]">
      <div className="flex h-12 items-center gap-2 px-2 md:h-14 md:gap-3 md:px-4">
        <BackButton />
        <Link href="/home" className="flex shrink-0 items-center gap-2.5 md:w-[212px]">
          <Image src="/isola-badge.png" alt="Isola" width={32} height={32} className="rounded-full ring-1 ring-white/15" />
          <span className="flex flex-col leading-none">
            <span className="text-[14px] font-bold tracking-[0.22em] text-white">ISOLA</span>
            <span className="mt-0.5 text-[11px] font-semibold text-brand">On The Go</span>
          </span>
        </Link>
        <div className="flex min-w-0 flex-1 justify-end md:justify-start"><SearchButton /></div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="hidden md:inline-flex"><Plus size={16} strokeWidth={2.6} /> New</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => openNew("job")}><Briefcase size={16} /> Job <DropdownMenuShortcut><Kbd>N</Kbd></DropdownMenuShortcut></DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openNew("lead")}><UserPlus size={16} /> Lead</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openNew("receipt")}><Camera size={16} /> Receipt</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openNew("task")}><ListChecks size={16} /> Task</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => openNew("target")}><Target size={16} /> Marketing target</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event("isola:quickadd"))}><CircleDot size={16} /> More…</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <span className="hidden md:block"><ThemeToggle /></span>
        <Popover>
          <PopoverTrigger asChild>
            <button aria-label={`Alerts${n ? ` (${n})` : ""}`} className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-300 hover:bg-accent hover:text-white">
              <Bell size={19} />
              {n ? <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[11px] font-bold leading-[18px] text-white">{n > 99 ? "99+" : n}</span> : null}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-[360px] max-w-[calc(100vw-1.5rem)] p-0">
            <div className="flex items-center border-b border-border px-4 py-3">
              <span className="text-sm font-semibold text-white">Needs attention</span>
              <span className="ml-auto flex items-center gap-3">
                {a?.alerts.length ? <button onClick={clearAll} className="text-xs font-semibold text-neutral-400 hover:text-white">Clear all</button> : null}
                <PopoverClose asChild><Link href="/home" className="text-xs font-semibold text-neutral-400 hover:text-white">Open Home</Link></PopoverClose>
              </span>
            </div>
            <div className="max-h-[420px] overflow-y-auto scroll-thin py-1">
              {!a ? <div className="space-y-2 p-3"><div className="skeleton h-10" /><div className="skeleton h-10" /></div> : null}
              {a && !a.alerts.length ? <p className="px-4 py-8 text-center text-sm text-neutral-500">All clear. Nothing needs you right now.</p> : null}
              {a?.alerts.slice(0, 12).map((i) => (
                <PopoverClose asChild key={i.id}>
                  <button onClick={() => router.push(i.href)} className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-accent">
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", DOT[i.level])} />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-neutral-500">{i.kind}</span>
                      <span className="block truncate text-sm font-medium text-white">{i.title}</span>
                      <span className="block truncate text-xs text-neutral-400">{i.sub}</span>
                    </span>
                  </button>
                </PopoverClose>
              ))}
            </div>
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label="Account" className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-neutral-950 md:flex">MC</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Mike Calise · Isola LLC</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => router.push("/crew")}>Crew logins</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => router.push("/docs")}>Documents & insurance</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => { const f = document.getElementById("logout-form") as HTMLFormElement | null; f?.requestSubmit(); }}><LogOut size={16} /> Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <form id="logout-form" action={logout} className="hidden" />
      </div>
    </header>
  );
}
