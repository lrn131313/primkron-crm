import { Car, ExternalLink, Info, Package, Phone } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { FieldGrid } from '@/components/customers/FieldGrid';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import {
  CHANNEL_LABELS,
  type CommunicationLog,
  DIRECTION_LABELS,
} from '@/hooks/useCommunicationLogs';
import type { SaleWithRelations } from '@/hooks/useSales';
import { cn, safeFormatDate } from '@/lib/utils';
import { InfoRow } from './SaleDetailFields';

const SALE_EXTRAS = [
  'CASCO (asigurare)',
  'Garanție extinsă',
  'Anvelope iarnă',
  'Folie protecție',
  'Covorașe premium',
  'Alarmă/GPS tracker',
] as const;

interface SaleInfoTabProps {
  sale: SaleWithRelations;
  customerName: string;
  carLabel: string;
  carSpecs: string;
  latestComm: CommunicationLog | null;
  onSaveFinancingDetails: (details: Record<string, unknown>, opts?: { silent?: boolean }) => void;
  isSavingFinancingDetails: boolean;
}

export function SaleInfoTab({
  sale,
  customerName,
  carLabel,
  carSpecs,
  latestComm,
  onSaveFinancingDetails,
  isSavingFinancingDetails,
}: SaleInfoTabProps) {
  const navigate = useNavigate();
  const fmt = useCurrencyFormat();

  const financingDetails = (sale.financing_details as Record<string, unknown>) || {};
  const saleExtras = (financingDetails.sale_extras as string[]) || [];

  const isBusiness = sale.customer?.customer_type === 'business';
  const repName =
    sale.customer &&
    (sale.customer.representative_first_name || sale.customer.representative_last_name)
      ? `${sale.customer.representative_first_name || ''} ${sale.customer.representative_last_name || ''}`.trim()
      : null;

  const hasSidebar = !!sale.trade_in_car_id;

  return (
    <div className="flex flex-col gap-5">
      <div
        className={cn(
          'grid grid-cols-1 gap-3 items-start',
          hasSidebar && 'lg:grid-cols-[1fr_360px]'
        )}
      >
        {/* LEFT — single catchall card with FieldGrid sections (INV-31, INV-33) */}
        <div className="flex flex-col gap-5">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Info className="h-4 w-4 text-primary" />
                Detalii Vânzare
              </h3>
            </div>

            <div>
              <div>
                <FieldGrid
                  title="Client"
                  bare
                  collapsible
                  defaultExpanded
                  storageKey={`crm:sale_section_client:${sale.id}`}
                  fields={[
                    {
                      label: 'Nume',
                      value: sale.customer ? customerName : null,
                      href: sale.customer ? `/clienti/${sale.customer.id}` : undefined,
                      hrefTarget: '_blank',
                    },
                    {
                      label: 'Tip',
                      value: sale.customer?.customer_type
                        ? isBusiness
                          ? 'Persoană Juridică'
                          : 'Persoană Fizică'
                        : null,
                    },
                    ...(isBusiness
                      ? [
                          {
                            label: 'CUI',
                            value: sale.customer?.cui ?? null,
                            copyable: true,
                          },
                          { label: 'Reprezentant', value: repName },
                        ]
                      : [
                          {
                            label: 'CNP',
                            value: sale.customer?.cnp ?? null,
                            copyable: true,
                          },
                        ]),
                    {
                      label: 'Telefon',
                      value: sale.customer?.phone ?? null,
                      copyable: true,
                      linkType: 'phone',
                    },
                    {
                      label: 'Email',
                      value: sale.customer?.email ?? null,
                      copyable: true,
                      linkType: 'email',
                    },
                    { label: 'Oraș', value: sale.customer?.city ?? null },
                    { label: 'Județ', value: sale.customer?.county ?? null },
                  ]}
                />

                <FieldGrid
                  title="Mașină"
                  bare
                  collapsible
                  defaultExpanded
                  storageKey={`crm:sale_section_car:${sale.id}`}
                  fields={[
                    {
                      label: 'Mașină',
                      value: sale.car ? carLabel : null,
                      href: sale.car ? `/masini/${sale.car.id}` : undefined,
                      hrefTarget: '_blank',
                    },
                    { label: 'Specificații', value: carSpecs || null },
                    { label: 'VIN', value: sale.car?.vin ?? null, copyable: true },
                    {
                      label: 'Nr. Stoc',
                      value: sale.car?.stock_number ?? null,
                      copyable: true,
                    },
                    {
                      label: 'Kilometraj',
                      value:
                        sale.car?.mileage != null
                          ? `${sale.car.mileage.toLocaleString('ro-RO')} km`
                          : null,
                    },
                    {
                      label: 'Preț Listat',
                      value: sale.car?.list_price != null ? fmt(sale.car.list_price) : null,
                    },
                  ]}
                />

                <FieldGrid
                  title="Vânzare"
                  bare
                  collapsible
                  defaultExpanded
                  storageKey={`crm:sale_section_vanzare:${sale.id}`}
                  fields={[
                    { label: 'Agent', value: sale.agent?.full_name ?? null },
                    { label: 'Tip vânzare', value: sale.sale_type || 'retail' },
                    { label: 'Metodă plată', value: sale.payment_method ?? null },
                    { label: 'Finanțare', value: sale.financing_type ?? null },
                    {
                      label: 'Creat',
                      value: safeFormatDate(sale.created_at, 'dd MMM yyyy'),
                    },
                    {
                      label: 'Actualizat',
                      value:
                        sale.updated_at && sale.updated_at !== sale.created_at
                          ? safeFormatDate(sale.updated_at, 'dd MMM yyyy')
                          : null,
                    },
                  ]}
                />

                <FieldGrid
                  title="Sumar Financiar"
                  bare
                  collapsible
                  defaultExpanded
                  storageKey={`crm:sale_section_financiar:${sale.id}`}
                  fields={[
                    { label: 'Preț vânzare', value: fmt(sale.sale_price) },
                    {
                      label: 'Discount',
                      value: sale.discount_amount > 0 ? fmt(sale.discount_amount) : null,
                    },
                    { label: 'Achitat', value: fmt(sale.total_paid) },
                    {
                      label: 'Rest de plată',
                      value: fmt(sale.remaining_amount || 0),
                      valueClassName: (() => {
                        const remaining = sale.remaining_amount || 0;
                        if (remaining <= 0) return undefined;
                        const paid = sale.total_paid || 0;
                        return paid > 0
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-red-600 dark:text-red-400 font-semibold';
                      })(),
                    },
                  ]}
                />
              </div>
            </div>
          </div>

          {/* Produse adiționale moved here per user request — sub cardul de detalii */}
          <SaleExtrasCard
            extras={saleExtras}
            onToggle={(extra, checked) => {
              const next = checked ? [...saleExtras, extra] : saleExtras.filter((e) => e !== extra);
              onSaveFinancingDetails({ ...financingDetails, sale_extras: next }, { silent: true });
            }}
            isPending={isSavingFinancingDetails}
          />
        </div>

        {/* RIGHT — aux sidebar (only when trade-in exists) */}
        {hasSidebar && (
          <div className="flex flex-col gap-5">
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between mb-4 h-8">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Car className="h-4 w-4 text-primary" />
                  Trade-in
                </h3>
                {sale.trade_in_car && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => navigate(`/masini/${sale.trade_in_car_id}`)}
                    aria-label="Deschide detalii Trade-in"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
              <div className="space-y-0">
                {sale.trade_in_car && (
                  <InfoRow
                    label="Mașină"
                    value={`${sale.trade_in_car.make} ${sale.trade_in_car.model} (${sale.trade_in_car.year})`}
                  />
                )}
                <InfoRow
                  label="Valoare"
                  value={sale.trade_in_value ? fmt(sale.trade_in_value) : null}
                />
                {sale.trade_in_car?.vin && (
                  <InfoRow label="VIN" value={sale.trade_in_car.vin} mono />
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Below-grid (full-width) */}
      {sale.status === 'pierdut' && (
        <div className="rounded-xl border border-destructive/30 bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold text-destructive">Anulare</h3>
          </div>
          <InfoRow
            label="Anulat la"
            value={safeFormatDate(sale.cancelled_at, 'dd MMMM yyyy, HH:mm')}
          />
          <InfoRow label="Motiv" value={sale.cancellation_reason} />
        </div>
      )}

      {latestComm && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Phone className="h-4 w-4 text-primary" />
              Ultima comunicare
            </h3>
          </div>
          <div className="text-sm space-y-1">
            <p className="font-medium">
              {CHANNEL_LABELS[latestComm.channel]} &middot; {DIRECTION_LABELS[latestComm.direction]}
            </p>
            {latestComm.subject && (
              <p className="text-muted-foreground line-clamp-1">{latestComm.subject}</p>
            )}
            <p className="text-xs text-muted-foreground">
              {latestComm.agent?.full_name || 'Necunoscut'} &middot;{' '}
              {safeFormatDate(latestComm.created_at, 'dd MMM yyyy, HH:mm')}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

const SaleExtrasCard = ({
  extras,
  onToggle,
  isPending,
}: {
  extras: string[];
  onToggle: (extra: string, checked: boolean) => void;
  isPending: boolean;
}) => (
  <div className="rounded-xl border border-border bg-card p-5">
    <div className="flex items-center justify-between mb-4 h-8">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Package className="h-4 w-4 text-primary" />
        Produse adiționale
      </h3>
    </div>
    <div className="space-y-2.5">
      {SALE_EXTRAS.map((extra) => {
        const eid = `extra-${extra.replace(/\s+/g, '-').toLowerCase()}`;
        return (
          <label
            key={extra}
            htmlFor={eid}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <Checkbox
              id={eid}
              checked={extras.includes(extra)}
              onCheckedChange={(checked) => onToggle(extra, !!checked)}
              disabled={isPending}
            />
            <span className="text-sm group-hover:text-foreground transition-colors">{extra}</span>
          </label>
        );
      })}
      {extras.filter((e) => !SALE_EXTRAS.includes(e as (typeof SALE_EXTRAS)[number])).length >
        0 && (
        <>
          <Separator className="my-1" />
          {extras
            .filter((e) => !SALE_EXTRAS.includes(e as (typeof SALE_EXTRAS)[number]))
            .map((extra) => {
              const eid = `extra-custom-${extra.replace(/\s+/g, '-').toLowerCase()}`;
              return (
                <label
                  key={extra}
                  htmlFor={eid}
                  className="flex items-center gap-2.5 cursor-pointer group"
                >
                  <Checkbox
                    id={eid}
                    checked
                    onCheckedChange={() => onToggle(extra, false)}
                    disabled={isPending}
                  />
                  <span className="text-sm group-hover:text-foreground transition-colors">
                    {extra}
                  </span>
                </label>
              );
            })}
        </>
      )}
    </div>
  </div>
);
