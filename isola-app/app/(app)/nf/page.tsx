import { redirect } from "next/navigation";
// v10.1: the Nature's Frontier tab lives under Partnerships now; old links land there.
export default function Page() { redirect("/partnerships/nf"); }
