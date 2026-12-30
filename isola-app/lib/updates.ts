// v107: text rules for updates posted from a job. These mirror the database (crew_strip_money, crew_safe_text),
// which has the last word; they're here so the preview shows what the client or the crew will really read.
export function stripMoney(t: string) {
  return t.replace(/\$\s*[0-9][0-9,]*(\.[0-9]+)?\s*k?(\s*(\/|per)\s*(hr|hour|day|yd|yard|sf|sq\.? ?ft|ton|ea|each|lf|ft)\.?)?/gi, "")
    .replace(/[ \t]{2,}/g, " ").replace(/[ \t]*\n[ \t]*/g, "\n").trim();
}
const MONEY_LINE = /(\$|price|cost|total|deposit|payment|invoice|budget|margin|profit|per sq|\/sf|\/hr|\/day|\/yd)/i;
export function crewClean(t: string) {
  return stripMoney(t.split("\n").filter((l) => !MONEY_LINE.test(l)).join("\n"));
}
/** "today at 6 PM" / "Thu, Dec 31 at 6 PM", in Isola's time zone */
export function whenLive(iso: string) {
  const day = (d: Date) => d.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" });
  const d = new Date(iso), now = new Date(), tmr = new Date(now.getTime() + 86400000);
  const time = d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).replace(":00", "");
  return `${day(d) === day(now) ? "today" : day(d) === day(tmr) ? "tomorrow" : day(d)} at ${time}`;
}
export const isWaiting = (publishAt?: string | null) => !!publishAt && new Date(publishAt).getTime() > Date.now();
