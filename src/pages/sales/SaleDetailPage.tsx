import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Banknote,
  Car,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  Package,
  User,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { FinancialBadge, SaleStatusBadge } from '@/components/sales/SaleStatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { SaleWithRelations } from '@/hooks/useSales';
import { supabase } from '@/integrations/supabase/client';

const CHECKLIST_ITEMS = [
  { key: 'pdi_done', label: 'PDI (Pre-Delivery Inspection)' },
  { key: 'detailing_done', label: 'Detailing' },
  { key: 'rca_issued', label: 'RCA emis' },
  { key: 'invoice_issued', label: 'Factură emisă' },
  { key: 'plates_done', label: 'Numere înmatriculate' },
  { key: 'handover_signed', label: 'Proces verbal semnat' },
] as const;

export default function SaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: sale, isLoading } = useQuery({
    queryKey: ['sale', id],
    queryFn: async () => {
      if (!id) return null;
      const { data, error } = await supabase
        .from('sales')
        .select(`
          *,
          customer:customers!customer_id(id, first_name, last_name, company_name, customer_type, phone, email),
          car:cars!car_id(id, make, model, year, stock_number, vin),
          agent:profiles!fk_sale_agent(id, full_name, avatar_url)
        `)
        .eq('id', id)
        .single();
      if (error) throw error;
      return data as SaleWithRelations & {
        customer: SaleWithRelations['customer'] & { email?: string | null };
      };
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!sale) {
    return (
      <div className="p-8 text-center">
        <p className="text-destructive">Vânzarea nu a fost găsită.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/sales')}>
          Înapoi la vânzări
        </Button>
      </div>
    );
  }

  const financial = (sale.substatus as Record<string, string>)?.financial || 'unpaid';
  const customerName = sale.customer
    ? sale.customer.customer_type === 'business'
      ? sale.customer.company_name
      : `${sale.customer.first_name || ''} ${sale.customer.last_name || ''}`.trim()
    : '—';
  const carLabel = sale.car ? `${sale.car.make} ${sale.car.model} ${sale.car.year || ''}` : '—';
  const checkedCount = CHECKLIST_ITEMS.filter(
    (item) => sale[item.key as keyof typeof sale] === true
  ).length;
  const progress = Math.round((checkedCount / CHECKLIST_ITEMS.length) * 100);

  return (
    <div className="space-y-6">
      {/* Back */}
      <Button variant="ghost" size="sm" className="gap-2" onClick={() => navigate('/sales')}>
        <ArrowLeft className="h-4 w-4" />
        Înapoi
      </Button>

      {/* Header */}
      <Card>
        <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold">{customerName}</h1>
              <p className="text-sm text-muted-foreground">{carLabel}</p>
              {sale.car?.stock_number && (
                <p className="text-xs text-muted-foreground">Nr. stoc: {sale.car.stock_number}</p>
              )}
            </div>
            <div className="flex gap-2 flex-wrap">
              <SaleStatusBadge status={sale.status} />
              <FinancialBadge financial={financial} />
            </div>
          </div>

          {/* KPI grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6">
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <div className="text-lg font-bold">{sale.sale_price.toLocaleString('ro-RO')}</div>
              <div className="text-xs text-muted-foreground">Preț (RON)</div>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <div className="text-lg font-bold">
                {sale.discount_amount.toLocaleString('ro-RO')}
              </div>
              <div className="text-xs text-muted-foreground">Discount</div>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <div className="text-lg font-bold">{sale.total_paid.toLocaleString('ro-RO')}</div>
              <div className="text-xs text-muted-foreground">Achitat</div>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <div
                className={`text-lg font-bold ${(sale.remaining_amount || 0) > 0 ? 'text-red-600' : 'text-green-600'}`}
              >
                {(sale.remaining_amount || 0).toLocaleString('ro-RO')}
              </div>
              <div className="text-xs text-muted-foreground">Rest de plată</div>
            </div>
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
              <div className="text-lg font-bold">{progress}%</div>
              <div className="text-xs text-muted-foreground">Pregătire</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Content grid */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Checklist */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Package className="h-4 w-4" />
              Checklist pre-livrare ({checkedCount}/{CHECKLIST_ITEMS.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {/* Progress bar */}
            <div className="h-2 rounded-full bg-muted overflow-hidden mb-4">
              <div
                className="h-full bg-green-500 rounded-full transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            {CHECKLIST_ITEMS.map((item) => {
              const done = sale[item.key as keyof typeof sale] === true;
              return (
                <div key={item.key} className="flex items-center gap-2 text-sm">
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                  <span className={done ? '' : 'text-muted-foreground'}>{item.label}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Info */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Informații
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <InfoRow icon={User} label="Client" value={customerName} />
            <InfoRow icon={Car} label="Mașină" value={carLabel} />
            {sale.car?.vin && <InfoRow label="VIN" value={sale.car.vin} />}
            <InfoRow label="Agent" value={sale.agent?.full_name || '—'} />
            <InfoRow icon={Banknote} label="Metodă plată" value={sale.payment_method || '—'} />
            <InfoRow label="Tip vânzare" value={sale.sale_type || 'retail'} />
            {sale.estimated_delivery_date && (
              <InfoRow
                icon={Clock}
                label="Livrare estimată"
                value={new Date(sale.estimated_delivery_date).toLocaleDateString('ro-RO')}
              />
            )}
            {sale.actual_delivery_date && (
              <InfoRow
                label="Livrat la"
                value={new Date(sale.actual_delivery_date).toLocaleDateString('ro-RO')}
              />
            )}
            {sale.notes && (
              <div className="pt-2 border-t">
                <div className="text-xs text-muted-foreground mb-1">Note</div>
                <p className="text-sm">{sale.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Livrare */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Livrare</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <InfoRow
              label="Tip livrare"
              value={
                sale.delivery_type === 'home_delivery'
                  ? 'La domiciliu'
                  : sale.delivery_type === 'transport'
                    ? 'Transport'
                    : 'La sediu'
              }
            />
            {sale.delivery_address && <InfoRow label="Adresă" value={sale.delivery_address} />}
            {sale.delivery_notes && <InfoRow label="Note livrare" value={sale.delivery_notes} />}
          </CardContent>
        </Card>

        {/* Timestamps */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Timeline</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <InfoRow
              label="Creat"
              value={new Date(sale.created_at).toLocaleDateString('ro-RO', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            />
            {sale.contract_signed_at && (
              <InfoRow
                label="Contract semnat"
                value={new Date(sale.contract_signed_at).toLocaleDateString('ro-RO')}
              />
            )}
            {sale.first_payment_at && (
              <InfoRow
                label="Prima plată"
                value={new Date(sale.first_payment_at).toLocaleDateString('ro-RO')}
              />
            )}
            {sale.fully_paid_at && (
              <InfoRow
                label="Plată integrală"
                value={new Date(sale.fully_paid_at).toLocaleDateString('ro-RO')}
              />
            )}
            {sale.cancelled_at && (
              <>
                <InfoRow
                  label="Anulat la"
                  value={new Date(sale.cancelled_at).toLocaleDateString('ro-RO')}
                />
                {sale.cancellation_reason && (
                  <InfoRow label="Motiv anulare" value={sale.cancellation_reason} />
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2">
      {Icon && <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />}
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="truncate">{value}</div>
      </div>
    </div>
  );
}
