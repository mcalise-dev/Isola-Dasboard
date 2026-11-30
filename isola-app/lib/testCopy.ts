/* Test copy (Mike 11/30: "preview link first"): on a Vercel preview build (never on
   app.isola-ri.com or the main deploy) partner pages read real data but save nothing. */
export const isTestCopy = () => {
  if (process.env.NEXT_PUBLIC_VERCEL_ENV === "preview") return true;
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h.endsWith(".vercel.app") && h !== "isola-dashboard.vercel.app" && !h.startsWith("isola-dashboard-git-main");
};
