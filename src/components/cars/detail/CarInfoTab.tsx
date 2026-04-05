import { useQuery } from '@tanstack/react-query';
import { differenceInDays } from 'date-fns';
import { ChevronDown, DollarSign, Info, Shield, StickyNote, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import carImagePlaceholder from '@/assets/placeholders/car-image-placeholder.svg';
import { FieldGrid } from '@/components/customers/FieldGrid';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import type { Car } from '@/hooks/useCars';
import { supabase } from '@/integrations/supabase/client';
import { cn, safeFormatDate } from '@/lib/utils';
import { CarStatusBadge } from '../CarStatusBadge';
import { ItpRcaAlerts } from '../ItpRcaBadge';

// ── Types ──────────────────────────────────────────────────────────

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

// ── Helpers ────────────────────────────────────────────────────────

const FUEL_LABELS: Record<string, string> = {
  gasoline: 'Benzină',
  diesel: 'Diesel',
  electric: 'Electric',
  hybrid: 'Hibrid',
  hybrid_gasoline: 'Hibrid Benzină',
  hybrid_diesel: 'Hibrid Diesel',
  lpg: 'GPL',
  cng: 'GNC',
};

const TRANSMISSION_LABELS: Record<string, string> = {
  manual: 'Manuală',
  automatic: 'Automată',
  semi_automatic: 'Semi-automată',
};

const DRIVETRAIN_LABELS: Record<string, string> = {
  fwd: 'Tracțiune față',
  rwd: 'Tracțiune spate',
  awd: 'Tracțiune integrală',
  '4wd': '4x4',
};

const CONDITION_LABELS: Record<string, string> = {
  new: 'Nou',
  used: 'Second-hand',
  demo: 'Demo',
};

function getDaysInStock(createdAt: string | null): number | null {
  if (!createdAt) return null;
  return differenceInDays(new Date(), new Date(createdAt));
}

function getDaysInStockColor(days: number): string {
  if (days <= 30) return 'text-green-600 dark:text-green-400';
  if (days <= 60) return 'text-yellow-600 dark:text-yellow-400';
  if (days <= 90) return 'text-orange-600 dark:text-orange-400';
  return 'text-red-600 dark:text-red-400';
}

// ── Component ──────────────────────────────────────────────────────

export function CarInfoTab({ car, carSale, activePipelineDeals }: CarInfoTabProps) {
  const fmt = useCurrencyFormat();
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // Collapsible state for Vehicle Details card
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

  // Fetch car images
  const { data: carImages } = useQuery({
    queryKey: ['car-images', car.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('car_images')
        .select('*')
        .eq('car_id', car.id)
        .order('is_primary', { ascending: false })
        .order('display_order', { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!car.id,
  });

  const images = carImages || [];
  const heroImage = images[0]?.image_url || car.primary_image_url;
  const thumbnailImages = images.slice(0, 5);
  const overflowCount = images.length > 5 ? images.length - 5 : 0;

  const daysInStock = getDaysInStock(car.invoice_date);
  const hasNotes = !!(car.notes || car.inspection_notes);

  // Price calculations
  const listPrice = car.list_price;
  const totalCost = car.total_cost;
  const margin = listPrice != null && totalCost != null ? listPrice - totalCost : null;
  const marginPct =
    margin != null && totalCost && totalCost > 0 ? (margin / totalCost) * 100 : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
      {/* ── LEFT COLUMN ─────────────────────────────────────────── */}
      <div className="space-y-5">
        {/* Card: Cover Photo */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          {heroImage ? (
            <>
              {/* biome-ignore lint/a11y/useKeyWithClickEvents: image click */}
              <img
                src={heroImage}
                alt={`${car.make} ${car.model}`}
                className="w-full max-w-[280px] aspect-square object-cover rounded-lg cursor-pointer hover:opacity-90 transition-opacity"
                onClick={() => setLightboxImage(heroImage)}
              />
              {images.length > 1 && (
                <div className="flex items-center gap-2 mt-3">
                  {thumbnailImages.map((img) => (
                    // biome-ignore lint/a11y/useKeyWithClickEvents: thumbnail click
                    <img
                      key={img.id}
                      src={img.image_url}
                      alt=""
                      className="h-16 w-16 rounded-md object-cover border border-border cursor-pointer hover:opacity-80 transition-opacity"
                      onClick={() => setLightboxImage(img.image_url)}
                    />
                  ))}
                  {overflowCount > 0 && (
                    <div className="h-16 w-16 rounded-md border border-border bg-muted flex items-center justify-center">
                      <span className="text-sm font-medium text-muted-foreground">
                        +{overflowCount}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="w-full max-w-[280px] rounded-lg border border-border/60 bg-slate-50 overflow-hidden">
              <img
                src={carImagePlaceholder}
                alt="Placeholder imagine mașină"
                className="block w-full aspect-square object-cover"
              />
            </div>
          )}
        </div>

        {/* Card: Vehicle Details (collapsible) */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <div className="flex items-center justify-between mb-4">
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
              <div className="bg-background rounded-md border border-border/60 p-3.5 divide-y divide-border">
                {/* Specificații */}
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
                      value:
                        car.mileage != null ? `${car.mileage.toLocaleString('ro-RO')} km` : null,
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

                {/* Identificare */}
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

                {/* Aspect & Origine */}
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
      </div>

      {/* ── RIGHT SIDEBAR ───────────────────────────────────────── */}
      <div className="space-y-5">
        {/* Card: Status & Alerte */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Status & Alerte
          </h3>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Status</span>
              <CarStatusBadge status={car.status} className="text-sm" />
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Condiție</span>
              <span className="text-sm font-medium">
                {CONDITION_LABELS[car.vehicle_condition] || car.vehicle_condition}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Zile în Stoc</span>
              {daysInStock != null ? (
                <span className={cn('text-sm font-medium', getDaysInStockColor(daysInStock))}>
                  {daysInStock} zile
                </span>
              ) : (
                <span className="text-xs text-amber-600 dark:text-amber-400">
                  Setează data facturii
                </span>
              )}
            </div>

            {/* ITP / RCA alerts */}
            {(car.itp_expiry_date || car.rca_expiry_date) && (
              <>
                <div className="border-t border-border/30 my-1.5" />
                <div className="py-1.5">
                  <ItpRcaAlerts
                    itpExpiryDate={car.itp_expiry_date}
                    rcaExpiryDate={car.rca_expiry_date}
                    compact
                  />
                </div>
              </>
            )}

            {/* Active sale link */}
            {carSale && (
              <>
                <div className="border-t border-border/30 my-1.5" />
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-muted-foreground">Vânzare activă</span>
                  <Link
                    to={`/vanzari/${carSale.id}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    {carSale.customer
                      ? carSale.customer.customer_type === 'business'
                        ? carSale.customer.company_name || 'Firmă'
                        : `${carSale.customer.first_name || ''} ${carSale.customer.last_name || ''}`.trim() ||
                          'Client'
                      : 'Deschide'}
                  </Link>
                </div>
              </>
            )}

            {/* Pipeline deals */}
            {activePipelineDeals && activePipelineDeals.length > 0 && (
              <>
                <div className="border-t border-border/30 my-1.5" />
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-muted-foreground">Pipeline</span>
                  <Badge variant="secondary" className="rounded-md text-sm px-1.5 py-0">
                    {activePipelineDeals.length}{' '}
                    {activePipelineDeals.length === 1 ? 'deal' : 'deals'}
                  </Badge>
                </div>
              </>
            )}

            <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/30">
              <span className="text-sm text-muted-foreground/60">Adăugat</span>
              <span className="text-sm text-muted-foreground">
                {safeFormatDate(car.created_at, 'dd MMM yyyy')}
              </span>
            </div>
          </div>
        </div>

        {/* Card: Prețuri & Negociere */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-primary" />
            Prețuri & Negociere
          </h3>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Preț Listat</span>
              <span className="text-sm font-bold">{listPrice != null ? fmt(listPrice) : '—'}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Cost Total</span>
              <span className="text-sm font-medium">
                {totalCost != null ? fmt(totalCost) : '—'}
              </span>
            </div>

            {margin != null && (
              <>
                <div className="border-t border-border/30 my-1.5" />
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-muted-foreground">Marjă Potențială</span>
                  <span
                    className={cn(
                      'text-sm font-medium',
                      margin >= 0
                        ? 'text-green-600 dark:text-green-400'
                        : 'text-red-600 dark:text-red-400'
                    )}
                  >
                    {fmt(margin)}
                    {marginPct != null && (
                      <span className="text-xs ml-1">({marginPct.toFixed(1)}%)</span>
                    )}
                  </span>
                </div>
              </>
            )}

            {car.msrp != null && (
              <div className="flex items-center justify-between py-1.5">
                <span className="text-sm text-muted-foreground">MSRP</span>
                <span className="text-sm font-medium">{fmt(car.msrp)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Card: Note */}
        {hasNotes && (
          <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <StickyNote className="h-4 w-4 text-primary" />
              Note
            </h3>
            <div className="space-y-3">
              {car.notes && (
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{car.notes}</p>
              )}
              {car.inspection_notes && (
                <div>
                  {car.notes && <div className="border-t border-border/30 mb-3" />}
                  <span className="text-xs font-medium text-muted-foreground/60 uppercase tracking-wide">
                    Notă Inspecție
                  </span>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">
                    {car.inspection_notes}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Lightbox */}
      <Dialog open={!!lightboxImage} onOpenChange={() => setLightboxImage(null)}>
        <DialogContent className="max-w-3xl p-0 bg-transparent border-none shadow-none [&>button]:text-white [&>button]:bg-black/50 [&>button]:rounded-full [&>button]:h-8 [&>button]:w-8">
          {lightboxImage && (
            <img
              src={lightboxImage}
              alt={`${car.make} ${car.model}`}
              className="w-full rounded-lg"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
