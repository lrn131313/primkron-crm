import {
  Car as CarIcon,
  Check,
  Copy,
  Fuel,
  Gauge,
  Key,
  MapPin,
  Palette,
  Settings,
  Truck,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type { Car } from '@/hooks/useCars';
import { safeFormatDate } from '@/lib/utils';
import { DetailRow } from './DetailRow';

function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('ro-RO').format(value);
}

interface CarSpecsTabProps {
  car: Car;
}

export function CarSpecsTab({ car }: CarSpecsTabProps) {
  const [vinCopied, setVinCopied] = useState(false);
  const vinTimeoutRef = useRef<ReturnType<typeof setTimeout>>();

  const handleCopyVIN = async () => {
    if (car.vin) {
      try {
        await navigator.clipboard.writeText(car.vin);
        setVinCopied(true);
        toast.success('VIN copiat', { description: car.vin });
        if (vinTimeoutRef.current) clearTimeout(vinTimeoutRef.current);
        vinTimeoutRef.current = setTimeout(() => setVinCopied(false), 2000);
      } catch {
        toast.error('Nu s-a putut copia');
      }
    }
  };

  const conditionLabel =
    car.vehicle_condition === 'new'
      ? 'Nou'
      : car.vehicle_condition === 'used'
        ? 'Second-hand'
        : car.vehicle_condition;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Technical Specs */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Settings className="h-4 w-4" />
            Specificatii Tehnice
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-0">
          <DetailRow icon={CarIcon} label="Caroserie" value={car.body_type} />
          <DetailRow icon={Settings} label="Motor" value={car.engine} />
          <DetailRow
            icon={Gauge}
            label="Putere"
            value={car.horsepower ? `${car.horsepower} CP` : null}
          />
          <DetailRow
            label="Transmisie"
            value={
              car.transmission === 'automatic'
                ? 'Automata'
                : car.transmission === 'manual'
                  ? 'Manuala'
                  : car.transmission
            }
          />
          <DetailRow icon={Truck} label="Tractiune" value={car.drivetrain} />
          <DetailRow icon={Fuel} label="Combustibil" value={car.fuel_type} />
          <DetailRow label="Consum" value={car.fuel_economy} />
          <DetailRow
            label="Kilometraj"
            value={car.mileage != null ? `${formatNumber(car.mileage)} km` : null}
          />
          <DetailRow
            label="Capacitate"
            value={
              car.engine_capacity_cc != null ? `${formatNumber(car.engine_capacity_cc)} cmc` : null
            }
          />
          <DetailRow label="Serie Motor" value={car.engine_serial} />
          <DetailRow label="Norma Poluare" value={car.emission_standard} />
          <DetailRow
            label="Emisii CO2"
            value={car.co2_emissions != null ? `${car.co2_emissions} g/km` : null}
          />
          <DetailRow label="Portiere" value={car.doors} />
          <DetailRow label="Nr. Locuri" value={car.seats} />
          <DetailRow label="Generatie" value={car.generation} />
          <DetailRow
            label="Prima Inmatriculare"
            value={
              car.first_registration_date
                ? safeFormatDate(car.first_registration_date, 'dd MMM yyyy')
                : null
            }
          />
          <DetailRow
            label="Data Fabricatiei"
            value={
              car.fabrication_date ? safeFormatDate(car.fabrication_date, 'dd MMM yyyy') : null
            }
          />
        </CardContent>
      </Card>

      {/* Identification & Documents */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <CarIcon className="h-4 w-4" />
            Identificare & Documente
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-0">
          {car.vin && (
            <div className="flex items-start justify-between py-1.5">
              <span className="text-sm text-muted-foreground">VIN</span>
              <button
                onClick={handleCopyVIN}
                className={`text-sm font-mono font-medium transition-colors cursor-pointer tracking-wide ${vinCopied ? 'text-green-600' : 'text-primary/80 hover:text-primary'}`}
                title="Click pentru copiere"
              >
                {car.vin}
                {vinCopied ? (
                  <Check className="h-3 w-3 inline ml-1" />
                ) : (
                  <Copy className="h-3 w-3 inline ml-1 opacity-50" />
                )}
              </button>
            </div>
          )}
          <DetailRow label="Nr. Stoc" value={car.stock_number} />
          <DetailRow label="Conditie" value={conditionLabel} />
          <DetailRow label="Nr. Inmatriculare" value={car.registration_number} />
          <DetailRow label="Seria CIV" value={car.civ_series} />
          <DetailRow
            label="Inmatriculat RO"
            value={
              car.registered_in_romania != null ? (car.registered_in_romania ? 'Da' : 'Nu') : null
            }
          />
          <Separator className="my-2" />
          <DetailRow
            label="ITP expira"
            value={safeFormatDate(car.itp_expiry_date, 'dd MMM yyyy')}
          />
          <DetailRow label="Nr. Certificat ITP" value={car.itp_certificate_number} />
          <DetailRow
            label="RCA expira"
            value={safeFormatDate(car.rca_expiry_date, 'dd MMM yyyy')}
          />
          <DetailRow label="Asigurator RCA" value={car.rca_insurer} />
          <DetailRow label="Nr. Polita RCA" value={car.rca_policy_number} />
          <DetailRow icon={Key} label="Nr. Chei" value={car.num_keys} />
          <DetailRow
            label="Carte service"
            value={car.service_book != null ? (car.service_book ? 'Da' : 'Nu') : null}
          />
        </CardContent>
      </Card>

      {/* Appearance & Origin */}
      <Card className="md:col-span-2">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Palette className="h-4 w-4" />
            Aspect & Origine
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 gap-x-8">
            <DetailRow icon={Palette} label="Exterior" value={car.color_exterior} />
            <DetailRow icon={Palette} label="Interior" value={car.color_interior} />
            <DetailRow
              label="Tip culoare"
              value={
                car.color_type
                  ? car.color_type.charAt(0).toUpperCase() + car.color_type.slice(1)
                  : null
              }
            />
            <DetailRow label="Tara origine" value={car.country_of_origin} />
            <DetailRow label="Furnizor" value={car.supplier} />
            <DetailRow icon={MapPin} label="Locatie" value={car.location_spot} />
          </div>
          {(car.first_owner ||
            car.no_accident ||
            car.vintage_car ||
            car.tuning ||
            car.right_hand_drive ||
            car.negotiable ||
            car.leasing_takeover ||
            car.vat_deductible) && (
            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t">
              {car.first_owner && <Badge variant="outline">Primul proprietar</Badge>}
              {car.no_accident && <Badge variant="outline">Fara accident</Badge>}
              {car.right_hand_drive && <Badge variant="outline">Volan dreapta</Badge>}
              {car.vintage_car && <Badge variant="outline">De epoca</Badge>}
              {car.tuning && <Badge variant="outline">Tuning</Badge>}
              {car.negotiable && <Badge variant="outline">Negociabil</Badge>}
              {car.leasing_takeover && <Badge variant="outline">Predare leasing</Badge>}
              {car.vat_deductible && <Badge variant="outline">TVA deductibil</Badge>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
