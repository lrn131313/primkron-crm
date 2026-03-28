import { useQuery } from '@tanstack/react-query';
import { Car, ChevronRight, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';

interface CarsTabProps {
  customerId: string;
  enabled: boolean;
  onReserve?: () => void;
}

// ── Badge style config ──────────────────────────
const RELATION_STYLES: Record<string, string> = {
  Rezervată: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400',
  'Test Drive': 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-400',
  'În vânzare': 'bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-400',
  Cumpărată: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400',
};

interface UnifiedCar {
  id: string;
  make: string;
  model: string;
  year: number | null;
  vin: string | null;
  stock_number: string | null;
  primary_image_url: string | null;
  list_price: number | null;
  relations: string[];
}

const WON_STATUSES = ['delivered', 'livrat'];

export function CarsTab({ customerId, enabled, onReserve }: CarsTabProps) {
  const navigate = useNavigate();

  const {
    data: cars = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['customer-cars-unified', customerId],
    queryFn: async () => {
      if (!customerId) return [];

      const [salesRes, tdRes, resRes] = await Promise.all([
        supabase
          .from('sales')
          .select(
            'car_id, status, car:cars!car_id(id, make, model, year, vin, stock_number, primary_image_url, list_price)'
          )
          .eq('customer_id', customerId)
          .neq('status', 'cancelled'),
        supabase
          .from('test_drives')
          .select(
            'car_id, status, car:cars!test_drives_car_id_fkey(id, make, model, year, vin, stock_number, primary_image_url, list_price)'
          )
          .eq('customer_id', customerId),
        supabase
          .from('car_reservations')
          .select(
            'car_id, car:cars!car_reservations_car_id_fkey(id, make, model, year, vin, stock_number, primary_image_url, list_price)'
          )
          .eq('customer_id', customerId)
          .is('released_at', null),
      ]);

      const carMap = new Map<
        string,
        { car: UnifiedCar; saleStatuses: string[]; hasTestDrive: boolean; hasReservation: boolean }
      >();

      for (const sale of salesRes.data || []) {
        if (!sale.car) continue;
        const c = sale.car as unknown as UnifiedCar;
        const existing = carMap.get(c.id) || {
          car: { ...c, relations: [] },
          saleStatuses: [],
          hasTestDrive: false,
          hasReservation: false,
        };
        existing.saleStatuses.push(sale.status);
        const label = WON_STATUSES.includes(sale.status) ? 'Cumpărată' : 'În vânzare';
        if (!existing.car.relations.includes(label)) existing.car.relations.push(label);
        carMap.set(c.id, existing);
      }

      for (const td of tdRes.data || []) {
        if (!td.car) continue;
        const c = td.car as unknown as UnifiedCar;
        const existing = carMap.get(c.id) || {
          car: { ...c, relations: [] },
          saleStatuses: [],
          hasTestDrive: false,
          hasReservation: false,
        };
        existing.hasTestDrive = true;
        if (!existing.car.relations.includes('Test Drive'))
          existing.car.relations.push('Test Drive');
        carMap.set(c.id, existing);
      }

      for (const res of resRes.data || []) {
        if (!res.car) continue;
        const c = res.car as unknown as UnifiedCar;
        const existing = carMap.get(c.id) || {
          car: { ...c, relations: [] },
          saleStatuses: [],
          hasTestDrive: false,
          hasReservation: false,
        };
        existing.hasReservation = true;
        if (!existing.car.relations.includes('Rezervată')) existing.car.relations.push('Rezervată');
        carMap.set(c.id, existing);
      }

      return Array.from(carMap.values());
    },
    enabled: !!customerId && enabled,
  });

  // ── Group cars into 3 sections ──────────────────────────
  const { interest, purchased, history } = useMemo(() => {
    const interest: UnifiedCar[] = [];
    const purchased: UnifiedCar[] = [];
    const history: UnifiedCar[] = [];

    for (const entry of cars) {
      const hasDelivered = entry.saleStatuses.some((s) => WON_STATUSES.includes(s));
      const hasActiveDeal = entry.saleStatuses.some((s) => !WON_STATUSES.includes(s));

      if (hasDelivered) {
        purchased.push(entry.car);
      } else if (hasActiveDeal || entry.hasReservation || entry.hasTestDrive) {
        // Has active deal, reservation, or test drive but not delivered
        if (!hasActiveDeal && !entry.hasReservation && entry.hasTestDrive) {
          // Only test drive, no deal/reservation — goes to history
          history.push(entry.car);
        } else {
          interest.push(entry.car);
        }
      }
    }

    return { interest, purchased, history };
  }, [cars]);

  if (!enabled) return null;

  if (isError)
    return (
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="text-sm text-muted-foreground">A apărut o eroare la încărcarea mașinilor.</p>
      </div>
    );

  const totalCount = cars.length;

  const formatEur = (amount: number) =>
    new Intl.NumberFormat('ro-RO', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
    }).format(amount);

  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Car className="h-4 w-4 text-primary" />
          Mașini
          {totalCount > 0 && (
            <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
              {totalCount}
            </span>
          )}
        </h3>
        {onReserve && (
          <Button variant="outline" size="xs" onClick={onReserve}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Rezervă
          </Button>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="rounded-md border border-border/60 p-3">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-14 rounded-md" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-5 w-16" />
                    <Skeleton className="h-5 w-16" />
                  </div>
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
            </div>
          ))}
        </div>
      ) : totalCount === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Car className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">Nicio mașină asociată acestui client.</p>
        </div>
      ) : (
        <div className="space-y-2">
          <CarSection
            title="Mașini de interes"
            cars={interest}
            formatEur={formatEur}
            navigate={navigate}
          />
          <CarSection
            title="Mașini achiziționate"
            cars={purchased}
            formatEur={formatEur}
            navigate={navigate}
          />
          <CarSection title="Istoric" cars={history} formatEur={formatEur} navigate={navigate} />
        </div>
      )}
    </div>
  );
}

