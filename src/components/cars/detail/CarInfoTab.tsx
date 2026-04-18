// Info tab — composes image, specs, status, pricing, and inspection-note
// cards. Mirrors CustomerInfoTab's thin-composer pattern.
import type { Car } from '@/hooks/useCars';
import { CarImageCard } from './CarImageCard';
import { CarInspectionNotesCard } from './CarInspectionNotesCard';
import { CarPricingCard } from './CarPricingCard';
import { CarSpecsCard } from './CarSpecsCard';
import { CarStatusCard } from './CarStatusCard';

interface CarInfoTabProps {
  car: Car;
  carSale?: {
    id: string;
    status: string;
    customer?: {
      id: string;
      first_name: string | null;
      last_name: string | null;
      company_name: string | null;
      customer_type: string;
    } | null;
  } | null;
  activePipelineDeals?: { id: string; deal_name: string; stage: string }[];
}

export function CarInfoTab({ car, carSale, activePipelineDeals }: CarInfoTabProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
      <div className="space-y-5">
        <CarImageCard car={car} />
        <CarSpecsCard car={car} />
      </div>

      <div className="space-y-5">
        <CarStatusCard car={car} carSale={carSale} activePipelineDeals={activePipelineDeals} />
        <CarPricingCard car={car} />
        <CarInspectionNotesCard car={car} />
      </div>
    </div>
  );
}
