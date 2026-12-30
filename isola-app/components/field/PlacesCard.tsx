"use client";
// v8.8 crew job screen: places that matter for this job (site, dump, material/asphalt pickup).
// Each one: tap Directions to open Google Maps navigation; tap Call if a phone is on file. Supplier numbers only.
import { Navigation, Phone, MapPin, Trash2, Truck, Package, ParkingSquare } from "lucide-react";

export type Place = { id: string; kind: string; label?: string | null; name?: string | null; address: string; phone?: string | null; notes?: string | null };

export const directionsUrl = (a: string) => "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(a);
export const placeIcon = (k: string) => (k === "site" ? MapPin : k === "disposal" ? Trash2 : k === "parking" ? ParkingSquare : k === "pickup" ? Truck : Package);

export default function PlacesCard({ places }: { places: Place[] }) {
  if (!places?.length) return null;
  return (
    <div className="divide-y divide-border">
      {places.map((p) => {
        const Icon = placeIcon(p.kind);
        return (
          <div key={p.id} className="flex items-center gap-2.5 py-2 pl-3.5 pr-2">
            <Icon size={18} className="shrink-0 text-neutral-400" />
            <div className="min-w-0 flex-1">
              {p.label ? <div className="text-[12px] font-semibold text-brand">{p.label}</div> : null}
              <div className="text-[15px] font-semibold leading-snug text-white">{p.name || p.address}</div>
              {p.name ? <div className="text-[13px] text-neutral-300">{p.address}</div> : null}
              {p.notes ? <div className="text-[13px] leading-snug text-amber-100/90">{p.notes}</div> : null}
            </div>
            {p.phone ? <a href={"tel:" + p.phone.replace(/[^\d+]/g, "")} aria-label={`Call ${p.name || p.label || ""}`} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-white/[0.14] text-white"><Phone size={18} /></a> : null}
            <a href={directionsUrl(p.address)} target="_blank" rel="noreferrer" aria-label={`Directions to ${p.name || p.address}`} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand text-neutral-950"><Navigation size={18} /></a>
          </div>
        );
      })}
    </div>
  );
}
