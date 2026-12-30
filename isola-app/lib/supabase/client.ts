import { createBrowserClient } from "@supabase/ssr";
import { sampleFetch } from "@/lib/sample/fetch";

export const SUPABASE_URL =
  "https://sample.invalid";
export const SUPABASE_KEY =
  "sample";

// PREVIEW ONLY: every call is answered from made-up rows in the browser. Never merge to main.
export function createClient() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: sampleFetch } });
}

