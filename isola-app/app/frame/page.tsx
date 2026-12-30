"use client";
// PREVIEW ONLY: shows screens at a set size side by side, for before and after pictures and an
// overflow check. ?p=/home,/money &w=390 &h=844 &t=dark|light &c=text of a button to press. Never merge to main.
import { useEffect, useRef, useState } from "react";

function One({ p, w, h, c }: { p: string; w: number; h: number; c: string[] }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [note, setNote] = useState("loading");
  useEffect(() => {
    const doc = () => ref.current?.contentDocument;
    c.forEach((label, i) => window.setTimeout(() => {
      const b = [...(doc()?.querySelectorAll<HTMLElement>("button,a,[role=tab]") ?? [])].find((x) => (x.textContent ?? "").trim().startsWith(label) || x.getAttribute("aria-label") === label);
      const o = { bubbles: true, cancelable: true, button: 0 } as any;
      b?.dispatchEvent(new PointerEvent("pointerdown", o)); b?.dispatchEvent(new MouseEvent("mousedown", o)); b?.dispatchEvent(new PointerEvent("pointerup", o)); b?.click();
    }, 2500 + i * 900));
    const t = window.setTimeout(() => {
      const d = doc(); if (!d) return;
      const wide = d.documentElement.clientWidth;
      const clipped = (el: Element) => { for (let x = el.parentElement; x && x !== d.body; x = x.parentElement) { const o = d.defaultView!.getComputedStyle(x).overflowX; if (o !== "visible") return true; } return false; };
      const out = [...d.querySelectorAll("main *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > wide + 1 && !clipped(e); }).slice(0, 3).map((e) => `${e.tagName}:${(e.textContent ?? "").slice(0, 30)}`);
      const main = d.querySelector("main")?.getBoundingClientRect().height ?? 0;
      setNote(`${p} | page ${Math.round(main)} px tall | sideways ${d.documentElement.scrollWidth > wide ? "YES" : "no"} | past edge ${out.length ? out.join(" ; ") : "none"}`);
    }, 3200 + c.length * 900);
    return () => window.clearTimeout(t);
  }, [p, w]); // eslint-disable-line
  return <div style={{ width: w }}><div aria-hidden="true"><iframe ref={ref} title={p} src={p} scrolling="no" style={{ width: w, height: h, border: 0, display: "block" }} /></div><p style={{ color: "#888", font: "11px sans-serif", padding: 4 }}>{note}</p></div>;
}

export default function Frame() {
  const [s, setS] = useState<{ p: string[]; w: number; h: number; c: string[] } | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    try { localStorage.setItem("isola-theme", q.get("t") ?? "dark"); ["isola.jobs.view", "isola.jobs.mode", "isola.nav.open", "isola.nav.shut"].forEach((k) => localStorage.removeItem(k)); } catch {}
    setS({ p: (q.get("p") ?? "/home").split(",").map((x) => x.replace(/^j(\d+)/, (_, n) => `/jobs/10000000-0000-4000-8000-${n.padStart(12, "0")}`)), w: Number(q.get("w")) || 390, h: Number(q.get("h")) || 844, c: (q.get("c") ?? "").split("|").filter(Boolean) });
  }, []);
  // the frames load a moment later and the Vercel toolbar is hidden, so pictures stay clean
  const [go, setGo] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setGo(true), 1500); return () => window.clearTimeout(t); }, []);
  if (!s || !go) return <style>{"vercel-live-feedback{display:none!important}"}</style>;
  return <div style={{ display: "flex", overflow: "hidden", gap: 14, alignItems: "flex-start", background: "#26292d" }}><style>{"vercel-live-feedback{display:none!important}"}</style>{s.p.map((p) => <One key={p} p={p} w={s.w} h={s.h} c={s.c} />)}</div>;
}
