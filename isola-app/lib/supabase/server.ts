import { cookies } from "next/headers";
// PREVIEW ONLY: stands in for the signed-in check. ?as=alex acts as crew, anything else as the owner. Never merge to main.
export async function createClient(): Promise<any> {
  const as = (await cookies()).get("sample-as")?.value ?? "mike";
  return { rpc: async (f: string) => (f === "is_owner" ? { data: as === "mike", error: null } : { data: null, error: { message: "Off in the sample preview" } }) };
}
