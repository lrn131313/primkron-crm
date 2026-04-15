import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertCircle, ExternalLink, FileText, StickyNote, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { type FieldDef, FieldGrid } from '@/components/customers/FieldGrid';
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

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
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

function getOrderFields(order: ServiceOrderWithRelations): FieldDef[] {
  return [
    { label: 'Dată recepție', value: safeFormat(order.reception_date, 'dd MMMM yyyy, HH:mm') },
    {
      label: 'Estimare finalizare',
      value: safeFormat(order.estimated_completion, 'dd MMMM yyyy'),
    },
    {
      label: 'Finalizat la',
      value: safeFormat(order.completed_at, 'dd MMMM yyyy, HH:mm'),
    },
    {
      label: 'Prioritate',
      value: SERVICE_PRIORITIES.find((p) => p.value === order.priority)?.label || order.priority,
    },
    { label: 'Mecanic / Service', value: order.mechanic_text || null },
    { label: 'Monedă', value: order.currency || 'RON' },
    {
      label: 'Curs',
      value: order.exchange_rate && order.exchange_rate > 0 ? order.exchange_rate.toString() : null,
    },
  ];
}

function getCarFields(order: ServiceOrderWithRelations): FieldDef[] {
  if (!order.car) return [];
  const specs = [
    order.car.engine,
    order.car.horsepower ? `${order.car.horsepower} CP` : null,
    transmissionLabel(order.car.transmission),
    fuelLabel(order.car.fuel_type),
  ]
    .filter(Boolean)
    .join(' · ');

  return [
    {
      label: 'Model',
      value: `${order.car.make} ${order.car.model}${order.car.year ? ` (${order.car.year})` : ''}`,
    },
    { label: 'Specificații', value: specs || null },
    { label: 'VIN', value: order.car.vin, copyable: true },
    { label: 'Stoc', value: order.car.stock_number },
    { label: 'Nr. înmatriculare', value: order.car.registration_number, copyable: true },
    {
      label: 'Km la recepție',
      value:
        order.km_at_reception != null
          ? `${order.km_at_reception.toLocaleString('ro-RO')} km`
          : null,
    },
    {
      label: 'Km curenți',
      value:
        order.car.mileage != null && !order.km_at_reception
          ? `${order.car.mileage.toLocaleString('ro-RO')} km`
          : null,
    },
    {
      label: 'Preț listă',
      value:
        order.car.list_price != null ? `${order.car.list_price.toLocaleString('ro-RO')} €` : null,
    },
  ];
}

function getFinancialFields(
  order: ServiceOrderWithRelations,
  itemCount: number,
  partCount: number,
  computedTotal: number
): FieldDef[] {
  return [
    {
      label: `Manoperă (${itemCount} lucrări)`,
      value: formatCurrency(order.labor_total || 0),
    },
    {
      label: `Piese (${partCount} piese)`,
      value: formatCurrency(order.parts_total || 0),
    },
    { label: 'Total', value: formatCurrency(computedTotal || 0) },
  ];
}

function getClientFields(
  order: ServiceOrderWithRelations,
  customerName: string | null
): FieldDef[] {
  if (!order.customer) return [];
  return [
    { label: 'Nume', value: customerName },
    {
      label: 'Tip',
      value: order.customer.customer_type === 'business' ? 'Persoană juridică' : 'Persoană fizică',
    },
    { label: 'Telefon', value: order.customer.phone, copyable: true, linkType: 'phone' },
  ];
}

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
  carLabel: _carLabel,
}: ServiceInfoDetailTabProps) {
  const navigate = useNavigate();
  const { data: incidentLink } = useServiceTestDriveIncident(order.id);

  return (
    <div className="flex flex-col gap-5">
      {/* Test drive incident banner — shown above the main card when applicable */}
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

      {/* Main "Date comandă" card — mirrors Customer CustomerIdentityCard structure */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Date comandă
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

        <FieldGrid
          title="Detalii comandă"
          collapsible
          bare
          defaultExpanded
          storageKey={`crm:section_service_order:${order.id}`}
          fields={getOrderFields(order)}
        />

        {order.car && (
          <FieldGrid
            title="Mașină"
            collapsible
            bare
            defaultExpanded
            storageKey={`crm:section_service_car:${order.id}`}
            fields={getCarFields(order)}
          />
        )}

        <FieldGrid
          title="Sumar financiar"
          collapsible
          bare
          defaultExpanded
          storageKey={`crm:section_service_financial:${order.id}`}
          fields={getFinancialFields(order, itemCount, partCount, computedTotal)}
        />

        {order.customer && incidentLink && (
          <FieldGrid
            title="Client"
            collapsible
            bare
            defaultExpanded
            storageKey={`crm:section_service_client:${order.id}`}
            fields={getClientFields(order, customerName)}
          />
        )}

        {order.internal_notes && (
          <>
            <Separator className="my-3" />
            <div className="flex items-start gap-2 px-3.5">
              <StickyNote className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground mb-0.5">Note interne</p>
                <p className="text-sm whitespace-pre-line break-words">{order.internal_notes}</p>
              </div>
            </div>
          </>
        )}

        {/* Link to client detail — shown only when order has a customer_id (non-incident orders too) */}
        {order.customer && !incidentLink && (
          <>
            <Separator className="my-3" />
            <div className="flex items-center justify-between px-3.5">
              <div className="flex items-center gap-2 text-sm">
                <UserIcon className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Client:</span>
                <span className="font-medium">{customerName}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                onClick={() => order.customer_id && navigate(`/clienti/${order.customer_id}`)}
              >
                Vezi client
                <ExternalLink className="h-3 w-3 ml-1" />
              </Button>
            </div>
          </>
        )}
      </div>

      {/* Dates line at the very bottom */}
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span>Adăugat: {safeFormat(order.created_at, 'dd MMM yyyy')}</span>
        {order.updated_at && order.updated_at !== order.created_at && (
          <span>Ultima modificare: {safeFormat(order.updated_at, 'dd MMM yyyy')}</span>
        )}
      </div>
    </div>
  );
}
