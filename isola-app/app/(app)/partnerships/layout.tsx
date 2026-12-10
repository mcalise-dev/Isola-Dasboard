import PartnershipTabs from "@/components/partner/PartnershipTabs";

// v10.1 (12/10/26): Partnerships — the in-depth THM and Nature's Frontier tabs, one sub-tab each.
// What you owe them also shows on Payroll, from the same statements.
export default function PartnershipsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <PartnershipTabs />
      {children}
    </div>
  );
}
