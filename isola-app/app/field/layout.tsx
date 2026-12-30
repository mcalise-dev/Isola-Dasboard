import Image from "next/image";
import { logout } from "@/app/login/actions";
import FieldTabBar from "@/components/field/FieldTabBar";
import FieldName from "@/components/field/FieldName";
import FieldMain from "@/components/field/FieldMain";
import Toaster from "@/components/Toaster";
import DialogHost from "@/components/Dialogs";

// v4.4: the crew app. Crew logins land here and can't leave it (middleware).
// Everything on these screens comes from the crew_* database functions — no prices,
// no money, no pay rates, no customer list.
export default function FieldLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen">
      <header className="sticky top-0 z-30 bg-black/90 backdrop-blur-md border-b-2 border-brand pt-[env(safe-area-inset-top)]">
        <div className="h-12 flex items-center gap-2.5 px-4 max-w-2xl mx-auto">
          <Image src="/isola-badge.png" alt="Isola" width={32} height={32} className="rounded-full ring-1 ring-white/15" />
          <div className="min-w-0">
            <div className="text-[14px] font-bold tracking-[0.22em] text-white leading-tight">ISOLA <span className="tracking-normal font-semibold text-brand text-[12px]">Crew</span></div>
            <FieldName />
          </div>
          <form action={logout} className="ml-auto">
            <button className="text-sm text-neutral-400 hover:text-white min-h-[44px] px-1">Sign out</button>
          </form>
        </div>
      </header>
      <FieldMain>{children}</FieldMain>
      <FieldTabBar />
      <Toaster />
      <DialogHost />
    </div>
  );
}
