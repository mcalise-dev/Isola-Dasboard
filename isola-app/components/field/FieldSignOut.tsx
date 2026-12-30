"use client";
import { logout } from "@/app/login/actions";
import { wipe } from "@/lib/crewSaved";
import { setLang, useT } from "@/lib/crewLang";

export default function FieldSignOut() {
  const { t, lang } = useT();
  return (
    <div className="ml-auto flex items-center gap-1">
      <button onClick={() => setLang(lang === "es" ? "en" : "es")} className="min-h-[44px] px-2 text-sm font-semibold text-neutral-300">{lang === "es" ? "English" : "Español"}</button>
      <form action={logout} onSubmit={wipe}><button className="min-h-[44px] px-1 text-sm text-neutral-400 hover:text-white">{t("Sign out")}</button></form>
    </div>
  );
}
