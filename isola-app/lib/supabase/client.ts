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

// PREVIEW BRANCH ONLY: made-up data for /site/snow-sample, kept in memory. Never merge.
const h = (id: string, event: string, entry_date: string, hours: number, note: string, settled_date: string | null = null) =>
  ({ id, event, entry_date, kind: "hours", hours, rate: 35, amount: hours * 35, note, settled_date });
const c = (id: string, event: string, entry_date: string, amount: number, settled_date: string | null = null) =>
  ({ id, event, entry_date, kind: "commission", hours: null, rate: null, amount, note: null, settled_date });
let SAMPLE_SNOW: any[] = [
  h("1", "Sample storm 3", "2026-12-28", 5, "11 PM to 4 AM"),
  h("2", "Sample storm 2", "2026-12-20", 6, "10 PM to 4 AM"), h("3", "Sample storm 2", "2026-12-21", 2.5, "6 AM to 8:30 AM"), c("4", "Sample storm 2", "2026-12-20", 400),
  h("5", "Sample storm 1", "2026-12-05", 4, "1 AM to 5 AM", "2026-12-15"), c("6", "Sample storm 1", "2026-12-05", 250, "2026-12-15"),
];
const SAMPLE_TAB = {
  owed_to_thm: 2400, owed_to_isola: 0, net: 2400, waiting: 0,
  jobs: [{ id: "x", name: "Sample job", location: null, status: "complete", holder: "isola", deal: "split",
    direction: "isola_owes_thm", settled: false, estimate: false, total: 2400,
    lines: [{ kind: "split", label: "Made-up split", detail: null, amount: 2400, estimate: false }] }],
};
function sampleClient(): any {
  const run = (f: () => any) => new Promise((r) => setTimeout(() => { const error = f() ?? null; r({ data: null, error }); }, 300));
  const q: any = { select: () => q, order: () => q, then: (ok: any) => Promise.resolve({ data: [...SAMPLE_SNOW], error: null }).then(ok),
    insert: (r: any) => run(() => { SAMPLE_SNOW = [...SAMPLE_SNOW, { ...r, amount: r.commission }]; }),
    update: (v: any) => ({ eq: (_: string, id: string) => run(() => { SAMPLE_SNOW = SAMPLE_SNOW.map((e) => (e.id === id ? { ...e, amount: v.commission } : e)); }) }),
    delete: () => ({ eq: (_: string, id: string) => run(() => { SAMPLE_SNOW = SAMPLE_SNOW.filter((e) => e.id !== id); }) }) };
  return { from: () => q, rpc: () => Promise.resolve({ data: SAMPLE_TAB, error: null }) };
}

export function createClient(): ReturnType<typeof createBrowserClient> {
  if (typeof window === "undefined" || window.location.pathname === "/site/snow-sample") return sampleClient();
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: offlineFetch } });
}

if (typeof window !== "undefined") startOfflineQueue();
