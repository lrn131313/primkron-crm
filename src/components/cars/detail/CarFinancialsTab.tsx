import { DollarSign, Receipt, BarChart3, X } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import type { Car } from '@/hooks/useCars';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { safeFormatDate } from '@/lib/utils';
import { DetailRow } from './DetailRow';

function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('ro-RO').format(value);
}

function calculateDaysInInventory(invoiceDate: string | null): number | null {
  if (!invoiceDate) return null;
  const created = new Date(invoiceDate);
  const now = new Date();
  return Math.ceil(Math.abs(now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24));
}

interface CarFinancialsTabProps {
  car: Car;
  onUpdateCar: (data: { id: string; [key: string]: unknown }) => Promise<unknown>;
}

export function CarFinancialsTab({ car, onUpdateCar }: CarFinancialsTabProps) {
  const fmt = useCurrencyFormat();

  const hasListPrice = car.list_price != null && car.list_price > 0;
  const hasTotalCost = car.total_cost != null && car.total_cost > 0;
  const potentialProfit = hasListPrice && hasTotalCost ? car.list_price! - car.total_cost! : null;
  const profitMargin =
    potentialProfit != null && hasTotalCost
      ? ((potentialProfit / car.total_cost!) * 100).toFixed(1)
      : null;
  const missingMsg =
    !hasListPrice && !hasTotalCost
      ? 'Lipsă preț și cost'
      : !hasListPrice
        ? 'Lipsă preț vânzare'
        : 'Lipsă cost total';
  const daysInInventory = calculateDaysInInventory(car.invoice_date);
  const daysColor =
    daysInInventory == null
      ? 'text-muted-foreground'
      : daysInInventory <= 30
        ? 'text-green-600'
        : daysInInventory <= 60
          ? 'text-yellow-600'
          : daysInInventory <= 90
            ? 'text-orange-500'
            : 'text-destructive';
  const profitPerDay =
    potentialProfit != null && daysInInventory != null && daysInInventory > 0
      ? potentialProfit / daysInInventory
      : null;

  return (
    <div className="space-y-5">
      {/* Profit KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3 rounded-md border bg-muted/30 text-center">
          <p className="text-xs text-muted-foreground">Cost Total</p>
          <p className="text-base font-semibold mt-0.5">{fmt(car.total_cost)}</p>
        </div>
        <div className="p-3 rounded-md border bg-muted/30 text-center">
          <p className="text-xs text-muted-foreground">Pret Vanzare</p>
          <p className="text-base font-semibold mt-0.5">{fmt(car.list_price)}</p>
        </div>
        <div className="p-3 rounded-md border bg-muted/30 text-center">
          <p className="text-xs text-muted-foreground">Profit Potential</p>
          {potentialProfit != null ? (
            <p
              className={`text-base font-bold mt-0.5 ${potentialProfit >= 0 ? 'text-green-600' : 'text-destructive'}`}
            >
              {fmt(potentialProfit)}
            </p>
          ) : (
            <>
              <p className="text-base font-bold text-muted-foreground/60 mt-0.5">—</p>
              <p className="text-[11px] text-muted-foreground -mt-1">{missingMsg}</p>
            </>
          )}
        </div>
        <div className="p-3 rounded-md border bg-muted/30 text-center">
          <p className="text-xs text-muted-foreground">Marja</p>
          {profitMargin ? (
            <p
              className={`text-base font-bold mt-0.5 ${potentialProfit != null && potentialProfit >= 0 ? 'text-green-600' : 'text-destructive'}`}
            >
              {profitMargin}%
            </p>
          ) : (
            <>
              <p className="text-base font-bold text-muted-foreground/60 mt-0.5">—</p>
              <p className="text-[11px] text-muted-foreground -mt-1">{missingMsg}</p>
            </>
          )}
        </div>
        <div className="p-3 rounded-md border bg-muted/30 text-center">
          <p className="text-xs text-muted-foreground">Zile Inventar</p>
          <div className="flex items-center justify-center gap-1.5 mt-0.5">
            <p className={`text-base font-bold ${daysColor}`}>
              {daysInInventory != null ? daysInInventory : '—'}
            </p>
          </div>
        </div>
        <div className="p-3 rounded-md border bg-muted/30 text-center">
          <p className="text-xs text-muted-foreground">Profit / zi</p>
          {profitPerDay != null ? (
            <p
              className={`text-base font-semibold mt-0.5 ${profitPerDay >= 0 ? 'text-green-600' : 'text-destructive'}`}
            >
              {fmt(profitPerDay)}
            </p>
          ) : (
            <>
              <p className="text-base font-bold text-muted-foreground/60 mt-0.5">—</p>
              <p className="text-[11px] text-muted-foreground -mt-1">{missingMsg}</p>
            </>
          )}
        </div>
      </div>

      {/* Cost Breakdown + Acquisition side by side */}
      <div className="grid gap-3 md:grid-cols-2">
        {/* Cost Breakdown */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
            <DollarSign className="h-4 w-4 text-primary" />
            Detalii Costuri
          </h3>
          <div className="space-y-4">
            {/* Pret Achizitie */}
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                Pret Achizitie
              </p>
              <div className="space-y-0">
                <DetailRow label="Pret Achizitie" value={fmt(car.price_ron)} />
              </div>
            </div>

            {/* Pregatire Auto */}
            {car.cost_reconditioning ||
            car.cost_detailing ||
            car.cost_tires ||
            car.cost_maintenance ? (
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                  Pregatire Auto
                </p>
                <div className="space-y-0">
                  <DetailRow label="Reconditionare" value={fmt(car.cost_reconditioning)} />
                  <DetailRow label="Detailing" value={fmt(car.cost_detailing)} />
                  <DetailRow label="Anvelope" value={fmt(car.cost_tires)} />
                  <DetailRow label="Mentenanta" value={fmt(car.cost_maintenance)} />
                </div>
              </div>
            ) : null}

            {/* Logistica & Conformare */}
            {car.cost_transport ||
            car.cost_rar ||
            car.cost_tv ||
            car.cost_temp_plates ||
            car.cost_rca ||
            car.cost_warranty ? (
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                  Logistica & Conformare
                </p>
                <div className="space-y-0">
                  <DetailRow label="Transport" value={fmt(car.cost_transport)} />
                  <DetailRow label="Activitati RAR" value={fmt(car.cost_rar)} />
                  <DetailRow label="Cost T/V" value={fmt(car.cost_tv)} />
                  <DetailRow label="Numere Provizorii" value={fmt(car.cost_temp_plates)} />
                  <DetailRow label="Asigurare RCA" value={fmt(car.cost_rca)} />
                  <DetailRow label="Garantie Auto" value={fmt(car.cost_warranty)} />
                </div>
              </div>
            ) : null}

            {/* Comisioane & Vanzare */}
            {car.cost_buyer_commission || car.cost_sale_commission || car.cost_ad_platform ? (
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                  Comisioane & Vanzare
                </p>
                <div className="space-y-0">
                  <DetailRow label="Comision Achizitor" value={fmt(car.cost_buyer_commission)} />
                  <DetailRow label="Comision Vanzare" value={fmt(car.cost_sale_commission)} />
                  <DetailRow label="Publicare Platforma" value={fmt(car.cost_ad_platform)} />
                </div>
              </div>
            ) : null}

            {/* Alte Costuri */}
            {car.cost_other || car.cost_other_2 || car.cost_other_3 ? (
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                  Alte Costuri
                </p>
                <div className="space-y-0">
                  {car.cost_other && car.cost_other > 0 ? (
                    <div className="relative group">
                      <DetailRow
                        label={car.cost_other_label || 'Cost suplimentar 1'}
                        value={fmt(car.cost_other)}
                      />
                      <button
                        type="button"
                        className="absolute right-0 top-1/2 -translate-y-1/2 -mr-6 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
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
                    <div className="relative group">
                      <DetailRow
                        label={car.cost_other_2_label || 'Cost suplimentar 2'}
                        value={fmt(car.cost_other_2)}
                      />
                      <button
                        type="button"
                        className="absolute right-0 top-1/2 -translate-y-1/2 -mr-6 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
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
                    <div className="relative group">
                      <DetailRow
                        label={car.cost_other_3_label || 'Cost suplimentar 3'}
                        value={fmt(car.cost_other_3)}
                      />
                      <button
                        type="button"
                        className="absolute right-0 top-1/2 -translate-y-1/2 -mr-6 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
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

            {/* Total */}
            <div className="pt-3 border-t">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">COST TOTAL</span>
                <span className="text-base font-bold">{fmt(car.total_cost)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right column: Acquisition + extras */}
        <div className="space-y-5">
          {/* Acquisition */}
          <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
            <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
              <Receipt className="h-4 w-4 text-primary" />
              Achizitie
            </h3>
            <div className="space-y-0">
              <DetailRow label="Nr. Factura" value={car.invoice_number} />
              <DetailRow
                label="Data Factura"
                value={safeFormatDate(car.invoice_date, 'dd MMM yyyy')}
              />
              <DetailRow label="MSRP" value={car.msrp ? fmt(car.msrp) : null} />
            </div>
          </div>

          {/* vs MSRP comparison */}
          {car.msrp != null && car.msrp > 0 && car.list_price != null && (
            <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
                <BarChart3 className="h-4 w-4 text-primary" />
                Comparatie MSRP
              </h3>
              <div className="space-y-2">
                <DetailRow label="MSRP" value={fmt(car.msrp)} />
                <DetailRow label="Pret Vanzare" value={fmt(car.list_price)} />
                <Separator className="my-2" />
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Diferenta</span>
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
      </div>
    </div>
  );
}
