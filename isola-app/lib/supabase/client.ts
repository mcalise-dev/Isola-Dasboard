import { createBrowserClient } from "@supabase/ssr";
import { createOfflineFetch, startOfflineQueue } from "@/lib/offlineQueue";

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://xkgfekvgftithakacldr.supabase.co";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "sb_publishable_hqX-MF3doDbFAXHKLMU_TQ_EvLsxz33";

// v4.9: table writes made with no signal are queued in IndexedDB and replayed when back online
// (lib/offlineQueue.ts). On the server this fetch passes straight through.
// The token getter reads the session via auth (GET/auth paths — never queued).
const offlineFetch = createOfflineFetch({
  supabaseUrl: SUPABASE_URL,
  apiKey: SUPABASE_KEY,
  getAccessToken: async () => (await createClient().auth.getSession()).data.session?.access_token ?? null,
});

// PREVIEW BRANCH ONLY: made-up data for /site/snow-sample. Never merge.
const SAMPLE_SNOW = [
  { id: "1", entry_date: "2026-12-27", kind: "hours", hours: 6, rate: 30, amount: 180, note: "SAMPLE overnight storm", settled_date: null },
  { id: "2", entry_date: "2026-12-20", kind: "hours", hours: 4.5, rate: 30, amount: 135, note: "SAMPLE salting", settled_date: null },
  { id: "3", entry_date: "2026-12-22", kind: "commission", hours: null, rate: null, amount: 500, note: "SAMPLE account", settled_date: null },
];
const SAMPLE_TAB = {
  owed_to_thm: 5328.4, owed_to_isola: 0, net: 5328.4, waiting: 0,
  jobs: [{ id: "x", name: "Your two open THM jobs", location: null, status: "complete", holder: "isola", deal: "split",
    direction: "isola_owes_thm", settled: false, estimate: false, total: 5328.4,
    lines: [{ kind: "split", label: "What the tab shows today", detail: null, amount: 5328.4, estimate: false }] }],
};
function sampleClient(): any {
  const q: any = { select: () => q, order: () => q, then: (ok: any) => Promise.resolve({ data: SAMPLE_SNOW, error: null }).then(ok) };
  return { from: () => q, rpc: () => Promise.resolve({ data: SAMPLE_TAB, error: null }) };
}

export function createClient(): ReturnType<typeof createBrowserClient> {
  if (typeof window === "undefined" || window.location.pathname === "/site/snow-sample") return sampleClient();
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: offlineFetch } });
}

if (typeof window !== "undefined") startOfflineQueue();
