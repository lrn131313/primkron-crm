import {
  Banknote,
  Building2,
  Car,
  CreditCard,
  ExternalLink,
  Gauge,
  Hash,
  Info,
  Mail,
  MapPin,
  Package,
  Phone,
  User as UserIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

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
import { CopyField, InfoRow, VinCopyField } from './SaleDetailFields';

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
  onSaveFinancingDetails: (details: Record<string, unknown>) => void;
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

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
        <div className="flex flex-col gap-5">
          {/* LEFT — main entity context */}
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                {sale.customer?.customer_type === 'business' ? (
                  <Building2 className="h-4 w-4 text-primary" />
                ) : (
                  <UserIcon className="h-4 w-4 text-primary" />
                )}
                Client
              </h3>
              {sale.customer && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => navigate(`/clienti/${sale.customer?.id}`)}
                  aria-label="Deschide profil client"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm">{customerName}</span>
              </div>
              {sale.customer?.customer_type === 'business' &&
                (sale.customer.representative_first_name ||
                  sale.customer.representative_last_name) && (
                  <p className="text-sm text-muted-foreground">
                    Repr:{' '}
                    {`${sale.customer.representative_first_name || ''} ${sale.customer.representative_last_name || ''}`.trim()}
                  </p>
                )}
              {sale.customer?.customer_type === 'business' &&
                (sale.customer.representative_id_series ||
                  sale.customer.representative_id_number) && (
                  <p className="text-sm text-muted-foreground font-mono">
                    CI Repr: seria {sale.customer.representative_id_series || '—'} nr.{' '}
                    {sale.customer.representative_id_number || '—'}
                  </p>
                )}
              {(sale.customer?.cnp || sale.customer?.cui) && (
                <CopyField
                  label={sale.customer.customer_type === 'business' ? 'CUI' : 'CNP'}
                  value={
                    sale.customer.customer_type === 'business'
                      ? sale.customer.cui || ''
                      : sale.customer.cnp || ''
                  }
                />
              )}
              {sale.customer?.phone && (
                <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 shrink-0" />
                  <a href={`tel:${sale.customer.phone}`} className="hover:underline">
                    {sale.customer.phone}
                  </a>
                </p>
              )}
              {sale.customer?.email && (
                <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <a href={`mailto:${sale.customer.email}`} className="hover:underline truncate">
                    {sale.customer.email}
                  </a>
                </p>
              )}
              {sale.customer?.city && (
                <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  {sale.customer.city}
                  {sale.customer?.county ? `, ${sale.customer.county}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Car className="h-4 w-4 text-primary" />
                Mașină
              </h3>
              {sale.car && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => navigate(`/masini/${sale.car?.id}`)}
                  aria-label="Deschide detalii mașină"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-start gap-3">
                {sale.car?.primary_image_url ? (
                  <img
                    src={sale.car.primary_image_url}
                    alt={carLabel}
                    className="w-16 h-12 rounded-md object-cover shrink-0 border"
                  />
                ) : (
                  <div className="w-16 h-12 rounded-md bg-muted flex items-center justify-center shrink-0 border">
                    <Car className="h-5 w-5 text-muted-foreground" />
                  </div>
                )}
                <div className="min-w-0">
                  <span className="font-semibold text-sm">{carLabel}</span>
                  {carSpecs && <p className="text-xs text-muted-foreground mt-0.5">{carSpecs}</p>}
                </div>
              </div>
              <div className="space-y-1.5 pt-1">
                {sale.car?.stock_number && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <Hash className="h-3.5 w-3.5 shrink-0" /> Stoc: {sale.car.stock_number}
                  </p>
                )}
                {sale.car?.vin && <VinCopyField vin={sale.car.vin} />}
                {sale.car?.mileage != null && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <Gauge className="h-3.5 w-3.5 shrink-0" />{' '}
                    {sale.car.mileage.toLocaleString('ro-RO')} km
                  </p>
                )}
                {sale.car?.list_price != null && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5 shrink-0" /> {fmt(sale.car.list_price)}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Info className="h-4 w-4 text-primary" />
                Detalii Vânzare
              </h3>
            </div>
            <div className="space-y-0">
              <InfoRow label="Agent" value={sale.agent?.full_name} />
              <InfoRow label="Metodă plată" value={sale.payment_method || '—'} />
              <InfoRow label="Tip vânzare" value={sale.sale_type || 'retail'} />
              <InfoRow label="Finanțare" value={sale.financing_type || null} />
              <InfoRow label="Creat" value={safeFormatDate(sale.created_at, 'dd MMM yyyy')} />
              {sale.updated_at && sale.updated_at !== sale.created_at && (
                <InfoRow
                  label="Actualizat"
                  value={safeFormatDate(sale.updated_at, 'dd MMM yyyy')}
                />
              )}
            </div>
          </div>
        </div>

        {/* RIGHT — financial sidebar */}
        <div className="flex flex-col gap-5">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Banknote className="h-4 w-4 text-primary" />
                Sumar Financiar
              </h3>
            </div>
            <div className="space-y-0">
              <InfoRow label="Preț vânzare" value={fmt(sale.sale_price)} />
              <InfoRow
                label="Discount"
                value={sale.discount_amount > 0 ? fmt(sale.discount_amount) : null}
              />
              <InfoRow label="Achitat" value={fmt(sale.total_paid)} />
              <Separator className="my-1" />
              <div className="flex items-start justify-between py-1.5">
                <span className="text-sm text-muted-foreground shrink-0">Rest de plată</span>
                <span
                  className={cn(
                    'text-sm font-medium',
                    (sale.remaining_amount || 0) > 0 ? 'text-red-600' : 'text-green-600'
                  )}
                >
                  {fmt(sale.remaining_amount || 0)}
                </span>
              </div>
            </div>
          </div>

          <SaleExtrasCard
            extras={saleExtras}
            onToggle={(extra, checked) => {
              const next = checked ? [...saleExtras, extra] : saleExtras.filter((e) => e !== extra);
              onSaveFinancingDetails({ ...financingDetails, sale_extras: next });
            }}
            isPending={isSavingFinancingDetails}
          />

          {sale.trade_in_car_id && (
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
          )}
        </div>
      </div>

      {/* Below-grid (full-width) */}
      {sale.status === 'cancelled' && (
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
