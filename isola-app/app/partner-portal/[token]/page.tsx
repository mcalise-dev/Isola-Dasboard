import PartnerPortal from "@/components/partner/PartnerPortal";

export const metadata = { title: "Isola Nature's Frontier Job Dashboard" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PartnerPortal token={token} />;
}
