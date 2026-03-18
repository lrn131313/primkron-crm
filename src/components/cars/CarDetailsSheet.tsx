import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Calendar,
  Car as CarIcon,
  ChevronLeft,
  ChevronRight,
  Edit,
  Fuel,
  Gauge,
  ImageIcon,
  MapPin,
  Palette,
  Settings,
  Trash2,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
} from '@/components/ui/carousel';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { EQUIPMENT_CATEGORIES } from '@/constants/carEquipment';
import type { Car } from '@/hooks/useCars';
import { supabase } from '@/integrations/supabase/client';
import { CarStatusBadge } from './CarStatusBadge';
import { ItpRcaAlerts } from './ItpRcaBadge';

interface CarDetailsSheetProps {
  car: Car | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (car: Car) => void;
  onDelete: (car: Car) => void;
  onStatusChange: (carId: string, status: string) => void;
  isUpdating?: boolean;
}

const STATUSES = [
  { value: 'available', label: 'Disponibil', color: 'bg-green-500' },
  { value: 'reserved', label: 'Rezervat', color: 'bg-yellow-500' },
  { value: 'in_compliance', label: 'Conformizare', color: 'bg-sky-500' },
  { value: 'in_transit', label: 'Pe drum', color: 'bg-purple-500' },
  { value: 'sold', label: 'Vândut', color: 'bg-red-500' },
];

function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('ro-RO').format(value);
}

