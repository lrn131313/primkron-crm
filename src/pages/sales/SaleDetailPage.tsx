import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Banknote,
  Car,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  Loader2,
  Package,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AddPaymentDialog } from '@/components/sales/AddPaymentDialog';
import { FinancialBadge, SaleStatusBadge } from '@/components/sales/SaleStatusBadge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { PAYMENT_METHODS, useSalePayments } from '@/hooks/useSalePayments';
import { SALE_STATUSES, type SaleWithRelations } from '@/hooks/useSales';
import { supabase } from '@/integrations/supabase/client';

const CHECKLIST_ITEMS = [
  { key: 'pdi_done', label: 'PDI (Pre-Delivery Inspection)' },
  { key: 'detailing_done', label: 'Detailing' },
  { key: 'rca_issued', label: 'RCA emis' },
  { key: 'invoice_issued', label: 'Factură emisă' },
  { key: 'plates_done', label: 'Numere înmatriculate' },
  { key: 'handover_signed', label: 'Proces verbal semnat' },
] as const;

type ChecklistKey = (typeof CHECKLIST_ITEMS)[number]['key'];

export default function SaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [deliverConfirm, setDeliverConfirm] = useState(false);

  const {
    data: sale,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['sale', id],
    queryFn: async () => {
      if (!id) return null;
      const { data, error } = await supabase
        .from('sales')
        .select(
          `*,
          customer:customers!customer_id(id, first_name, last_name, company_name, customer_type, phone, email),
          car:cars!car_id(id, make, model, year, stock_number, vin),
          agent:profiles!fk_sale_agent(id, full_name, avatar_url)`
        )
        .eq('id', id)
        .single();
      if (error) throw error;
      return data as SaleWithRelations & {
        customer: SaleWithRelations['customer'] & { email?: string | null };
      };
    },
    enabled: !!id,
  });

  const { payments, addPayment, deletePayment } = useSalePayments(id);

  // Toggle checklist item
  const toggleChecklist = useMutation({
    mutationFn: async ({ key, value }: { key: ChecklistKey; value: boolean }) => {
      if (!id) throw new Error('Missing ID');
      const { error } = await supabase
        .from('sales')
        .update({ [key]: value })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ['sales'] });
    },
    onError: (err) => toast.error(err.message),
  });

  // Change status
  const changeStatus = useMutation({
    mutationFn: async (newStatus: string) => {
      if (!id) throw new Error('Missing ID');
      const { error } = await supabase.from('sales').update({ status: newStatus }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Status actualizat.');
      refetch();
      queryClient.invalidateQueries({ queryKey: ['sales'] });
    },
    onError: (err) => {
      toast.error(err.message || 'Nu s-a putut actualiza statusul.');
    },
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
  const isTerminal = sale.status === 'delivered' || sale.status === 'cancelled';
  const canDeliver =
    checkedCount === CHECKLIST_ITEMS.length && (sale.remaining_amount || 0) <= 0 && !isTerminal;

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
            <div className="flex gap-2 flex-wrap items-center">
              <SaleStatusBadge status={sale.status} />
              <FinancialBadge financial={financial} />
              {!isTerminal && (
                <Select
                  value={sale.status}
                  onValueChange={(v) => {
                    if (v === 'delivered') {
                      setDeliverConfirm(true);
                    } else {
                      changeStatus.mutate(v);
                    }
                  }}
                >
                  <SelectTrigger className="h-8 w-[140px] text-xs">
                    <SelectValue placeholder="Schimbă status" />
                  </SelectTrigger>
                  <SelectContent>
                    {SALE_STATUSES.filter((s) => s.value !== 'delivered').map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>

          {/* KPI grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6">
            <KpiBox label="Preț (RON)" value={sale.sale_price.toLocaleString('ro-RO')} />
            <KpiBox label="Discount" value={sale.discount_amount.toLocaleString('ro-RO')} />
            <KpiBox label="Achitat" value={sale.total_paid.toLocaleString('ro-RO')} />
            <KpiBox
              label="Rest de plată"
              value={(sale.remaining_amount || 0).toLocaleString('ro-RO')}
              className={(sale.remaining_amount || 0) > 0 ? 'text-red-600' : 'text-green-600'}
            />
            <KpiBox label="Pregătire" value={`${progress}%`} />
          </div>
        </CardContent>
      </Card>

      {/* Content grid */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Checklist - interactive */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Package className="h-4 w-4" />
                Checklist ({checkedCount}/{CHECKLIST_ITEMS.length})
              </CardTitle>
              {canDeliver && (
                <Button
                  size="sm"
                  className="gap-1.5 bg-green-600 hover:bg-green-700"
                  onClick={() => setDeliverConfirm(true)}
                >
                  <Truck className="h-4 w-4" />
                  Marchează livrat
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="h-2 rounded-full bg-muted overflow-hidden mb-4">
              <div
                className="h-full bg-green-500 rounded-full transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            {CHECKLIST_ITEMS.map((item) => {
              const done = sale[item.key as keyof typeof sale] === true;
              return (
                <label
                  key={item.key}
                  className="flex items-center justify-between py-1.5 px-1 rounded-md hover:bg-muted/50 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-sm">
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
                    ) : (
                      <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                    )}
                    <span className={done ? '' : 'text-muted-foreground'}>{item.label}</span>
                  </div>
                  <Switch
                    checked={done}
                    disabled={isTerminal || toggleChecklist.isPending}
                    onCheckedChange={(checked) =>
                      toggleChecklist.mutate({ key: item.key, value: checked })
                    }
                  />
                </label>
              );
            })}
          </CardContent>
        </Card>

        {/* Payments */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Banknote className="h-4 w-4" />
                Plăți ({payments.length})
              </CardTitle>
              {!isTerminal && (
                <AddPaymentDialog
                  addPayment={addPayment}
                  remainingAmount={sale.remaining_amount || 0}
                />
              )}
            </div>
          </CardHeader>
          <CardContent>
            {payments.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Nicio plată înregistrată.
              </p>
            ) : (
              <div className="space-y-2">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-medium ${p.type === 'refund' ? 'text-red-600' : ''}`}
                        >
                          {p.type === 'refund' ? '-' : '+'}
                          {p.amount.toLocaleString('ro-RO')} RON
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {PAYMENT_METHODS.find((m) => m.value === p.payment_method)?.label ||
                            p.payment_method}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(p.payment_date).toLocaleDateString('ro-RO')}
                        {p.receipt_number && ` · ${p.receipt_number}`}
                      </div>
                    </div>
                    {!isTerminal && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => deletePayment.mutate(p.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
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

        {/* Timeline */}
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

      {/* Delivery confirmation dialog */}
      <AlertDialog open={deliverConfirm} onOpenChange={setDeliverConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare livrare</AlertDialogTitle>
            <AlertDialogDescription>
              Marchezi această vânzare ca livrată? Verifică că toate condițiile sunt îndeplinite
              (checklist complet, plata integrală). Această acțiune este validată de baza de date.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-green-600 hover:bg-green-700"
              disabled={changeStatus.isPending}
              onClick={(e) => {
                e.preventDefault();
                changeStatus.mutate('delivered', {
                  onSuccess: () => setDeliverConfirm(false),
                  onError: () => setDeliverConfirm(false),
                });
              }}
            >
              {changeStatus.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmă livrarea
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function KpiBox({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
      <div className={`text-lg font-bold ${className || ''}`}>{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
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
