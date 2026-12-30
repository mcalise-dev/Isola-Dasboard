"use client";
// PREVIEW ONLY: shows a screen at phone size, for side by side pictures. Never merge to main.
import { useEffect, useState } from "react";
export default function Frame() {
  const [s, setS] = useState<{ p: string; h: number; t: string } | null>(null);
  useEffect(() => { const q = new URLSearchParams(location.search); const t = q.get("t") ?? "dark"; try { localStorage.setItem("isola-theme", t); } catch {} setS({ p: q.get("p") ?? "/home", h: Number(q.get("h")) || 844, t }); }, []);
  if (!s) return null;
  return <iframe title="phone" src={s.p} style={{ width: 390, height: s.h, border: 0, display: "block" }} />;
}
