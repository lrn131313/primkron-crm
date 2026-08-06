import { BarChart3, ChevronDown, DollarSign, Receipt, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FieldGrid } from '@/components/customers/FieldGrid';
import { Separator } from '@/components/ui/separator';
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useCarSaleSummary } from '@/hooks/useCarSaleSummary';
import type { Car } from '@/hooks/useCars';
import { castigEstimatMasina } from '@/lib/cars/castigEstimat';
import { marginRon } from '@/lib/money';
import { cn, safeFormatDate } from '@/lib/utils';
import { DetailRow } from './DetailRow';

interface CarFinancialsTabProps {
  car: Car;
  onUpdateCar: (data: { id: string; [key: string]: unknown }) => Promise<unknown>;
}

const STORAGE_KEY_PREFIX = 'crm:car_financials_expanded:';

export function CarFinancialsTab({ car, onUpdateCar }: CarFinancialsTabProps) {
  const fmt = useCurrencyFormat();
  const { exchangeRate, rateLastUpdated } = useCurrency();
  const { data: sale } = useCarSaleSummary(car.id, car.status);

  // Cât ar rămâne dacă s-ar vinde azi la prețul cerut. Calculul stă în
  // `lib/cars/castigEstimat`, nu aici: aceeași întrebare o pun și KPI-urile din
  // capul fișei, iar o formulă scrisă de două ori se desparte în timp.
  const castig = castigEstimatMasina({
    listPriceEur: car.list_price,
    priceRon: car.price_ron,
    totalCostRon: car.total_cost,
    curs: exchangeRate,
    dataCursului: rateLastUpdated ? rateLastUpdated.toISOString().slice(0, 10) : null,
  });

  // `contracts.sale_price` e în euro, `cars.total_cost` în lei.
  const marjaRealizataRon = marginRon({
    salePriceEur: sale?.sale_price,
    totalCostRon: car.total_cost,
    rate: exchangeRate,
  });

  const [detailsExpanded, setDetailsExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}${car.id}`);
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const toggleDetails = () => {
    const next = !detailsExpanded;
    setDetailsExpanded(next);
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${car.id}`, String(next));
    } catch {
      /* ignore */
    }
  };

  const fmtOrNull = (v: number | null | undefined, sourceCurrency: 'RON' | 'EUR'): string | null =>
    v != null && v > 0 ? fmt(v, sourceCurrency) : null;

  const hasOtherCosts =
    (car.cost_other && car.cost_other > 0) ||
    (car.cost_other_2 && car.cost_other_2 > 0) ||
    (car.cost_other_3 && car.cost_other_3 > 0);

  return (
    <div className="flex flex-col gap-5">
      {/* Detalii Costuri — match Date Client card pattern */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-primary" />
            Detalii Costuri
          </h3>
          <button
            type="button"
            onClick={toggleDetails}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            {detailsExpanded ? 'Ascunde' : 'Arată'}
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
            {/* Achiziție */}
            <FieldGrid
              title="Achiziție"
              collapsible
              bare
              defaultExpanded
              storageKey={`crm:car_section_achizitie:${car.id}`}
              fields={[
                { label: 'Preț Achiziție', value: fmtOrNull(car.price_ron, 'RON') },
                { label: 'Nr. Factură', value: car.invoice_number, copyable: true },
                {
                  label: 'Data Factură',
                  value: safeFormatDate(car.invoice_date, 'dd MMM yyyy'),
                },
                { label: 'MSRP', value: fmtOrNull(car.msrp, 'EUR') },
              ]}
            />

            {/* Pregătire Auto */}
            <FieldGrid
              title="Pregătire Auto"
              collapsible
              bare
              defaultExpanded
              storageKey={`crm:car_section_pregatire:${car.id}`}
              fields={[
                { label: 'Recondiționare', value: fmtOrNull(car.cost_reconditioning, 'RON') },
                { label: 'Detailing', value: fmtOrNull(car.cost_detailing, 'RON') },
                { label: 'Anvelope', value: fmtOrNull(car.cost_tires, 'RON') },
                { label: 'Mentenanță', value: fmtOrNull(car.cost_maintenance, 'RON') },
              ]}
            />

            {/* Logistică & Conformare */}
            <FieldGrid
              title="Logistică & Conformare"
              collapsible
              bare
              defaultExpanded
              storageKey={`crm:car_section_logistica:${car.id}`}
              fields={[
                { label: 'Transport', value: fmtOrNull(car.cost_transport, 'RON') },
                { label: 'Activități RAR', value: fmtOrNull(car.cost_rar, 'RON') },
                { label: 'Cost T/V', value: fmtOrNull(car.cost_tv, 'RON') },
                { label: 'Numere Provizorii', value: fmtOrNull(car.cost_temp_plates, 'RON') },
                { label: 'Asigurare RCA', value: fmtOrNull(car.cost_rca, 'RON') },
                { label: 'Garanție Auto', value: fmtOrNull(car.cost_warranty, 'RON') },
              ]}
            />

            {/* Comisioane & Vânzare */}
            <FieldGrid
              title="Comisioane & Vânzare"
              collapsible
              bare
              defaultExpanded
              storageKey={`crm:car_section_comisioane:${car.id}`}
              fields={[
                { label: 'Comision Achizitor', value: fmtOrNull(car.cost_buyer_commission, 'RON') },
                { label: 'Comision Vânzare', value: fmtOrNull(car.cost_sale_commission, 'RON') },
                { label: 'Publicare Platformă', value: fmtOrNull(car.cost_ad_platform, 'RON') },
              ]}
            />

            {/* Alte Costuri — custom rendering pentru butoanele de ștergere */}
            {hasOtherCosts ? (
              <div className="py-5 px-3.5 last:pb-0 border-b border-border last:border-b-0">
                <div className="flex items-center gap-1.5 py-1">
                  <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
                    Alte Costuri
                  </span>
                </div>
                <div className="grid grid-cols-1 xl:grid-cols-2 mt-1">
                  {car.cost_other && car.cost_other > 0 ? (
                    <div className="group relative flex flex-col gap-0.5 py-2.5 px-2 rounded-md hover:bg-muted/50 transition-colors">
                      <span className="text-xs text-muted-foreground uppercase tracking-wide">
                        {car.cost_other_label || 'Cost suplimentar 1'}
                      </span>
                      <span className="text-sm font-medium truncate">
                        {fmt(car.cost_other, 'RON')}
                      </span>
                      <button
                        type="button"
                        className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
                        title="Șterge costul"
                        onClick={async () => {
                          if (car.cost_other_2 && car.cost_other_2 > 0) {
                            await onUpdateCar({
                              id: car.id,
                              cost_other: car.cost_other_2,
                              cost_other_label: car.cost_other_2_label,
                              cost_other_2: car.cost_other_3 || 0,
                              cost_other_2_label: car.cost_other_3_label || null,
                              cost_other_3: 0,
                              cost_other_3_label: null,
                            });
                          } else {
                            await onUpdateCar({
                              id: car.id,
                              cost_other: 0,
                              cost_other_label: null,
                            });
                          }
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}
                  {car.cost_other_2 && car.cost_other_2 > 0 ? (
                    <div className="group relative flex flex-col gap-0.5 py-2.5 px-2 rounded-md hover:bg-muted/50 transition-colors">
                      <span className="text-xs text-muted-foreground uppercase tracking-wide">
                        {car.cost_other_2_label || 'Cost suplimentar 2'}
                      </span>
                      <span className="text-sm font-medium truncate">
                        {fmt(car.cost_other_2, 'RON')}
                      </span>
                      <button
                        type="button"
                        className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
                        title="Șterge costul"
                        onClick={async () => {
                          if (car.cost_other_3 && car.cost_other_3 > 0) {
                            await onUpdateCar({
                              id: car.id,
                              cost_other_2: car.cost_other_3,
                              cost_other_2_label: car.cost_other_3_label,
                              cost_other_3: 0,
                              cost_other_3_label: null,
                            });
                          } else {
                            await onUpdateCar({
                              id: car.id,
                              cost_other_2: 0,
                              cost_other_2_label: null,
                            });
                          }
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}
                  {car.cost_other_3 && car.cost_other_3 > 0 ? (
                    <div className="group relative flex flex-col gap-0.5 py-2.5 px-2 rounded-md hover:bg-muted/50 transition-colors">
                      <span className="text-xs text-muted-foreground uppercase tracking-wide">
                        {car.cost_other_3_label || 'Cost suplimentar 3'}
                      </span>
                      <span className="text-sm font-medium truncate">
                        {fmt(car.cost_other_3, 'RON')}
                      </span>
                      <button
                        type="button"
                        className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
                        title="Șterge costul"
                        onClick={() =>
                          onUpdateCar({
                            id: car.id,
                            cost_other_3: 0,
                            cost_other_3_label: null,
                          })
                        }
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* COST TOTAL footer — always visible, even when sections collapsed */}
        <div className="pt-4 mt-4 border-t border-border">
          <div className="flex items-center justify-between py-2.5 px-2 rounded-md hover:bg-muted/50 transition-colors">
            <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
              Cost Total
            </span>
            <span className="text-base font-bold">
              {fmt(car.total_cost, 'RON', { zeroCaLiniuta: true })}
            </span>
          </div>
        </div>
      </div>

      {/* Cât AR ieși dacă s-ar vinde azi la prețul cerut — doar cât timp NU s-a
          vândut. E o etichetă de vitrină, nu bani din sertar: nimeni n-a plătit
          nimic, iar cursul de care depinde cifra se schimbă în fiecare
          dimineață. De-aia scrie „estimat" și de-aia spune din ce zi e cursul.
          Când datele lipsesc, scrie CE lipsește — „—" ar arăta exact ca un
          câștig de zero. */}
      {!sale && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              Câștig estimat
            </h3>
          </div>
          {castig.fel === 'lipsesc-date' && (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/40">
              <p className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                <strong>Date lipsă.</strong> Nu se poate estima cât aduce mașina fiindcă nu e
                completat {castig.ceLipseste.join(' și ')}. Completează în fila „Preț".
              </p>
            </div>
          )}
          {castig.fel === 'fara-curs' && (
            <p className="text-xs text-muted-foreground">
              Cursul BNR nu e disponibil acum, iar prețul cerut e în euro. Estimarea apare când
              revine cursul.
            </p>
          )}
          {castig.fel === 'estimare' && (
            <div className="space-y-2">
              <DetailRow label="Preț cerut" value={fmt(car.list_price, 'EUR')} />
              <DetailRow label="Cost total" value={fmt(car.total_cost, 'RON')} />
              <Separator className="my-2" />
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Ar rămâne</span>
                <span
                  className={cn(
                    'text-base font-bold',
                    castig.castigRon >= 0 ? 'text-green-600' : 'text-destructive'
                  )}
                >
                  {fmt(castig.castigRon, 'RON')}
                </span>
              </div>
              <p className="text-xs text-muted-foreground pt-1">
                Estimare la cursul {castig.curs.toFixed(4)} lei/€
                {castig.dataCursului ? ` din ${castig.dataCursului}` : ''}. Mașina nu s-a vândut —
                cifra nu e venit și se schimbă odată cu cursul.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Cu cât s-a vândut, și cui — DOAR după vânzare. Înainte de ea, mașina
          are oferte către mai mulți prospecți cu prețuri diferite, deci un
          singur „discount" pe fișă ar minți (decizie user 2026-07-27). */}
      {sale && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Receipt className="h-4 w-4 text-primary" />
              Vândută
            </h3>
            <Link
              to={`/documente/${sale.contract_id}`}
              className="text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              {sale.contract_number}
            </Link>
          </div>
          <div className="space-y-2">
            <DetailRow label="Cumpărător" value={sale.customer_name ?? '—'} />
            {sale.signed_date && (
              <DetailRow
                label="Data semnării"
                value={safeFormatDate(sale.signed_date, 'dd MMM yyyy')}
              />
            )}
            <Separator className="my-2" />
            <DetailRow
              label="Preț de listă"
              value={sale.list_price != null ? fmt(sale.list_price, 'EUR') : '—'}
            />
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Reducere acordată</span>
              <span
                className={cn(
                  'text-sm font-medium',
                  sale.discount != null && sale.discount > 0 ? 'text-destructive' : ''
                )}
              >
                {sale.discount != null && sale.discount > 0
                  ? `−${fmt(sale.discount, 'EUR')}`
                  : 'Fără reducere'}
              </span>
            </div>
            <Separator className="my-2" />
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Preț final</span>
              <span className="text-base font-bold">
                {sale.sale_price != null ? fmt(sale.sale_price, 'EUR') : '—'}
              </span>
            </div>
            {/* Marja e cifra pe care o urmărește dealerul, iar aici avem ambii
                termeni: prețul chiar obținut (EURO) și costul mașinii (LEI).
                Scăderea directă dintre ei — cum era scrisă până acum — dădea o
                cifră fără sens; `marginRon` convertește întâi, la cursul zilei,
                și întoarce `null` dacă lipsește cursul, în loc să inventeze. */}
            {marjaRealizataRon != null && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm text-muted-foreground">Marjă realizată</span>
                <span
                  className={cn(
                    'text-sm font-bold',
                    marjaRealizataRon >= 0 ? 'text-green-600' : 'text-destructive'
                  )}
                >
                  {fmt(marjaRealizataRon, 'RON')}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* vs MSRP comparison — separate card, only when both MSRP and list_price set */}
      {car.msrp != null && car.msrp > 0 && car.list_price != null && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              Comparație MSRP
            </h3>
          </div>
          <div className="space-y-2">
            <DetailRow label="MSRP" value={fmt(car.msrp, 'EUR', { zeroCaLiniuta: true })} />
            <DetailRow
              label="Preț Vânzare"
              value={fmt(car.list_price, 'EUR', { zeroCaLiniuta: true })}
            />
            <Separator className="my-2" />
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Diferență</span>
              <span
                className={`text-sm font-bold ${car.list_price <= car.msrp ? 'text-green-600' : 'text-destructive'}`}
              >
                {car.list_price < car.msrp
                  ? `-${((1 - car.list_price / car.msrp) * 100).toFixed(1)}% sub MSRP`
                  : car.list_price > car.msrp
                    ? `+${((car.list_price / car.msrp - 1) * 100).toFixed(1)}% peste MSRP`
                    : 'La MSRP'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
