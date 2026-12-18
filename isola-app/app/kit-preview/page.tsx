"use client";
// PREVIEW ONLY (branch job-kit-tab): a screenshot stand-in for the new Tools & materials tab, filled with a copy
// of the Coletta wall job's list. Renders only on *.vercel.app preview hosts and on next dev. Removed before going live.
import { useEffect, useState } from "react";
import KitBoard, { type KitNeed, type KitStep } from "@/components/field/KitBoard";

const T = (item: string, source: string, work_date: string | null, notes: string | null = null, qty: string | null = null): KitNeed =>
  ({ id: "t" + item, kind: "tool", item, qty, notes, source, bring_by: "Mike", got: false, work_date });
const M = (item: string, qty: string, source: string | null, notes: string | null = null, bring_by: string | null = "Mike", got = false): KitNeed =>
  ({ id: "m" + item, kind: "material", item, qty, notes, source, bring_by, got, got_by: got ? "Mike" : null, work_date: null });
const D = "2026-12-19";
const NEEDS: KitNeed[] = [
  T("Mud Mixer", "Sunbelt", null), T("Stakes", "Shop", null, null, "10"), T("Forms", "Home Depot", null), T("Demo Saw", "Shop", D),
  T("Hedge trimmers", "Shop", D, "Clear 18 in path behind wall"), T("Rake", "Shop", D), T("Blower", "Shop", D), T("Rubbermaid shovel", "Shop", D),
  T("Trailer", "Shop", D, "Haul brush"), T("Sledgehammer", "Shop", D), T("Shovel", "Shop", D), T("Pick", "Shop", D),
  T("Tarp", "Shop", D, "For the good stones"), T("Line", "Shop", D), T("Wheelbarrow", "Shop", D),
  M("Stone", "2 Yds", "New England Stone Source", null, null), M("Concrete", "1 Pallet", "Home Depot", null, null), M("Mortar", "3 Bags", "Home Depot", null, null),
  M("Crushed Stone", "1 yd", "Hiltop"), M("2x6 x 12 ft", "3", "Home Depot", "Cap form sides"), M("2x4 x 12 ft", "2", "Home Depot", "Flat floor under front/back for 2 in overhang"),
  M("2x4 x 8 ft", "3", "Home Depot", "End floor + 6-8 legs"), M("1x3 furring x 8 ft", "2", "Home Depot", "Cross pieces every ~3 ft"),
  M("18 in wood stakes", "1 bundle", "Home Depot", "For the legs"), M("2-1/2 in deck screws", "1 box", "Home Depot"), M("Metal L brackets", "2", "Home Depot", "Form corner"),
  M("Form release", "1", null, "Bought by Mike 12/18", "Mike", true), M("80 lb concrete (cap)", "12 bags", "Home Depot", "Cap 11 ft x 28 in x 3 in"),
];
const S = (i: number, label: string, work_date: string | null, assignee: string | null = null): KitStep => ({ id: "s" + i, label, done: false, assignee, work_date, sort: i });
const STEPS: KitStep[] = [
  S(0, "DEMO: Remove Wall and Plantings", null, "Adam"), S(1, "PREP: Prep", null, "Adam"), S(2, "BUILD: Build Wall", null, "Adam"),
  S(10, "BRING: hedge trimmers, rake, blower, Rubbermaid shovel, trailer", D), S(11, "BRING: demo saw, sledgehammer, shovel, pick, tarp, line, wheelbarrow", D),
  S(12, "Clear an 18 in path behind the wall; load brush in the trailer", D), S(13, "Cut the 11 ft section with the demo saw", D),
  S(14, "Take the wall apart; pile good stones on the tarp", D), S(15, "Chip concrete off the stones; keep it for backing", D),
];

export default function KitPreview() {
  const [ok, setOk] = useState(false);
  const [needs, setNeeds] = useState(NEEDS);
  const [steps, setSteps] = useState(STEPS);
  useEffect(() => { const h = window.location.hostname; setOk(h.endsWith(".vercel.app") || h === "localhost"); }, []);
  if (!ok) return null;
  return (
    <div className="mx-auto max-w-3xl p-4">
      <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[13px] text-amber-200">Preview copy of the Coletta wall job. Taps here save nothing.</div>
      <h1 className="text-[20px] font-bold text-white">Mike Coletta Wall Repair</h1>
      <p className="mb-3 text-sm text-neutral-400">55 Darwin Ave, Woonsocket · Tools & materials tab</p>
      <KitBoard needs={needs} steps={steps} dates={[]} me="Mike" quietMine
        onToggleNeed={(n, g) => setNeeds((s) => s.map((x) => (x.id === n.id ? { ...x, got: g, got_by: g ? "Mike" : null } : x)))}
        onToggleStep={(k, d) => setSteps((s) => s.map((x) => (x.id === k.id ? { ...x, done: d } : x)))}
        onAdd={async () => true} />
    </div>
  );
}
