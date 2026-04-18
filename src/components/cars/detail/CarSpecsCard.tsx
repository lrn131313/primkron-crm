import { ChevronDown, Info } from 'lucide-react';
import { useState } from 'react';
import { FieldGrid } from '@/components/customers/FieldGrid';
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';
import { CONDITION_LABELS, DRIVETRAIN_LABELS, FUEL_LABELS, TRANSMISSION_LABELS } from './carLabels';

interface CarSpecsCardProps {
  car: Car;
}

/**
 * Info-tab card: collapsible "Detalii Vehicul" block with three
 * FieldGrid sections (Specificații / Identificare / Aspect & Origine).
 * Owns its own collapsed/expanded state — isolating it here keeps the
 * toggle from rerendering sibling cards.
 */
export function CarSpecsCard({ car }: CarSpecsCardProps) {
  const [detailsExpanded, setDetailsExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(`crm:car_details_expanded:${car.id}`);
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const toggleDetails = () => {
    const next = !detailsExpanded;
    setDetailsExpanded(next);
    try {
      localStorage.setItem(`crm:car_details_expanded:${car.id}`, String(next));
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Info className="h-4 w-4 text-primary" />
          Detalii Vehicul
        </h3>
        <button
          type="button"
          onClick={toggleDetails}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          {detailsExpanded ? 'Ascunde Detalii' : 'Arată Detalii'}
          <ChevronDown
            className={cn(
              'h-3 w-3 transition-transform duration-200',
              detailsExpanded && 'rotate-180'
            )}
          />
        </button>
      </div>

      <div
        className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
        style={{ gridTemplateRows: detailsExpanded ? '1fr' : '0fr' }}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="bg-muted/30 rounded-md border border-border/60 p-3.5 divide-y divide-border">
            <FieldGrid
              title="Specificații"
              collapsible
              bare
              defaultExpanded
              storageKey={`crm:car_specs:${car.id}`}
              fields={[
                { label: 'An', value: car.year ? String(car.year) : null },
                {
                  label: 'Km',
                  value: car.mileage != null ? `${car.mileage.toLocaleString('ro-RO')} km` : null,
                },
                {
                  label: 'Combustibil',
                  value: car.fuel_type ? FUEL_LABELS[car.fuel_type] || car.fuel_type : null,
                },
                {
                  label: 'Transmisie',
                  value: car.transmission
                    ? TRANSMISSION_LABELS[car.transmission] || car.transmission
                    : null,
                },
                { label: 'Putere', value: car.horsepower ? `${car.horsepower} CP` : null },
                { label: 'Caroserie', value: car.body_type },
                {
                  label: 'Tracțiune',
                  value: car.drivetrain
                    ? DRIVETRAIN_LABELS[car.drivetrain] || car.drivetrain
                    : null,
                },
                {
                  label: 'Capacitate',
                  value: car.engine_capacity_cc ? `${car.engine_capacity_cc} cc` : null,
                },
              ]}
            />

            <FieldGrid
              title="Identificare"
              collapsible
              bare
              defaultExpanded
              storageKey={`crm:car_ident:${car.id}`}
              fields={[
                { label: 'VIN', value: car.vin, copyable: true },
                { label: 'Nr. Stoc', value: car.stock_number, copyable: true },
                {
                  label: 'Condiție',
                  value: CONDITION_LABELS[car.vehicle_condition] || car.vehicle_condition,
                },
                { label: 'Nr. Înmat.', value: car.registration_number, copyable: true },
                { label: 'Serie CIV', value: car.civ_series, copyable: true },
                {
                  label: 'Nr. Chei',
                  value: car.num_keys != null ? String(car.num_keys) : null,
                },
              ]}
            />

            <FieldGrid
              title="Aspect & Origine"
              collapsible
              bare
              storageKey={`crm:car_aspect:${car.id}`}
              fields={[
                { label: 'Exterior', value: car.color_exterior },
                { label: 'Interior', value: car.color_interior },
                { label: 'Tip culoare', value: car.color_type },
                { label: 'Țara', value: car.country_of_origin },
                { label: 'Furnizor', value: car.supplier },
                { label: 'Locație', value: car.location_spot },
              ]}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
