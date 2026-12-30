import { redirect } from "next/navigation";

// v108: the PIN clock is gone. Saved links to it open the crew page, where everyone clocks in with their own
// login (middleware sends anyone who isn't signed in to the sign-in page first).
export default function Page() { redirect("/field"); }
