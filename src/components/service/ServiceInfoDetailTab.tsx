import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertCircle,
  Banknote,
  Car,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Gauge,
  Hash,
  Phone,
  ShieldCheck,
  StickyNote,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { SERVICE_PRIORITIES, type ServiceOrderWithRelations } from '@/hooks/useServiceOrders';
import { useServiceTestDriveIncident } from '@/hooks/useServiceTestDriveIncident';

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

const formatCurrency = (value: number, currency: string = 'RON') =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const transmissionLabel = (t: string | null) => {
  if (!t) return null;
  if (t.toLowerCase().includes('auto')) return 'Automată';
  if (t.toLowerCase().includes('manual')) return 'Manuală';
  return t;
};

const fuelLabel = (f: string | null) => {
  if (!f) return null;
  const map: Record<string, string> = {
    diesel: 'Diesel',
    petrol: 'Benzină',
    gasoline: 'Benzină',
    electric: 'Electric',
    hybrid: 'Hibrid',
    'plug-in hybrid': 'Plug-in Hibrid',
    lpg: 'GPL',
    cng: 'CNG',
  };
  return map[f.toLowerCase()] || f;
};

interface ServiceInfoDetailTabProps {
  order: ServiceOrderWithRelations;
  itemCount: number;
  partCount: number;
  computedTotal: number;
  customerName: string | null;
  carLabel: string | null;
}

