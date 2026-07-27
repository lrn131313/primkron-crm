import {
  Calendar,
  Car as CarIcon,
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
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import { supabase } from '@/integrations/supabase/client';
import { arePretDeVanzare } from '@/lib/cars/pretVanzare';

interface SharedCarData {
  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    trim: string | null;
    list_price: number | null;
    // `price_ron` NU se declară aici intenționat: e prețul de achiziție și a
    // fost scos din `get_shared_car`. Tipul e contractul cu payload-ul public —
    // dacă nu poate fi cerut, nu poate fi afișat din greșeală.
    mileage: number | null;
    fuel_type: string | null;
    fuel_economy: string | null;
    transmission: string | null;
    engine_capacity_cc: number | null;
    horsepower: number | null;
    engine: string | null;
    color_exterior: string | null;
    color_interior: string | null;
    body_type: string | null;
    doors: number | null;
    seats: number | null;
    drivetrain: string | null;
    co2_emissions: number | null;
    emission_standard: string | null;
    vehicle_condition: string | null;
    first_registration_date: string | null;
    first_owner: boolean | null;
    no_accident: boolean | null;
    service_book: boolean | null;
    right_hand_drive: boolean | null;
    warranty_date: string | null;
    warranty_km: number | null;
    itp_expiry_date: string | null;
    rca_expiry_date: string | null;
    registered_in_romania: boolean | null;
    country_of_origin: string | null;
    generation: string | null;
    primary_image_url: string | null;
    features: string[] | null;
    images: string[] | null;
  };
  dealership: {
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    county: string | null;
  };
  agent: { full_name: string } | null;
  expires_at: string | null;
}

const FUEL_LABELS: Record<string, string> = {
  gasoline: 'Benzină',
  petrol: 'Benzină',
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
  automatic: 'Automată',
  manual: 'Manuală',
  cvt: 'CVT',
};

const DRIVE_LABELS: Record<string, string> = {
  fwd: 'Față (FWD)',
  rwd: 'Spate (RWD)',
  awd: 'Integrală (AWD)',
  '4wd': '4x4 (4WD)',
};

const BODY_LABELS: Record<string, string> = {
  sedan: 'Sedan',
  suv: 'SUV',
  hatchback: 'Hatchback',
  wagon: 'Break',
  coupe: 'Coupe',
  convertible: 'Cabrio',
  van: 'Van',
  pickup: 'Pickup',
};

const CONDITION_LABELS: Record<string, string> = {
  new: 'Nouă',
  used: 'Second-hand',
  certified: 'Certificată',
};

function formatNumber(n: number | null | undefined): string {
  if (n == null) return '—';
  return new Intl.NumberFormat('ro-RO').format(n);
}

function formatPrice(n: number | null | undefined): string {
  if (n == null) return '—';
  return new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 }).format(n);
}

function formatDate(s: string | null | undefined): string {
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('ro-RO', { day: '2-digit', month: 'short', year: 'numeric' });
}

function translate(map: Record<string, string>, value: string | null | undefined): string | null {
  if (!value) return null;
  return map[value.toLowerCase()] || value;
}

function SpecRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string | null | undefined;
}) {
  if (!value || value === '—') return null;
  return (
    <div className="flex items-center gap-3 rounded-lg bg-white px-4 py-3 shadow-sm ring-1 ring-gray-200">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-orange-50">
        <Icon className="h-4 w-4 text-[#FF4500]" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-gray-500">{label}</p>
        <p className="truncate text-sm font-semibold text-gray-900">{value}</p>
      </div>
    </div>
  );
}

function CheckRow({ label, value }: { label: string; value: boolean | null }) {
  if (value === null) return null;
  return (
    <div className="flex items-center justify-between border-b border-gray-100 py-2 text-sm last:border-0">
      <span className="text-gray-600">{label}</span>
      <span className={value ? 'font-medium text-green-700' : 'text-gray-400'}>
        {value ? 'Da' : 'Nu'}
      </span>
    </div>
  );
}

