import { BarChart3, ChevronDown, DollarSign, X } from 'lucide-react';
import { useState } from 'react';
import { FieldGrid } from '@/components/customers/FieldGrid';
import { Separator } from '@/components/ui/separator';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import type { Car } from '@/hooks/useCars';
import { cn, safeFormatDate } from '@/lib/utils';
import { DetailRow } from './DetailRow';

interface CarFinancialsTabProps {
  car: Car;
  onUpdateCar: (data: { id: string; [key: string]: unknown }) => Promise<unknown>;
}

const STORAGE_KEY_PREFIX = 'crm:car_financials_expanded:';

export function CarFinancialsTab({ car, onUpdateCar }: CarFinancialsTabProps) {
  const fmt = useCurrencyFormat();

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

  const fmtOrNull = (v: number | null | undefined): string | null =>
    v != null && v > 0 ? fmt(v) : null;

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
                { label: 'Preț Achiziție', value: fmtOrNull(car.price_ron) },
                { label: 'Nr. Factură', value: car.invoice_number, copyable: true },
                {
                  label: 'Data Factură',
                  value: safeFormatDate(car.invoice_date, 'dd MMM yyyy'),
                },
                { label: 'MSRP', value: fmtOrNull(car.msrp) },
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
                { label: 'Recondiționare', value: fmtOrNull(car.cost_reconditioning) },
                { label: 'Detailing', value: fmtOrNull(car.cost_detailing) },
                { label: 'Anvelope', value: fmtOrNull(car.cost_tires) },
                { label: 'Mentenanță', value: fmtOrNull(car.cost_maintenance) },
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
                { label: 'Transport', value: fmtOrNull(car.cost_transport) },
                { label: 'Activități RAR', value: fmtOrNull(car.cost_rar) },
                { label: 'Cost T/V', value: fmtOrNull(car.cost_tv) },
                { label: 'Numere Provizorii', value: fmtOrNull(car.cost_temp_plates) },
                { label: 'Asigurare RCA', value: fmtOrNull(car.cost_rca) },
                { label: 'Garanție Auto', value: fmtOrNull(car.cost_warranty) },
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
                { label: 'Comision Achizitor', value: fmtOrNull(car.cost_buyer_commission) },
                { label: 'Comision Vânzare', value: fmtOrNull(car.cost_sale_commission) },
                { label: 'Publicare Platformă', value: fmtOrNull(car.cost_ad_platform) },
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
                      <span className="text-sm font-medium truncate">{fmt(car.cost_other)}</span>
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
                      <span className="text-sm font-medium truncate">{fmt(car.cost_other_2)}</span>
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
                      <span className="text-sm font-medium truncate">{fmt(car.cost_other_3)}</span>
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
            <span className="text-base font-bold">{fmt(car.total_cost)}</span>
          </div>
        </div>
      </div>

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
            <DetailRow label="MSRP" value={fmt(car.msrp, undefined, 'EUR')} />
            <DetailRow label="Preț Vânzare" value={fmt(car.list_price, undefined, 'EUR')} />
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
