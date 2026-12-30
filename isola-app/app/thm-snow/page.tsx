import type { Metadata } from "next";
import SnowLog from "@/components/snowlog/SnowLog";
import Toaster from "@/components/Toaster";
import DialogHost from "@/components/Dialogs";
import OfflineCache from "@/components/OfflineCache";
import "@/components/snowlog/snowlog.css";

export const metadata: Metadata = { title: "THM Snow" };
// Outside the (app) group on purpose: THM's log has its own look and its own bottom bar.
export default function Page() {
  return (<><SnowLog /><Toaster /><DialogHost /><OfflineCache /></>);
}
