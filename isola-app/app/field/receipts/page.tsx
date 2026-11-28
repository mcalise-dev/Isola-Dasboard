import { redirect } from "next/navigation";

// Receipts now live on Team Up (materials is one of the things Tyler can log there)
export default function Page() {
  redirect("/field/teamup");
}