export function ServiceInfoDetailTab({
  order,
  itemCount,
  partCount,
  computedTotal,
  customerName,
  carLabel,
}: ServiceInfoDetailTabProps) {
  const navigate = useNavigate();
  const { data: incidentLink } = useServiceTestDriveIncident(order.id);
  const displayCarLabel = carLabel ?? EMPTY;

  const carSpecs = order.car
    ? [
        order.car.engine,
        order.car.horsepower ? `${order.car.horsepower} CP` : null,
        transmissionLabel(order.car.transmission),
        fuelLabel(order.car.fuel_type),
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  const subtitleHasContent = (customerName && incidentLink) || order.mechanic_text;

  return (
    <div className="flex flex-col gap-5">
      {/* Subtitle (customer + mechanic) — rendered only when there is content so it
          doesn't leave a phantom 20px gap between KPI and the cards below */}
      {subtitleHasContent && (
        <div className="flex flex-col gap-1 text-sm text-muted-foreground">
          {customerName && incidentLink && (
            <button
              type="button"
              className="flex items-center gap-1.5 hover:text-foreground transition-colors text-left"
              onClick={() => order.customer_id && navigate(`/clienti/${order.customer_id}`)}
            >
              <UserIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="hover:underline">{customerName}</span>
              {order.customer?.phone && <span className="text-xs">({order.customer.phone})</span>}
            </button>
          )}
          {order.mechanic_text && (
            <span className="flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5 shrink-0" />
              {order.mechanic_text}
            </span>
          )}
        </div>
      )}

      {/* Test drive incident banner */}
      {incidentLink && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">Generat din incident test drive</p>
              <p className="text-xs mt-0.5 text-amber-700 dark:text-amber-400">
                {incidentLink.incident.description}
              </p>
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 mt-1 text-amber-800 dark:text-amber-300"
                onClick={() => navigate(`/test-drive/${incidentLink.incident.test_drive_id}`)}
              >
                Vezi test drive
                <ExternalLink className="h-3 w-3 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Main content 1fr + 360px sidebar — mirrors Customer InfoTab §2.2 */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
        {/* LEFT — main content */}
        <div className="flex flex-col gap-5">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                Detalii Comandă
              </h3>
            </div>
            <div className="space-y-0">
              <DetailRow
                label="Dată recepție"
                value={safeFormat(order.reception_date, 'dd MMMM yyyy, HH:mm')}
              />
              <DetailRow
                label="Estimare finalizare"
                value={safeFormat(order.estimated_completion, 'dd MMMM yyyy')}
              />
              <DetailRow
                label="Finalizat la"
                value={safeFormat(order.completed_at, 'dd MMMM yyyy, HH:mm')}
              />
              <Separator className="my-2" />
              <DetailRow
                label="Prioritate"
                value={
                  SERVICE_PRIORITIES.find((p) => p.value === order.priority)?.label ||
                  order.priority
                }
              />
              <DetailRow label="Mecanic / Service" value={order.mechanic_text || EMPTY} />
              <DetailRow label="Monedă" value={order.currency || 'RON'} />
              {order.exchange_rate && order.exchange_rate > 0 && (
                <DetailRow label="Curs" value={order.exchange_rate.toString()} />
              )}
              {order.internal_notes && (
                <>
                  <Separator className="my-2" />
                  <div className="flex items-start gap-2 py-1.5">
                    <StickyNote className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-muted-foreground mb-0.5">
                        Note interne
                      </p>
                      <p className="text-sm whitespace-pre-line break-words">
                        {order.internal_notes}
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Banknote className="h-4 w-4 text-primary" />
                Sumar Financiar
              </h3>
            </div>
            <div className="space-y-0">
              <div className="flex justify-between text-sm py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
                <span className="text-muted-foreground">Manoperă ({itemCount} lucrări)</span>
                <span className="font-medium">{formatCurrency(order.labor_total || 0)}</span>
              </div>
              <div className="flex justify-between text-sm py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
                <span className="text-muted-foreground">Piese ({partCount} piese)</span>
                <span className="font-medium">{formatCurrency(order.parts_total || 0)}</span>
              </div>
              <Separator className="my-1" />
              <div className="flex justify-between text-base font-bold py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
                <span>Total</span>
                <span>{formatCurrency(computedTotal || 0)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR — Mașină + conditional Client */}
        <div className="flex flex-col gap-5">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Car className="h-4 w-4 text-primary" />
                Mașină
              </h3>
              {order.car && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => window.open(`/masini/${order.car?.id}`, '_blank')}
                  aria-label="Deschide detalii mașină"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-start gap-3">
                {order.car?.primary_image_url ? (
                  <img
                    src={order.car.primary_image_url}
                    alt={displayCarLabel}
                    className="w-16 h-12 rounded-md object-cover shrink-0 border"
                  />
                ) : (
                  <div className="w-16 h-12 rounded-md bg-muted flex items-center justify-center shrink-0 border">
                    <Car className="h-5 w-5 text-muted-foreground" />
                  </div>
                )}
                <div className="min-w-0">
                  <a
                    href={`/masini/${order.car?.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-sm hover:underline"
                  >
                    {displayCarLabel}
                  </a>
                  {carSpecs && <p className="text-xs text-muted-foreground mt-0.5">{carSpecs}</p>}
                </div>
              </div>
              <div className="space-y-1.5 pt-1">
                {order.car?.stock_number && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <Hash className="h-3.5 w-3.5 shrink-0" /> Stoc: {order.car.stock_number}
                  </p>
                )}
                {order.car?.vin && <VinCopyField vin={order.car.vin} />}
                {order.car?.registration_number && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 shrink-0" /> {order.car.registration_number}
                  </p>
                )}
                {order.km_at_reception != null && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <Gauge className="h-3.5 w-3.5 shrink-0" />{' '}
                    {order.km_at_reception.toLocaleString('ro-RO')} km la recepție
                  </p>
                )}
                {order.car?.mileage != null && !order.km_at_reception && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <Gauge className="h-3.5 w-3.5 shrink-0" />{' '}
                    {order.car.mileage.toLocaleString('ro-RO')} km
                  </p>
                )}
                {order.car?.list_price != null && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5 shrink-0" />{' '}
                    {order.car.list_price.toLocaleString('ro-RO')} €
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Customer card — shown only when the service order is linked to a test-drive incident */}
          {order.customer && incidentLink && (
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between mb-4 h-8">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <UserIcon className="h-4 w-4 text-primary" />
                  Client
                </h3>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => navigate(`/clienti/${order.customer?.id}`)}
                  aria-label="Deschide detalii client"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold text-sm">{customerName}</p>
                {order.customer.phone && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Phone className="h-3 w-3 shrink-0" />
                    <a href={`tel:${order.customer.phone}`} className="hover:underline">
                      {order.customer.phone}
                    </a>
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Dates */}
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span>Adăugat: {safeFormat(order.created_at, 'dd MMM yyyy')}</span>
        {order.updated_at && order.updated_at !== order.created_at && (
          <span>Ultima modificare: {safeFormat(order.updated_at, 'dd MMM yyyy')}</span>
        )}
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-center justify-between py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right max-w-[60%]">{value || EMPTY}</span>
    </div>
  );
}

function VinCopyField({ vin }: { vin: string }) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();
  return (
    <button
      type="button"
      className="text-sm text-muted-foreground inline-flex items-center gap-1.5 font-mono cursor-pointer rounded-md hover:bg-muted/50 transition-colors"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(vin);
          setCopied(true);
          toast.success('VIN copiat');
          clearTimeout(timeoutRef.current);
          timeoutRef.current = setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error('Nu s-a putut copia VIN-ul');
        }
      }}
    >
      <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> {vin}
      {copied ? (
        <Check className="h-3.5 w-3.5 text-green-600 ml-1" />
      ) : (
        <Copy className="h-3.5 w-3.5 ml-1 hover:text-foreground" />
      )}
    </button>
  );
}