// ── Section with header ──────────────────────────
function CarSection({
  title,
  cars,
  formatEur,
  navigate,
}: {
  title: string;
  cars: UnifiedCar[];
  formatEur: (n: number) => string;
  navigate: ReturnType<typeof useNavigate>;
}) {
  if (cars.length === 0) return null;

  return (
    <>
      <div className="flex items-center gap-2 mb-2 mt-4 first:mt-0">
        <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          {title}
        </h4>
        <div className="flex-1 border-t border-border/40" />
      </div>
      <div className="space-y-2">
        {cars.map((car) => (
          <CarCard key={car.id} car={car} formatEur={formatEur} navigate={navigate} />
        ))}
      </div>
    </>
  );
}

// ── Individual car card ──────────────────────────
function CarCard({
  car,
  formatEur,
  navigate,
}: {
  car: UnifiedCar;
  formatEur: (n: number) => string;
  navigate: ReturnType<typeof useNavigate>;
}) {
  return (
    <button
      type="button"
      className="w-full text-left border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer group"
      onClick={() => navigate(`/cars/${car.id}`)}
    >
      <div className="flex items-center gap-3">
        {/* Thumbnail */}
        {car.primary_image_url ? (
          <img
            src={car.primary_image_url}
            alt={`${car.make} ${car.model}`}
            className="h-10 w-14 rounded-md object-cover flex-shrink-0"
          />
        ) : (
          <div className="h-10 w-14 rounded-md bg-muted flex items-center justify-center flex-shrink-0">
            <Car className="h-5 w-5 text-muted-foreground/50" />
          </div>
        )}

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm font-medium truncate">
              {car.make} {car.model}
              {car.year ? ` (${car.year})` : ''}
            </span>
            {car.vin && (
              <span className="hidden sm:block text-xs text-muted-foreground font-mono">
                ...{car.vin.slice(-6)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {car.relations.map((rel) => (
              <span
                key={rel}
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${RELATION_STYLES[rel] || 'bg-muted text-muted-foreground'}`}
              >
                {rel}
              </span>
            ))}
            {car.stock_number && (
              <span className="text-xs text-muted-foreground">#{car.stock_number}</span>
            )}
          </div>
        </div>

        {/* Price + Arrow */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {car.list_price != null && car.list_price > 0 && (
            <span className="hidden sm:block text-sm font-semibold">
              {formatEur(car.list_price)}
            </span>
          )}
          <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        </div>
      </div>
    </button>
  );
}