export default function SharedCarPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<SharedCarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Public share has no app shell — unlock the global scroll lock from index.css.
  // html scrolls; body + #root must stay overflow:visible so wheel events chain
  // through to html. With overflow:auto on body + overscroll-behavior:none from
  // index.css, body becomes a "non-scrolling scroll container" and swallows wheel.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');
    const prev = {
      html: { overflow: html.style.overflow, height: html.style.height },
      body: {
        overflow: body.style.overflow,
        height: body.style.height,
        overscrollBehavior: body.style.overscrollBehavior,
      },
      root: { overflow: root?.style.overflow ?? '', height: root?.style.height ?? '' },
    };
    html.style.overflow = 'auto';
    html.style.height = 'auto';
    body.style.overflow = 'visible';
    body.style.height = 'auto';
    body.style.overscrollBehavior = 'auto';
    if (root) {
      root.style.overflow = 'visible';
      root.style.height = 'auto';
    }
    return () => {
      html.style.overflow = prev.html.overflow;
      html.style.height = prev.html.height;
      body.style.overflow = prev.body.overflow;
      body.style.height = prev.body.height;
      body.style.overscrollBehavior = prev.body.overscrollBehavior;
      if (root) {
        root.style.overflow = prev.root.overflow;
        root.style.height = prev.root.height;
      }
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    supabase.rpc('get_shared_car', { p_token: token }).then(({ data: result, error }) => {
      if (error || !result) {
        setNotFound(true);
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
          <p className="mt-3 text-sm text-gray-500">Se încarcă...</p>
        </div>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="mx-4 max-w-md rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm">
          <CarIcon className="mx-auto h-12 w-12 text-gray-300" />
          <h1 className="mt-4 text-xl font-bold text-gray-900">Link invalid sau expirat</h1>
          <p className="mt-2 text-sm text-gray-500">
            Acest anunț nu mai este disponibil. Contactează dealerul pentru un link actualizat.
          </p>
        </div>
      </div>
    );
  }

  const { car, dealership, agent } = data;
  const fuelLabel = translate(FUEL_LABELS, car.fuel_type);
  const transLabel = translate(TRANSMISSION_LABELS, car.transmission);
  const driveLabel = translate(DRIVE_LABELS, car.drivetrain);
  const bodyLabel = translate(BODY_LABELS, car.body_type);
  const conditionLabel = translate(CONDITION_LABELS, car.vehicle_condition);

  const images =
    car.images && car.images.length > 0
      ? car.images
      : car.primary_image_url
        ? [car.primary_image_url]
        : [];

  const dealershipAddress = [dealership.address, dealership.city, dealership.county]
    .filter(Boolean)
    .join(', ');

  const titleSubject = encodeURIComponent(`Interesat de ${car.make} ${car.model} ${car.year}`);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
        {/* Hero gallery */}
        {images.length === 0 ? (
          <div className="flex h-72 w-full items-center justify-center rounded-lg border border-gray-200 bg-white">
            <CarIcon className="h-16 w-16 text-gray-300" />
          </div>
        ) : images.length === 1 ? (
          <div className="overflow-hidden rounded-lg bg-gray-900">
            <img
              src={images[0]}
              alt={`${car.make} ${car.model}`}
              className="mx-auto max-h-[480px] w-full object-contain"
            />
          </div>
        ) : (
          <Carousel opts={{ loop: true }} className="w-full">
            <CarouselContent>
              {images.map((url, idx) => (
                <CarouselItem key={url}>
                  <div className="overflow-hidden rounded-lg bg-gray-900">
                    <img
                      src={url}
                      alt={`${car.make} ${car.model} — ${idx + 1}`}
                      className="mx-auto max-h-[480px] w-full object-contain"
                    />
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            <CarouselPrevious className="left-3" />
            <CarouselNext className="right-3" />
          </Carousel>
        )}

        {/* Title + price */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
              {car.make} {car.model} <span className="font-normal text-gray-500">({car.year})</span>
            </h1>
            {car.trim && <p className="mt-1 text-sm text-gray-500">{car.trim}</p>}
          </div>
          <div className="flex flex-col items-start gap-1 sm:items-end">
            {/* Doar prețul de vânzare. Sub el se afișa `price_ron`, ca și cum ar
                fi fost echivalentul în lei — dar `price_ron` e „Preț Achiziție
                (RON)", cât a plătit dealerul pe mașină. Linkul ăsta ajunge la
                cumpărător, care vedea astfel marja înainte să negocieze.
                Scos și din RPC-ul `get_shared_car`, nu doar de aici: altfel
                rămânea în răspunsul de rețea. */}
            {arePretDeVanzare(car.list_price) && (
              <span className="rounded-md bg-[#FF4500] px-4 py-2 text-xl font-bold text-white shadow-sm">
                {formatPrice(car.list_price)} EUR
              </span>
            )}
          </div>
        </div>

        {/* Quick stats strip */}
        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {car.mileage != null && (
            <SpecRow icon={Gauge} label="Rulaj" value={`${formatNumber(car.mileage)} km`} />
          )}
          <SpecRow icon={Fuel} label="Combustibil" value={fuelLabel} />
          <SpecRow icon={Settings2} label="Transmisie" value={transLabel} />
          <SpecRow icon={Calendar} label="An" value={String(car.year)} />
        </div>

        {/* Detailed specs grid */}
        <div className="mt-8">
          <h2 className="mb-3 text-lg font-semibold text-gray-900">Specificații</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <SpecRow
              icon={Cog}
              label="Cilindree"
              value={car.engine_capacity_cc ? `${formatNumber(car.engine_capacity_cc)} cm³` : null}
            />
            <SpecRow
              icon={Gauge}
              label="Putere"
              value={car.horsepower != null ? `${car.horsepower} CP` : null}
            />
            <SpecRow icon={Cog} label="Motor" value={car.engine} />
            <SpecRow icon={Calendar} label="Tracțiune" value={driveLabel} />
            <SpecRow icon={CarIcon} label="Caroserie" value={bodyLabel} />
            <SpecRow icon={Palette} label="Culoare exterior" value={car.color_exterior} />
            <SpecRow icon={Palette} label="Culoare interior" value={car.color_interior} />
            <SpecRow
              icon={DoorOpen}
              label="Uși"
              value={car.doors != null ? String(car.doors) : null}
            />
            <SpecRow
              icon={Users}
              label="Locuri"
              value={car.seats != null ? String(car.seats) : null}
            />
            <SpecRow icon={Cog} label="Stare" value={conditionLabel} />
            <SpecRow icon={Fuel} label="Consum" value={car.fuel_economy} />
            <SpecRow
              icon={Cog}
              label="Emisii CO₂"
              value={car.co2_emissions != null ? `${car.co2_emissions} g/km` : null}
            />
            <SpecRow icon={Cog} label="Normă poluare" value={car.emission_standard} />
            <SpecRow
              icon={Calendar}
              label="Prima înmatriculare"
              value={car.first_registration_date ? formatDate(car.first_registration_date) : null}
            />
            <SpecRow icon={MapPin} label="Țară origine" value={car.country_of_origin} />
            <SpecRow icon={CarIcon} label="Generație" value={car.generation} />
          </div>
        </div>

        {/* Status checklist */}
        {(car.first_owner !== null ||
          car.no_accident !== null ||
          car.service_book !== null ||
          car.right_hand_drive !== null ||
          car.registered_in_romania !== null) && (
          <div className="mt-8">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Stare vehicul</h2>
            <div className="rounded-lg bg-white px-4 shadow-sm ring-1 ring-gray-200">
              <CheckRow label="Primul proprietar" value={car.first_owner} />
              <CheckRow label="Fără accidente" value={car.no_accident} />
              <CheckRow label="Carte service" value={car.service_book} />
              <CheckRow label="Înmatriculat în România" value={car.registered_in_romania} />
              <CheckRow label="Volan dreapta" value={car.right_hand_drive} />
            </div>
          </div>
        )}

        {/* Warranty / docs */}
        {(car.warranty_date || car.warranty_km || car.itp_expiry_date || car.rca_expiry_date) && (
          <div className="mt-8">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Garanție & Documente</h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <SpecRow
                icon={Calendar}
                label="Garanție până la"
                value={car.warranty_date ? formatDate(car.warranty_date) : null}
              />
              <SpecRow
                icon={Gauge}
                label="Garanție km"
                value={car.warranty_km != null ? `${formatNumber(car.warranty_km)} km` : null}
              />
              <SpecRow
                icon={Calendar}
                label="ITP expiră"
                value={car.itp_expiry_date ? formatDate(car.itp_expiry_date) : null}
              />
              <SpecRow
                icon={Calendar}
                label="RCA expiră"
                value={car.rca_expiry_date ? formatDate(car.rca_expiry_date) : null}
              />
            </div>
          </div>
        )}

        {/* Features */}
        {car.features && car.features.length > 0 && (
          <div className="mt-8">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Dotări</h2>
            <div className="flex flex-wrap gap-2">
              {car.features.map((f) => (
                <span
                  key={f}
                  className="rounded-full bg-white px-3 py-1.5 text-sm text-gray-700 ring-1 ring-gray-200"
                >
                  {f}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Dealership contact */}
        <div className="mt-10 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">{dealership.name}</h2>
          {agent?.full_name && (
            <p className="mt-1 text-sm text-gray-500">Recomandat de {agent.full_name}</p>
          )}
          <div className="mt-3 space-y-2 text-sm text-gray-600">
            {dealership.phone && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#FF4500]" />
                <a href={`tel:${dealership.phone}`} className="font-medium hover:text-[#FF4500]">
                  {dealership.phone}
                </a>
              </div>
            )}
            {dealership.email && (
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#FF4500]" />
                <a
                  href={`mailto:${dealership.email}?subject=${titleSubject}`}
                  className="hover:text-[#FF4500]"
                >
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
          <div className="mt-5 flex flex-wrap gap-2">
            {dealership.phone && (
              <a
                href={`tel:${dealership.phone}`}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-[#FF4500] px-4 text-sm font-medium text-white transition-colors hover:bg-[#e03e00]"
              >
                <Phone className="h-4 w-4" />
                Sună acum
              </a>
            )}
            {dealership.email && (
              <a
                href={`mailto:${dealership.email}?subject=${titleSubject}`}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-[#FF4500] px-4 text-sm font-medium text-[#FF4500] transition-colors hover:bg-orange-50"
              >
                <Mail className="h-4 w-4" />
                Trimite mesaj
              </a>
            )}
          </div>
        </div>

        <div className="mt-10 border-t border-gray-200 pt-4 text-center text-xs text-gray-400">
          Distribuit prin <span className="font-semibold text-[#FF4500]">PrimKron</span>
        </div>
      </div>
    </div>
  );
}
