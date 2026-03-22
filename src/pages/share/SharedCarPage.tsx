import {
  Calendar,
  Car,
  Cog,
  DoorOpen,
  Fuel,
  Gauge,
  Loader2,
  Mail,
  MapPin,
  Palette,
  Phone,
  Settings2,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

interface SharedCarData {
  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    price_eur: number | null;
    price_ron: number | null;
    mileage: number | null;
    fuel_type: string | null;
    transmission: string | null;
    engine_capacity_cc: number | null;
    horsepower: number | null;
    color: string | null;
    body_type: string | null;
    doors: number | null;
    seats: number | null;
    drivetrain: string | null;
    vin: string | null;
    primary_image_url: string | null;
    features: string[] | null;
    status: string | null;
  };
  dealership: {
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    county: string | null;
  };
}

const FUEL_LABELS: Record<string, string> = {
  gasoline: 'Benzina',
  diesel: 'Diesel',
  electric: 'Electric',
  hybrid: 'Hibrid',
  'plug-in hybrid': 'Hibrid Plug-in',
  phev: 'PHEV',
  lpg: 'GPL',
  cng: 'CNG',
  hydrogen: 'Hidrogen',
};

const TRANSMISSION_LABELS: Record<string, string> = {
  automatic: 'Automata',
  manual: 'Manuala',
  cvt: 'CVT',
};

const DRIVE_LABELS: Record<string, string> = {
  fwd: 'Tractiune fata (FWD)',
  rwd: 'Tractiune spate (RWD)',
  awd: 'Tractiune integrala (AWD)',
  '4wd': '4x4 (4WD)',
};

function formatNumber(n: number | null | undefined): string {
  if (n == null) return '-';
  return new Intl.NumberFormat('ro-RO').format(n);
}

function SpecItem({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string | null | undefined;
}) {
  if (!value || value === '-') return null;
  return (
    <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-orange-50">
        <Icon className="h-5 w-5 text-[#FF4500]" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-gray-500">{label}</p>
        <p className="font-medium text-gray-900 truncate">{value}</p>
      </div>
    </div>
  );
}

