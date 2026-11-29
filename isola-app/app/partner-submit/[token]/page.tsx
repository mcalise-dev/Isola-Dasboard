import PartnerSubmit from "@/components/partner/PartnerSubmit";

export const metadata = { title: "Materials — Isola Excavation & Design" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PartnerSubmit token={token} />;
}
