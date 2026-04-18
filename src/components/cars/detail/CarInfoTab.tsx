// Info tab — composes image, specs, status, pricing, and inspection-note
// cards. Mirrors CustomerInfoTab's thin-composer pattern.

import type { CarPipelineDeal } from '@/hooks/useCarPipelineDeals';
import type { CarSaleHeader } from '@/hooks/useCarSale';
import type { Car } from '@/hooks/useCars';
import { CarImageCard } from './CarImageCard';
import { CarInspectionNotesCard } from './CarInspectionNotesCard';
import { CarPricingCard } from './CarPricingCard';
import { CarSpecsCard } from './CarSpecsCard';
import { CarStatusCard } from './CarStatusCard';

interface CarInfoTabProps {
  car: Car;
  carSale?: CarSaleHeader | null;
  activePipelineDeals?: CarPipelineDeal[];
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
