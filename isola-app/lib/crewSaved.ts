"use client";
// v10: keeps the last Today list and the last few jobs a crew phone opened, so they open right away and still
// show with no signal. Job details only (no pay, no photos). Wiped on Sign out and when someone else signs in.
const PRE = "isola-crew:";
const MAX_JOBS = 12;
export function save(key: string, data: any) {
  try {
    localStorage.setItem(PRE + key, JSON.stringify({ at: Date.now(), data }));
    const jobs = Object.keys(localStorage).filter((k) => k.startsWith(PRE + "job:"));
    if (jobs.length > MAX_JOBS) jobs.map((k) => ({ k, at: JSON.parse(localStorage.getItem(k) || "{}").at ?? 0 })).sort((a, b) => a.at - b.at).slice(0, jobs.length - MAX_JOBS).forEach((x) => localStorage.removeItem(x.k));
  } catch { /* full or private mode: just no saved copy */ }
}
export function saved<T = any>(key: string): { at: number; data: T } | null {
  try { const v = localStorage.getItem(PRE + key); return v ? JSON.parse(v) : null; } catch { return null; }
}
export function wipe() { try { Object.keys(localStorage).filter((k) => k.startsWith(PRE)).forEach((k) => localStorage.removeItem(k)); } catch { /* nothing saved */ } }
/** true when a call failed because of the signal, not because the database said no */
export const noSignal = (e: any) => !!e && !e.code;