function calculateDaysInInventory(createdAt: string | null): number {
  if (!createdAt) return 0;
  const created = new Date(createdAt);
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - created.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

const DetailRow = ({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}) => (
  <div className="flex items-start justify-between py-2">
    <div className="flex items-center gap-2 text-muted-foreground">
      {Icon && <Icon className="h-4 w-4" />}
      <span className="text-sm">{label}</span>
    </div>
    <span className="text-sm font-medium text-right max-w-[60%]">{value || '—'}</span>
  </div>
);

export function CarDetailsSheet({
  car,
  open,
  onOpenChange,
  onEdit,
  onDelete,
  onStatusChange,
  isUpdating,
}: CarDetailsSheetProps) {
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [slideCount, setSlideCount] = useState(0);

  // Fetch all images for this car
  const { data: carImages } = useQuery({
    queryKey: ['car-images', car?.id],
    queryFn: async () => {
      if (!car?.id) return [];
      const { data, error } = await supabase
        .from('car_images')
        .select('*')
        .eq('car_id', car.id)
        .order('is_primary', { ascending: false })
        .order('display_order', { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!car?.id && open,
  });

  // Track carousel slide changes
  const onSelect = useCallback(() => {
    if (!carouselApi) return;
    setCurrentSlide(carouselApi.selectedScrollSnap());
    setSlideCount(carouselApi.scrollSnapList().length);
  }, [carouselApi]);

  useEffect(() => {
    if (!carouselApi) return;
    onSelect();
    carouselApi.on('select', onSelect);
    carouselApi.on('reInit', onSelect);
    return () => {
      carouselApi.off('select', onSelect);
      carouselApi.off('reInit', onSelect);
    };
  }, [carouselApi, onSelect]);

  // Reset carousel to first slide when car changes
  useEffect(() => {
    if (carouselApi && car?.id) {
      carouselApi.scrollTo(0, true);
    }
  }, [car?.id, carouselApi]);

  if (!car) return null;

  const potentialProfit = car.list_price - (car.total_cost || 0);
  const profitMargin = car.total_cost
    ? ((potentialProfit / car.total_cost) * 100).toFixed(1)
    : null;
  const daysInInventory = calculateDaysInInventory(car.invoice_date || car.created_at);

  const images = carImages || [];
  const hasMultipleImages = images.length > 1;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg p-0">
        <ScrollArea className="h-full">
          <div className="px-6 pb-6 pt-14">
            {/* Car Image Gallery */}
            {images.length > 0 ? (
              <div className="mb-4">
                <Carousel
                  setApi={setCarouselApi}
                  opts={{ loop: true }}
                  className="rounded-lg overflow-hidden"
                >
                  <CarouselContent className="ml-0">
                    {images.map((img, idx) => (
                      <CarouselItem key={img.id} className="pl-0">
                        <div className="aspect-[4/3] relative">
                          <img
                            src={img.image_url}
                            alt={`${car.make} ${car.model} - ${idx + 1}`}
                            className="w-full h-full object-cover object-center"
                          />
                        </div>
                      </CarouselItem>
                    ))}
                  </CarouselContent>
                  {hasMultipleImages && (
                    <>
                      <Button
                        variant="secondary"
                        size="icon"
                        className="absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/50 hover:bg-black/70 text-white border-0"
                        onClick={() => carouselApi?.scrollPrev()}
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/50 hover:bg-black/70 text-white border-0"
                        onClick={() => carouselApi?.scrollNext()}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                      {/* Dots indicator */}
                      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
                        {Array.from({ length: slideCount }).map((_, idx) => (
                          <button
                            key={idx}
                            className={`h-2 rounded-full transition-all ${
                              idx === currentSlide ? 'w-4 bg-white' : 'w-2 bg-white/50'
                            }`}
                            onClick={() => carouselApi?.scrollTo(idx)}
                          />
                        ))}
                      </div>
                      {/* Counter badge */}
                      <div className="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded-md">
                        {currentSlide + 1} / {slideCount}
                      </div>
                    </>
                  )}
                </Carousel>
              </div>
            ) : car.primary_image_url ? (
              <div className="rounded-lg overflow-hidden mb-4 aspect-[4/3]">
                <img
                  src={car.primary_image_url}
                  alt={`${car.make} ${car.model}`}
                  className="w-full h-full object-cover object-center"
                />
              </div>
            ) : (
              <div className="aspect-[4/3] rounded-lg bg-muted flex items-center justify-center mb-4">
                <ImageIcon className="h-12 w-12 text-muted-foreground" />
              </div>
            )}

            <SheetHeader className="text-left">
              <div className="flex items-start justify-between">
                <div>
                  <SheetTitle className="text-xl">
                    {car.make} {car.model}
                  </SheetTitle>
                  <SheetDescription className="mt-1">
                    {car.year} • {car.trim || 'Standard'}
                  </SheetDescription>
                </div>
                <CarStatusBadge status={car.status || 'available'} />
              </div>
            </SheetHeader>

            {/* ITP/RCA Alerts */}
            <ItpRcaAlerts
              itpExpiryDate={car.itp_expiry_date}
              rcaExpiryDate={car.rca_expiry_date}
              className="mt-3"
            />

            {/* Profit Card */}
            <div className="mt-6 rounded-md border bg-card p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
                <TrendingUp className="h-4 w-4" />
                <span>Analiză Profit</span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Cost Total</p>
                  <p className="text-lg font-semibold">{formatCurrency(car.total_cost)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Preț Vânzare</p>
                  <p className="text-lg font-semibold">{formatCurrency(car.list_price)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Profit Potențial</p>
                  <p
                    className={`text-lg font-bold ${
                      potentialProfit >= 0 ? 'text-green-600' : 'text-destructive'
                    }`}
                  >
                    {formatCurrency(potentialProfit)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Marjă</p>
                  <p
                    className={`text-lg font-bold ${
                      potentialProfit >= 0 ? 'text-green-600' : 'text-destructive'
                    }`}
                  >
                    {profitMargin ? `${profitMargin}%` : '—'}
                  </p>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    Zile în inventar
                  </span>
                  <Badge variant={daysInInventory > 60 ? 'destructive' : 'secondary'}>
                    {daysInInventory} zile
                  </Badge>
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="mt-6 space-y-3">
              <p className="text-sm font-medium">Acțiuni Rapide</p>
              <div className="flex items-center gap-2">
                <Select
                  value={car.status || 'available'}
                  onValueChange={(value) => onStatusChange(car.id, value)}
                  disabled={isUpdating}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        <span className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${s.color}`} />
                          {s.label}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="icon" onClick={() => onEdit(car)}>
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="text-destructive hover:text-destructive"
                  onClick={() => onDelete(car)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <Separator className="my-6" />

            {/* Identification */}
            <div className="space-y-1">
              <p className="text-sm font-medium mb-3">Identificare</p>
              <DetailRow label="VIN" value={car.vin} />
              <DetailRow label="Număr Stoc" value={car.stock_number} />
              <DetailRow
                label="Condiție"
                value={car.vehicle_condition === 'new' ? 'Nou' : 'Second-hand'}
              />
            </div>

            <Separator className="my-6" />

            {/* Technical Specs */}
            <div className="space-y-1">
              <p className="text-sm font-medium mb-3">Specificații Tehnice</p>
              <DetailRow icon={CarIcon} label="Caroserie" value={car.body_type} />
              <DetailRow icon={Settings} label="Motor" value={car.engine} />
              <DetailRow
                icon={Gauge}
                label="Putere"
                value={car.horsepower ? `${car.horsepower} CP` : null}
              />
              <DetailRow label="Transmisie" value={car.transmission} />
              <DetailRow icon={Truck} label="Tracțiune" value={car.drivetrain} />
              <DetailRow icon={Fuel} label="Combustibil" value={car.fuel_type} />
              <DetailRow label="Consum" value={car.fuel_economy} />
              <DetailRow
                label="Kilometraj"
                value={car.mileage ? `${formatNumber(car.mileage)} km` : null}
              />
              <DetailRow label="Portiere" value={car.doors} />
              <DetailRow label="Generație" value={car.generation} />
              <DetailRow
                label="Prima Înmatriculare"
                value={
                  car.first_registration_date
                    ? format(new Date(car.first_registration_date), 'dd MMM yyyy', { locale: ro })
                    : null
                }
              />
              <DetailRow label="Volan dreapta" value={car.right_hand_drive ? 'Da' : null} />
              <DetailRow
                label="Tip culoare"
                value={
                  car.color_type
                    ? car.color_type.charAt(0).toUpperCase() + car.color_type.slice(1)
                    : null
                }
              />
            </div>

            <Separator className="my-6" />

            {/* Costs Breakdown */}
            <div className="space-y-1">
              <p className="text-sm font-medium mb-3">Detalii Costuri</p>
              <DetailRow
                label="Preț EUR"
                value={car.price_eur ? `€${formatNumber(car.price_eur)}` : null}
              />
              <DetailRow label="Curs Valutar" value={car.exchange_rate} />
              <DetailRow label="Preț RON" value={formatCurrency(car.price_ron)} />
              <DetailRow label="Transport" value={formatCurrency(car.cost_transport)} />
              <DetailRow label="Recondiționare" value={formatCurrency(car.cost_reconditioning)} />
              <DetailRow label="Detailing" value={formatCurrency(car.cost_detailing)} />
              <DetailRow label="Anvelope" value={formatCurrency(car.cost_tires)} />
              <DetailRow label="Mentenanță" value={formatCurrency(car.cost_maintenance)} />
              <DetailRow label="Alte costuri" value={formatCurrency(car.cost_other)} />
              <DetailRow
                label="Comision Achizitor"
                value={formatCurrency(car.cost_buyer_commission)}
              />
              <DetailRow label="Publicare Platformă" value={formatCurrency(car.cost_ad_platform)} />
              <DetailRow label="Cost T/V" value={formatCurrency(car.cost_tv)} />
              <DetailRow label="Activități RAR" value={formatCurrency(car.cost_rar)} />
              <DetailRow label="Numere Provizorii" value={formatCurrency(car.cost_temp_plates)} />
              <DetailRow label="Asigurare RCA" value={formatCurrency(car.cost_rca)} />
              <DetailRow label="Garanție Auto" value={formatCurrency(car.cost_warranty)} />
              <DetailRow
                label="Comision Vânzare"
                value={formatCurrency(car.cost_sale_commission)}
              />
              <DetailRow label="Alte Costuri 2" value={formatCurrency(car.cost_other_2)} />
              <DetailRow label="Alte Costuri 3" value={formatCurrency(car.cost_other_3)} />
              <div className="pt-2 border-t">
                <DetailRow
                  label="COST TOTAL"
                  value={<span className="font-bold">{formatCurrency(car.total_cost)}</span>}
                />
              </div>
            </div>

            <Separator className="my-6" />

            {/* Additional Details */}
            <div className="space-y-1">
              <p className="text-sm font-medium mb-3">Alte Detalii</p>
              <DetailRow icon={Palette} label="Exterior" value={car.color_exterior} />
              <DetailRow icon={Palette} label="Interior" value={car.color_interior} />
              <DetailRow label="Țară origine" value={car.country_of_origin} />
              <DetailRow label="Furnizor" value={car.supplier} />
              <DetailRow label="Nr. Factură" value={car.invoice_number} />
              <DetailRow
                label="Data Factură"
                value={
                  car.invoice_date
                    ? format(new Date(car.invoice_date), 'dd MMM yyyy', { locale: ro })
                    : null
                }
              />
              <DetailRow icon={MapPin} label="Locație" value={car.location_spot} />
              <DetailRow label="Nr. Locuri" value={car.seats} />
              <DetailRow label="Înmatriculat RO" value={car.registered_in_romania ? 'Da' : 'Nu'} />
              <DetailRow label="TVA Deductibil" value={car.vat_deductible ? 'Da' : 'Nu'} />
              {car.negotiable && (
                <DetailRow label="Negociabil" value={<Badge variant="outline">Da</Badge>} />
              )}
              {car.leasing_takeover && (
                <DetailRow label="Predare leasing" value={<Badge variant="outline">Da</Badge>} />
              )}
            </div>

            {/* ITP / RCA Details */}
            {(car.itp_expiry_date || car.rca_expiry_date || car.num_keys) && (
              <>
                <Separator className="my-6" />
                <div className="space-y-1">
                  <p className="text-sm font-medium mb-3">Documente & Chei</p>
                  <DetailRow
                    label="ITP expiră"
                    value={
                      car.itp_expiry_date
                        ? format(new Date(car.itp_expiry_date), 'dd MMM yyyy', { locale: ro })
                        : null
                    }
                  />
                  <DetailRow
                    label="RCA expiră"
                    value={
                      car.rca_expiry_date
                        ? format(new Date(car.rca_expiry_date), 'dd MMM yyyy', { locale: ro })
                        : null
                    }
                  />
                  <DetailRow label="Nr. Chei" value={car.num_keys} />
                </div>
              </>
            )}

            {/* Notes */}
            {car.notes && (
              <>
                <Separator className="my-6" />
                <div className="space-y-1">
                  <p className="text-sm font-medium mb-3">Observații</p>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{car.notes}</p>
                </div>
              </>
            )}

            {/* Vehicle State */}
            {(car.first_owner ||
              car.no_accident ||
              car.service_book ||
              car.vintage_car ||
              car.tuning) && (
              <>
                <Separator className="my-6" />
                <div className="space-y-1">
                  <p className="text-sm font-medium mb-3">Starea Vehiculului</p>
                  {car.first_owner && <DetailRow label="Primul proprietar" value="Da" />}
                  {car.no_accident && <DetailRow label="Fără accident" value="Da" />}
                  {car.service_book && <DetailRow label="Carte service" value="Da" />}
                  {car.vintage_car && <DetailRow label="Mașină de epocă" value="Da" />}
                  {car.tuning && <DetailRow label="Tuning" value="Da" />}
                </div>
              </>
            )}

            {/* Warranty */}
            {(car.warranty_date || car.warranty_km) && (
              <>
                <Separator className="my-6" />
                <div className="space-y-1">
                  <p className="text-sm font-medium mb-3">Garanție Producător</p>
                  <DetailRow
                    label="Expiră la"
                    value={
                      car.warranty_date
                        ? format(new Date(car.warranty_date), 'dd MMM yyyy', { locale: ro })
                        : null
                    }
                  />
                  <DetailRow
                    label="Garanție km"
                    value={car.warranty_km ? `${formatNumber(car.warranty_km)} km` : null}
                  />
                </div>
              </>
            )}

            {/* Features grouped by category */}
            {car.features &&
              car.features.length > 0 &&
              (() => {
                const featuresSet = new Set(car.features);
                const matched = new Set<string>();
                const groups: { label: string; items: string[] }[] = [];

                EQUIPMENT_CATEGORIES.forEach((cat) => {
                  const items: string[] = [];
                  cat.checkboxes.forEach((cb) => {
                    if (featuresSet.has(cb)) {
                      items.push(cb);
                      matched.add(cb);
                    }
                  });
                  cat.selects.forEach((sel) => {
                    sel.options.forEach((opt) => {
                      const key = `${sel.label}: ${opt}`;
                      if (featuresSet.has(key)) {
                        items.push(key);
                        matched.add(key);
                      }
                    });
                  });
                  if (items.length > 0) {
                    groups.push({ label: cat.label, items });
                  }
                });

                const custom = car.features.filter((f) => !matched.has(f));
                if (custom.length > 0) {
                  groups.push({ label: 'Alte dotări', items: custom });
                }

                return (
                  <>
                    <Separator className="my-6" />
                    <div className="space-y-4">
                      <p className="text-sm font-medium">Dotări</p>
                      {groups.map((group) => (
                        <div key={group.label}>
                          <p className="text-xs text-muted-foreground mb-2">{group.label}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {group.items.map((feature, idx) => (
                              <Badge key={idx} variant="outline" className="text-xs">
                                {feature}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                );
              })()}

            {/* Timestamps */}
            <Separator className="my-6" />
            <div className="text-xs text-muted-foreground space-y-1">
              {car.created_at && (
                <p>
                  Adăugat: {format(new Date(car.created_at), 'dd MMM yyyy, HH:mm', { locale: ro })}
                </p>
              )}
              {car.updated_at && (
                <p>
                  Ultima actualizare:{' '}
                  {format(new Date(car.updated_at), 'dd MMM yyyy, HH:mm', { locale: ro })}
                </p>
              )}
            </div>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
