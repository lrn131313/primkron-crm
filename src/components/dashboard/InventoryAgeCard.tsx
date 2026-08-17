import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Clock, TrendingDown } from 'lucide-react';
import { useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import type { GrupaVechime } from '@/hooks/useCars';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

const STOCK_STATUSES = ['available', 'reserved', 'in_transit', 'in_compliance'] as const;

/**
 * Graficul îşi socotea singur vechimea, cu ceasul laptopului, şi îşi ţinea
 * singur hotarele grupelor. Erau a treia copie: filtrul din Stoc avea altele
 * (şi le numea „120+" pe cele care încep la 121), iar coloana din listă
 * socotea a treia oară, pe ora Greenwich.
 *
 * Acum grupele vin gata făcute din bază — `public.vechime_grupa(cars)` — iar
 * aici a rămas doar ce e cu adevărat al ecranului: numele şi culorile.
 */
interface AgeRange {
  grupa: GrupaVechime | typeof FARA_DATA;
  label: string;
  colorClass: string;
  bgClass: string;
}

/**
 * 🟥 Maşinile FĂRĂ dată de achiziţie nu se mai ascund.
 *
 * Măsurat pe 18 aug 2026, pe Test Dealership: în stoc erau 23 de maşini, iar
 * cardul arăta 18. Cinci n-aveau `invoice_date`, iar interogarea le scotea
 * anume — cu motivul scris în comentariu: „altfel ar umfla grupa 0-30".
 *
 * Motivul e bun, hotărârea era pe jumătate. O maşină fără factură NU e veche
 * de zero zile, deci n-are ce căuta în „0-30". Dar nici nu dispare din curte
 * fiindcă n-am completat o dată. Iar procentele ieşeau socotite peste o
 * populaţie pe care dealerul n-o vedea: „121+ zile: 6 maşini (33%)" era, de
 * fapt, 6 din 23 — adică 26%.
 *
 * Comparaţie: numeri maşinile din parcare, sari peste cinci fiindcă n-au
 * numărul scris pe parbriz, şi apoi spui câte la sută din parcare sunt roşii.
 *
 * Aşa că primesc rândul lor, la coadă, în gri: se văd, se numără, şi se vede
 * că le lipseşte ceva. (Regula proiectului: rândurile vechi rămân neatinse,
 * dar se ARATĂ ca incomplete.)
 */
const FARA_DATA = 'fara-data' as const;

const AGE_RANGES: AgeRange[] = [
  { grupa: '0-30', label: '0-30 zile', colorClass: 'bg-green-500', bgClass: 'bg-green-100' },
  { grupa: '31-60', label: '31-60 zile', colorClass: 'bg-yellow-500', bgClass: 'bg-yellow-100' },
  { grupa: '61-90', label: '61-90 zile', colorClass: 'bg-orange-500', bgClass: 'bg-orange-100' },
  { grupa: '91-120', label: '91-120 zile', colorClass: 'bg-red-400', bgClass: 'bg-red-100' },
  { grupa: '121+', label: '121+ zile', colorClass: 'bg-red-600', bgClass: 'bg-red-100' },
  {
    grupa: FARA_DATA,
    label: 'Fără dată de achiziție',
    colorClass: 'bg-muted-foreground/60',
    bgClass: 'bg-muted',
  },
];

/**
 * Împarte maşinile din stoc pe grupe de vechime.
 *
 * Scoasă din componentă ca să poată fi probată fără browser şi fără bază.
 * Contractul ei, în două propoziţii: **fiecare maşină primită se numără o
 * dată** (suma grupelor = câte au venit), şi **niciuna nu se strecoară în
 * „0-30" doar fiindcă n-are dată**.
 */
export function impartePeGrupe(
  rows: { vechime_grupa: GrupaVechime | null }[]
): { distribution: (AgeRange & { count: number })[]; total: number } | null {
  if (!rows.length) return null;
  const counts = AGE_RANGES.map(() => 0);
  for (const car of rows) {
    // Fără grupă de la bază ⇒ maşina n-are dată de achiziţie. Nu se pierde
    // şi nu se strecoară în „0-30": are rândul ei.
    const grupa = car.vechime_grupa ?? FARA_DATA;
    const idx = AGE_RANGES.findIndex((r) => r.grupa === grupa);
    if (idx !== -1) counts[idx]++;
  }
  return {
    distribution: AGE_RANGES.map((range, i) => ({ ...range, count: counts[i] })),
    total: rows.length,
  };
}

export function InventoryAgeCard() {
  const { dealershipId } = useAuth();

  const {
    data: rows = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['inventory-age', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return [];
      // `vechime_grupa` e coloană calculată: baza pune maşina în grupă, pe ora
      // României. Aici nu se mai socoteşte nicio dată. Maşinile fără factură
      // vin şi ele — baza le dă grupa `null`, iar ecranul le pune în rândul lor
      // („Fără dată de achiziție"), ca să nu dispară din curte.
      const { data, error } = await supabase
        .from('cars')
        .select('id, vechime_grupa')
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .in('status', STOCK_STATUSES as unknown as string[])
        /* Generatorul de tipuri al Supabase nu ştie de coloanele calculate —
           le vede ca inexistente. `.returns<>()` e calea oficială de a-i spune
           ce vine înapoi, fără nicio conversie forţată. */
        .returns<{ id: string; vechime_grupa: GrupaVechime | null }[]>();
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
  });

  const stats = useMemo(() => impartePeGrupe(rows), [rows]);

  if (isLoading) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-64 mt-1" />
        </CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-[#FF4500]" />
            Distribuție Vechime Stoc
          </CardTitle>
          <CardDescription>Nu s-au putut încărca datele de stoc</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!stats) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-[#FF4500]" />
            Distribuție Vechime Stoc
          </CardTitle>
          <CardDescription>Nu există mașini în stoc</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3 shrink-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <TrendingDown className="h-4 w-4 text-[#FF4500]" />
          Distribuție Vechime Stoc
        </CardTitle>
        <CardDescription>Analiza duratei mașinilor în stoc</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 flex-1 overflow-y-auto">
        {stats.distribution.map((range) => {
          const percentage = Math.round((range.count / stats.total) * 100);
          return (
            <div key={range.label} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{range.label}</span>
                <span className="font-medium">
                  {range.count} mașini ({percentage}%)
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`${range.label}: ${range.count} mașini, ${percentage}%`}
                aria-valuenow={percentage}
                aria-valuemin={0}
                aria-valuemax={100}
                className={cn(
                  'h-2 rounded-full overflow-hidden',
                  percentage > 0 ? range.bgClass : 'bg-muted'
                )}
              >
                <div
                  className={cn('h-full rounded-full', range.colorClass)}
                  style={{ width: `${percentage}%` }}
                />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
