import PartnerPortal from "@/components/partner/PartnerPortal";

export const metadata = { title: "Our jobs — Isola Excavation & Design" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PartnerPortal token={token} />;
}
