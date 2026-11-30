import Image from "next/image";
import type { PartnerInfo } from "@/lib/partners";

// Isola × partner co-brand (Isola logo next to theirs), shown at the top of the partner's tab
export default function PartnerBrand({ p, className = "" }: { p: PartnerInfo; className?: string }) {
  return (
    <div className={`flex justify-center ${className}`}>
      <Image src={p.brand} alt={`Isola Excavation & Design × ${p.name}`} width={1000} height={417} priority
        className="h-auto w-full max-w-[420px] rounded-xl" />
    </div>
  );
}