export default function SharedCarPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<SharedCarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!token) {
      setError(true);
      setLoading(false);
      return;
    }

    supabase.rpc('get_shared_car', { p_token: token }).then(({ data: result, error: err }) => {
      if (err || !result) {
        setError(true);
      } else {
        setData(result as unknown as SharedCarData);
      }
      setLoading(false);
    });
  }, [token]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-[#FF4500]" />
          <p className="mt-3 text-gray-500">Se incarca...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="mx-4 max-w-md rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm">
          <Car className="mx-auto h-12 w-12 text-gray-300" />
          <h1 className="mt-4 text-xl font-bold text-gray-900">Link invalid sau expirat</h1>
          <p className="mt-2 text-gray-500">
            Acest link de partajare nu mai este disponibil. Contacteaza dealerul pentru un link
            actualizat.
          </p>
        </div>
      </div>
    );
  }

  const { car, dealership } = data;
  const fuelLabel = car.fuel_type
    ? FUEL_LABELS[car.fuel_type.toLowerCase()] || car.fuel_type
    : null;
  const transLabel = car.transmission
    ? TRANSMISSION_LABELS[car.transmission.toLowerCase()] || car.transmission
    : null;
  const driveLabel = car.drivetrain
    ? DRIVE_LABELS[car.drivetrain.toLowerCase()] || car.drivetrain
    : null;

  const dealershipAddress = [dealership.address, dealership.city, dealership.county]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero Image */}
      {car.primary_image_url && (
        <div className="relative w-full bg-gray-900">
          <img
            src={car.primary_image_url}
            alt={`${car.make} ${car.model}`}
            className="mx-auto max-h-[400px] w-full object-contain"
          />
        </div>
      )}

      {/* Content */}
      <div className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        {/* Title & Price */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
            {car.make} {car.model} <span className="font-normal text-gray-500">({car.year})</span>
          </h1>

          <div className="mt-3 flex flex-wrap gap-2">
            {car.price_eur != null && (
              <span className="inline-flex items-center rounded-md bg-[#FF4500] px-3 py-1.5 text-base font-bold text-white">
                {formatNumber(car.price_eur)} EUR
              </span>
            )}
            {car.price_ron != null && (
              <span className="inline-flex items-center rounded-md bg-orange-100 px-3 py-1.5 text-base font-semibold text-[#FF4500]">
                {formatNumber(car.price_ron)} RON
              </span>
            )}
          </div>
        </div>

        {/* Specs Grid */}
        <div className="mb-6">
          <h2 className="mb-3 text-lg font-semibold text-gray-900">Specificatii</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <SpecItem
              icon={Gauge}
              label="Rulaj"
              value={car.mileage != null ? `${formatNumber(car.mileage)} km` : null}
            />
            <SpecItem icon={Fuel} label="Combustibil" value={fuelLabel} />
            <SpecItem icon={Settings2} label="Transmisie" value={transLabel} />
            <SpecItem
              icon={Cog}
              label="Motor"
              value={car.engine_capacity_cc ? `${car.engine_capacity_cc} cc` : null || null}
            />
            <SpecItem
              icon={Gauge}
              label="Putere"
              value={car.horsepower != null ? `${car.horsepower} CP` : null}
            />
            <SpecItem icon={Palette} label="Culoare" value={car.color} />
            <SpecItem icon={Car} label="Caroserie" value={car.body_type} />
            <SpecItem
              icon={DoorOpen}
              label="Usi"
              value={car.doors != null ? `${car.doors}` : null}
            />
            <SpecItem
              icon={Users}
              label="Locuri"
              value={car.seats != null ? `${car.seats}` : null}
            />
            <SpecItem icon={Calendar} label="Tractiune" value={driveLabel} />
          </div>
        </div>

        {/* Features */}
        {car.features && car.features.length > 0 && (
          <div className="mb-6">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Dotari</h2>
            <div className="flex flex-wrap gap-2">
              {car.features.map((f) => (
                <span key={f} className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
                  {f}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Dealership Contact */}
        <div className="mb-8 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold text-gray-900">{dealership.name}</h2>
          <div className="space-y-2 text-sm text-gray-600">
            {dealership.phone && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#FF4500]" />
                <a href={`tel:${dealership.phone}`} className="hover:text-[#FF4500]">
                  {dealership.phone}
                </a>
              </div>
            )}
            {dealership.email && (
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#FF4500]" />
                <a href={`mailto:${dealership.email}`} className="hover:text-[#FF4500]">
                  {dealership.email}
                </a>
              </div>
            )}
            {dealershipAddress && (
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#FF4500]" />
                <span>{dealershipAddress}</span>
              </div>
            )}
          </div>

          {/* CTA */}
          <div className="mt-4 flex flex-wrap gap-2">
            {dealership.phone && (
              <a
                href={`tel:${dealership.phone}`}
                className="inline-flex items-center gap-2 rounded-md bg-[#FF4500] px-4 py-2 text-sm font-medium text-white hover:bg-[#e03e00] transition-colors"
              >
                <Phone className="h-4 w-4" />
                Suna acum
              </a>
            )}
            {dealership.email && (
              <a
                href={`mailto:${dealership.email}?subject=${encodeURIComponent(`Interesat de ${car.make} ${car.model} (${car.year})`)}`}
                className="inline-flex items-center gap-2 rounded-md border border-[#FF4500] px-4 py-2 text-sm font-medium text-[#FF4500] hover:bg-orange-50 transition-colors"
              >
                <Mail className="h-4 w-4" />
                Trimite email
              </a>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-gray-200 pt-4 text-center text-xs text-gray-400">
          Distribuit prin <span className="font-semibold text-[#FF4500]">PrimKron</span>
        </div>
      </div>
    </div>
  );
}
