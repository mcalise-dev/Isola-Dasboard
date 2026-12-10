import { redirect } from "next/navigation";
// v10.1: the THM tab lives under Partnerships now; old links land there.
export default function Page() { redirect("/partnerships/thm"); }
