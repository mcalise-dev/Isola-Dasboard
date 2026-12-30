import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminHead from "@/components/admin/AdminHead";

export const dynamic = "force-dynamic";

// Owner only, checked here on the server before anything on this page is sent. Crew are already turned back by
// middleware, and the tables underneath only answer the owner; this makes the page itself refuse everyone else too.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const sb = await createClient();
  const { data, error } = await sb.rpc("is_owner");
  if (error) return <p className="rounded-xl border border-border px-4 py-6 text-sm text-neutral-300">Couldn&apos;t check your sign-in, so this page stayed closed. Refresh to try again.</p>;
  if (data !== true) redirect("/home");
  return <><AdminHead />{children}</>;
}
