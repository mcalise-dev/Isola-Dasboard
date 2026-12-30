"use client";
import ThmStatement from "@/components/field/ThmStatement";
import Toaster from "@/components/Toaster";

// Preview branch only. Sample entries come from lib/supabase/client.ts on this branch; nothing reads the database.
export default function Page() {
  return (
    <main className="mx-auto w-full max-w-lg space-y-4 px-4 py-5">
      <div className="rounded-xl border border-amber-500/60 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-200">
        SAMPLE: every storm, hour and dollar below is made up
      </div>
      <h1 className="text-2xl font-bold text-white">THM tab</h1>
      <ThmStatement owner />
      <Toaster />
    </main>
  );
}
