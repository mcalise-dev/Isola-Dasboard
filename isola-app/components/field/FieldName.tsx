"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/crewLang";
import { save, saved, wipe } from "@/lib/crewSaved";

export default function FieldName() {
  const [me, setMe] = useState<{ name?: string; role?: string } | null>(null);
  const { t } = useT();
  useEffect(() => {
    createClient().rpc("crew_me").then(({ data }: any) => {
      setMe(data ?? null);
      if (!data?.name) return;
      const was = saved<string>("who");
      if (was && was.data !== data.name) { wipe(); save("who", data.name); window.location.reload(); return; } // someone else's phone copy
      save("who", data.name);
    });
  }, []);
  // Mike previewing the crew app gets a way back
  if (me?.role === "owner") return <a href="/home" className="text-xs text-amber-300 underline underline-offset-2">Preview — back to my app</a>;
  return <div className="text-xs text-neutral-400 truncate">{me?.name ? t("Signed in as {n}", { n: me.name }) : " "}</div>;
}
