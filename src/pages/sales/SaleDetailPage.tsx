import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isPast } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  ArrowLeft,
  Banknote,
  Building2,
  Calendar,
  Car,
  CarFront,
  CheckCircle2,
  Circle,
  ClipboardList,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  FileOutput,
  FileText,
  Flag,
  Gauge,
  Hash,
  History,
  ListTodo,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  Printer,
  Receipt,
  Save,
  ShieldCheck,
  Tag,
  Trash2,
  Truck,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import { LogCommunicationDialog } from '@/components/customers/CustomerCommunicationTab';
import { CustomerTypeBadge } from '@/components/customers/CustomerTypeBadge';
import { LeadStatusBadge } from '@/components/customers/LeadStatusBadge';
import { AddPaymentDialog } from '@/components/sales/AddPaymentDialog';
import { EtransportCard } from '@/components/sales/EtransportCard';
import {
  PaymentActionButtons,
  PaymentViewEditDialog,
} from '@/components/sales/PaymentViewEditDialog';
import { FinancialBadge, SaleStatusBadge } from '@/components/sales/SaleStatusBadge';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { TaskViewDialog } from '@/components/tasks/TaskViewDialog';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ErrorCard } from '@/components/ui/error-card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/useAuth';
import {
  CHANNEL_LABELS,
  DIRECTION_LABELS,
  useCommunicationLogs,
} from '@/hooks/useCommunicationLogs';
import { CONTRACT_STATUSES, getContractTypeInfo } from '@/hooks/useContracts';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { PAYMENT_METHODS, useSalePayments } from '@/hooks/useSalePayments';
import { useSalePdfGenerator } from '@/hooks/useSalePdfGenerator';
import { SALE_STATUSES, type SaleWithRelations } from '@/hooks/useSales';
import { TASK_PRIORITIES, TASK_TYPES, type TaskWithRelations, useTasks } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { translateDbError } from '@/lib/translateDbError';
import { cn, safeFormatDate } from '@/lib/utils';

const CHECKLIST_ITEMS = [
  { key: 'pdi_done', label: 'PDI (Pre-Delivery Inspection)' },
  { key: 'detailing_done', label: 'Detailing' },
  { key: 'rca_issued', label: 'RCA emis' },
  { key: 'invoice_issued', label: 'Factură emisă' },
  { key: 'plates_done', label: 'Numere înmatriculate' },
  { key: 'handover_signed', label: 'Proces verbal semnat' },
] as const;

type ChecklistKey = (typeof CHECKLIST_ITEMS)[number]['key'];

const SALE_EXTRAS = [
  'CASCO (asigurare)',
  'Garanție extinsă',
  'Anvelope iarnă',
  'Folie protecție',
  'Covorașe premium',
  'Alarmă/GPS tracker',
] as const;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function SaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  // Guard: /sales/new or other non-UUID ids
  if (id && !UUID_REGEX.test(id)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <p className="text-muted-foreground">
          Pagina de creare deal nou va fi disponibilă în curând.
        </p>
        <button
          type="button"
          className="text-sm text-primary hover:underline"
          onClick={() => navigate(-1)}
        >
          ← Înapoi
        </button>
      </div>
    );
  }
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const [deliverConfirm, setDeliverConfirm] = useState(false);
  const [paymentDialog, setPaymentDialog] = useState<{
    payment: any;
    mode: 'view' | 'edit';
  } | null>(null);
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [viewTask, setViewTask] = useState<TaskWithRelations | null>(null);
  const [isCommDialogOpen, setIsCommDialogOpen] = useState(false);

  const validTabs = ['sumar', 'plati', 'checklist', 'taskuri', 'livrare', 'timeline'];
  const hashTab = location.hash.replace('#', '');
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const resolvedHash = hashTab === 'timeline' && isDesktop ? 'sumar' : hashTab;
  const activeTab = validTabs.includes(resolvedHash) ? resolvedHash : 'sumar';
  const changeTab = (val: string) => navigate(`#${val}`, { replace: true });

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
          customer:customers!customer_id(id, first_name, last_name, company_name, customer_type, phone, email, cnp, cui, representative_cnp, representative_id_series, representative_id_number, representative_first_name, representative_last_name, city, county, lead_status),
          car:cars!car_id(id, make, model, year, stock_number, vin, status, vehicle_condition, horsepower, fuel_type, transmission, mileage, list_price, primary_image_url),
          agent:profiles!fk_sale_agent(id, full_name, avatar_url),
          trade_in_car:cars!fk_sale_trade_in_car(id, make, model, year, vin, stock_number, status)`
        )
        .eq('id', id)
        .single();
      if (error) throw error;
      return data as SaleWithRelations;
    },
    enabled: !!id,
  });

  const { payments, addPayment, deletePayment } = useSalePayments(id);
  const generateProcesVerbal = useSalePdfGenerator();
  const { logs: commLogs } = useCommunicationLogs(sale?.customer?.id ?? null);
  const latestComm = commLogs[0] ?? null;
  const { addTask, updateTask } = useTasks();

  const { data: saleTasks = [] } = useQuery({
    queryKey: ['sale-tasks', id],
    queryFn: async () => {
      if (!id) return [];
      const { data, error } = await supabase
        .from('tasks')
        .select('*, assigned_user:profiles!assigned_to(full_name)')
        .eq('related_sale_id', id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!id && activeTab === 'taskuri',
  });

  const { data: saleServiceOrders = [] } = useQuery({
    queryKey: ['sale-service-orders', sale?.car?.id],
    queryFn: async () => {
      if (!sale?.car?.id) return [];
      const { data, error } = await supabase
        .from('service_orders')
        .select('id, order_number, status, total_amount, currency, reception_date')
        .eq('car_id', sale.car.id)
        .eq('dealership_id', profile?.dealership_id)
        .order('reception_date', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!sale?.car?.id,
  });

  const { data: saleTestDrives = [] } = useQuery({
    queryKey: ['sale-test-drives', sale?.customer?.id, sale?.car?.id],
    queryFn: async () => {
      if (!sale?.customer?.id || !sale?.car?.id) return [];
      const { data, error } = await supabase
        .from('test_drives')
        .select('id, test_drive_date, status, test_drive_route')
        .eq('customer_id', sale.customer.id)
        .eq('car_id', sale.car.id)
        .order('test_drive_date', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!sale?.customer?.id && !!sale?.car?.id,
  });

  const handleTaskFormSubmit = async (formData: any) => {
    try {
      const assignees = Array.isArray(formData.assigned_to)
        ? formData.assigned_to
        : [formData.assigned_to];
      for (const assignee of assignees) {
        await addTask.mutateAsync({
          title: formData.title,
          description: formData.description || null,
          task_type: formData.task_type,
          priority: formData.priority,
          status: formData.status || 'pending',
          assigned_to: assignee,
          due_date: formData.due_date?.toISOString() || null,
          related_customer_id: sale?.customer?.id || null,
          related_car_id: sale?.car?.id || null,
          related_sale_id: id || null,
          recurrence_type: formData.recurrence_type || 'none',
          recurrence_interval: formData.recurrence_interval || 1,
          recurrence_end_date: formData.recurrence_end_date?.toISOString() || null,
        });
      }
      toast.success(
        assignees.length > 1 ? `${assignees.length} task-uri create` : 'Task creat cu succes!'
      );
      setIsTaskFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ['sale-tasks', id] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la salvarea task-ului');
    }
  };

  // Update payment
  const updatePayment = useMutation({
    mutationFn: async ({ paymentId, data }: { paymentId: string; data: any }) => {
      const { error } = await supabase.from('sale_payments').update(data).eq('id', paymentId);
      if (error) throw error;
      return data;
    },
    onSuccess: async (data) => {
      if (profile?.dealership_id && profile?.id && profile?.full_name) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name,
          actionType: 'update',
          entityType: 'sale_payments',
          entityId: id,
          customerId: sale?.customer?.id,
          carId: sale?.car?.id,
          description: `Plată editată: ${Number(data.amount).toLocaleString('ro-RO')} RON`,
          metadata: { sale_id: id },
        });
      }
      toast.success('Plată actualizată.');
      queryClient.invalidateQueries({ queryKey: ['sale-payments', id] });
      queryClient.invalidateQueries({ queryKey: ['sale', id] });
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['sale-activity-log', id] });
      setPaymentDialog(null);
    },
    onError: (err) => toast.error(err.message || 'Nu s-a putut actualiza plata.'),
  });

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

  // Toggle financially secured
  const toggleFinanciallySecured = useMutation({
    mutationFn: async (value: boolean) => {
      if (!id) throw new Error('Missing ID');
      const { error } = await supabase
        .from('sales')
        .update({ is_financially_secured: value })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ['sales'] });
    },
    onError: (err) => toast.error(err.message),
  });

  // Save financing details
  const saveFinancingDetails = useMutation({
    mutationFn: async (details: Record<string, unknown>) => {
      if (!id) throw new Error('Missing ID');
      const { error } = await supabase
        .from('sales')
        .update({ financing_details: details })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Detalii finanțare salvate.');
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
      return newStatus;
    },
    onSuccess: async (newStatus) => {
      const oldLabel = SALE_STATUSES.find((s) => s.value === sale?.status)?.label || sale?.status;
      const newLabel = SALE_STATUSES.find((s) => s.value === newStatus)?.label || newStatus;
      if (profile?.dealership_id && profile?.id && profile?.full_name) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name,
          actionType: 'status_change',
          entityType: 'sale',
          entityId: id,
          customerId: sale?.customer?.id,
          carId: sale?.car?.id,
          description: `Status vânzare schimbat: ${oldLabel} → ${newLabel}`,
          metadata: { sale_id: id, old_status: sale?.status, new_status: newStatus },
        });
      }
      if (newStatus === 'delivered') {
        toast.success('Vânzare livrată! Generează Procesul Verbal?', {
          duration: 10000,
          action: {
            label: 'Generează',
            onClick: () => {
              if (id) generateProcesVerbal.mutate({ saleId: id });
            },
          },
        });
      } else {
        toast.success('Status actualizat.');
      }
      refetch();
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['sale-activity-log', id] });
    },
    onError: (err) => {
      toast.error(translateDbError(err.message) || 'Nu s-a putut actualiza statusul.');
    },
  });

  // Related contracts/documents for this sale
  const { data: relatedContracts = [] } = useQuery({
    queryKey: ['sale-contracts', sale?.customer?.id, sale?.car?.id],
    queryFn: async () => {
      if (!sale?.customer?.id || !sale?.car?.id) return [];
      const { data, error } = await supabase
        .from('contracts')
        .select('id, contract_number, document_type, status, signed_date, sale_price')
        .eq('customer_id', sale.customer.id)
        .eq('car_id', sale.car.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!sale?.customer?.id && !!sale?.car?.id,
  });

  // Activity log for this sale
  const { data: activityLog = [] } = useQuery({
    queryKey: ['sale-activity-log', id],
    queryFn: async () => {
      if (!id) return [];
      const { data, error } = await supabase
        .from('activity_log')
        .select(
          'id, action_type, entity_type, entity_id, description, user_name, created_at, metadata'
        )
        .or(`entity_id.eq.${id},metadata->>sale_id.eq.${id}`)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data || [];
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!sale) {
    return <ErrorCard message="Vânzarea nu a fost găsită." onRetry={() => navigate('/sales')} />;
  }

  const financial = (sale.substatus as Record<string, string>)?.financial || 'unpaid';
  const customerName = sale.customer
    ? sale.customer.customer_type === 'business'
      ? sale.customer.company_name
      : `${sale.customer.first_name || ''} ${sale.customer.last_name || ''}`.trim()
    : '—';
  const carLabel = sale.car ? `${sale.car.make} ${sale.car.model} ${sale.car.year || ''}` : '—';
  const carSpecs = sale.car
    ? [
        sale.car.horsepower ? `${sale.car.horsepower} CP` : null,
        sale.car.transmission,
        sale.car.fuel_type,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const checkedCount = CHECKLIST_ITEMS.filter(
    (item) => sale[item.key as keyof typeof sale] === true
  ).length;
  const progress = Math.round((checkedCount / CHECKLIST_ITEMS.length) * 100);
  const isTerminal = sale.status === 'delivered' || sale.status === 'cancelled';
  const canDeliver =
    checkedCount === CHECKLIST_ITEMS.length &&
    ((sale.remaining_amount || 0) <= 0 || sale.is_financially_secured) &&
    !isTerminal;
  const canGeneratePV = sale.status === 'delivered' || sale.status === 'ready';
  const existingPvr = relatedContracts.find(
    (c: { document_type: string }) => c.document_type === 'pvr'
  );

  return (
    <div className="flex gap-6 lg:h-[calc(100vh-100px)]">
      {/* Left: Main Content */}
      <div className="flex-1 min-w-0 flex flex-col gap-6 overflow-auto lg:overflow-hidden">
        {/* Back button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/sales')}
          className="gap-2 shrink-0 self-start"
        >
          <ArrowLeft className="h-4 w-4" />
          Înapoi la vânzări
        </Button>

        {/* Header */}
        <Card className="shrink-0">
          <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6">
            <div className="space-y-2">
              {/* Top row: name+badges left, actions right */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SaleStatusBadge status={sale.status} />
                  <h1 className="text-lg font-bold">{customerName}</h1>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <FinancialBadge financial={financial} />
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
                    <SelectTrigger
                      className="w-auto min-w-[140px] h-8 text-sm"
                      aria-label="Status vânzare"
                    >
                      <SelectValue placeholder="Schimbă status" />
                    </SelectTrigger>
                    <SelectContent>
                      {SALE_STATUSES.map((s) => {
                        const dotColors: Record<string, string> = {
                          amber: 'bg-amber-500',
                          blue: 'bg-blue-500',
                          purple: 'bg-purple-500',
                          cyan: 'bg-cyan-500',
                          green: 'bg-green-500',
                          red: 'bg-red-500',
                        };
                        const baseColor = s.color.match(/bg-(\w+)-100/)?.[1] || 'gray';
                        return (
                          <SelectItem key={s.value} value={s.value}>
                            <span className="flex items-center gap-2">
                              <span
                                className={`h-2 w-2 rounded-full ${dotColors[baseColor] || 'bg-gray-500'}`}
                              />
                              {s.label}
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  {sale.status === 'ready' &&
                    (existingPvr ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => navigate(`/documente/${existingPvr.id}`)}
                      >
                        <Eye className="h-4 w-4" />
                        Vezi PVR
                      </Button>
                    ) : (
                      <Button
                        variant="default"
                        size="sm"
                        className="gap-1.5"
                        disabled={generateProcesVerbal.isPending}
                        onClick={() => {
                          if (id) generateProcesVerbal.mutate({ saleId: id });
                        }}
                      >
                        {generateProcesVerbal.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileOutput className="h-4 w-4" />
                        )}
                        Generează PVR
                      </Button>
                    ))}
                </div>
              </div>

              {/* Car + contact info */}
              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Car className="h-3.5 w-3.5 shrink-0" />
                  {carLabel}
                  {sale.car?.stock_number && ` · Nr. stoc: ${sale.car.stock_number}`}
                </span>
                {sale.car?.vin && (
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    VIN: {sale.car.vin}
                  </span>
                )}
                {sale.customer?.phone && (
                  <span className="flex items-center gap-1.5">
                    <UserIcon className="h-3.5 w-3.5 shrink-0" />
                    <a href={`tel:${sale.customer.phone}`} className="hover:underline">
                      {sale.customer.phone}
                    </a>
                  </span>
                )}
                {sale.customer?.email && (
                  <span className="flex items-center gap-1.5">
                    <UserIcon className="h-3.5 w-3.5 shrink-0" />
                    <a href={`mailto:${sale.customer?.email}`} className="hover:underline">
                      {sale.customer?.email}
                    </a>
                  </span>
                )}
              </div>

              {/* Dates */}
              <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
                <span>Creat: {safeFormatDate(sale.created_at, 'dd MMM yyyy')}</span>
                {sale.updated_at && sale.updated_at !== sale.created_at && (
                  <span>Actualizat: {safeFormatDate(sale.updated_at, 'dd MMM yyyy')}</span>
                )}
              </div>

              {/* Notes */}
              {sale.notes && (
                <div className="flex items-start gap-2 p-3 rounded-md border bg-muted/30 mt-2">
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground mb-0.5">Note</p>
                    <p className="text-sm whitespace-pre-line break-words">{sale.notes}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Mini KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6">
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">{sale.sale_price.toLocaleString('ro-RO')} RON</p>
                <p className="text-xs text-muted-foreground">Preț vânzare</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">
                  {sale.discount_amount.toLocaleString('ro-RO')} RON
                </p>
                <p className="text-xs text-muted-foreground">Discount</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">{sale.total_paid.toLocaleString('ro-RO')} RON</p>
                <p className="text-xs text-muted-foreground">Achitat</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p
                  className={cn(
                    'text-lg font-bold',
                    (sale.remaining_amount || 0) > 0 ? 'text-red-600' : 'text-green-600'
                  )}
                >
                  {(sale.remaining_amount || 0).toLocaleString('ro-RO')} RON
                </p>
                <p className="text-xs text-muted-foreground">Rest de plată</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">{progress}%</p>
                <p className="text-xs text-muted-foreground">Pregătire</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={changeTab}
          className="w-full flex-1 min-h-0 min-w-0 flex flex-col"
        >
          {/* Mobile: dropdown */}
          <div className="sm:hidden shrink-0">
            <Select
              value={activeTab}
              onValueChange={(val) => {
                setActiveTab(val);
                navigate(`#${val}`, { replace: true });
              }}
            >
              <SelectTrigger className="w-full h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sumar">
                  <span className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Sumar
                  </span>
                </SelectItem>
                <SelectItem value="plati">
                  <span className="flex items-center gap-2">
                    <Banknote className="h-4 w-4" />
                    Plăți
                  </span>
                </SelectItem>
                <SelectItem value="checklist">
                  <span className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4" />
                    Checklist
                  </span>
                </SelectItem>
                <SelectItem value="taskuri">
                  <span className="flex items-center gap-2">
                    <ListTodo className="h-4 w-4" />
                    Task-uri
                  </span>
                </SelectItem>
                <SelectItem value="livrare">
                  <span className="flex items-center gap-2">
                    <Truck className="h-4 w-4" />
                    Livrare
                  </span>
                </SelectItem>
                <SelectItem value="timeline" className="lg:hidden">
                  <span className="flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Activitate
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Desktop: tabs */}
          <TabsList className="w-full justify-start overflow-x-auto shrink-0 gap-1 hidden sm:flex">
            <TabsTrigger value="sumar" className="gap-1.5 px-3">
              <FileText className="h-4 w-4" />
              Sumar
            </TabsTrigger>
            <TabsTrigger value="plati" className="gap-1.5 px-3">
              <Banknote className="h-4 w-4" />
              Plăți
            </TabsTrigger>
            <TabsTrigger value="checklist" className="gap-1.5 px-3">
              <ClipboardList className="h-4 w-4" />
              Checklist
            </TabsTrigger>
            <TabsTrigger value="taskuri" className="gap-1.5 px-3">
              <ListTodo className="h-4 w-4" />
              Task-uri
            </TabsTrigger>
            <TabsTrigger value="livrare" className="gap-1.5 px-3">
              <Truck className="h-4 w-4" />
              Livrare
            </TabsTrigger>
            <TabsTrigger value="timeline" className="gap-1.5 px-3 lg:hidden">
              <History className="h-4 w-4" />
              Activitate
            </TabsTrigger>
          </TabsList>

          {/* Sumar Tab */}
          <TabsContent
            value="sumar"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="grid gap-6 md:grid-cols-2">
              {/* Client Card */}
              <Card className="relative">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      {sale.customer?.customer_type === 'business' ? (
                        <Building2 className="h-4 w-4" />
                      ) : (
                        <UserIcon className="h-4 w-4" />
                      )}
                      Client
                    </span>
                    {sale.customer && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => window.open(`/customers/${sale.customer?.id}`, '_blank')}
                        aria-label="Deschide profil client"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <a
                      href={`/customers/${sale.customer?.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-sm hover:underline"
                    >
                      {customerName}
                    </a>
                    {sale.customer && <CustomerTypeBadge type={sale.customer.customer_type} />}
                  </div>
                  {sale.customer?.customer_type === 'business' &&
                    (sale.customer.representative_first_name ||
                      sale.customer.representative_last_name) && (
                      <p className="text-xs text-muted-foreground">
                        Repr:{' '}
                        {`${sale.customer.representative_first_name || ''} ${sale.customer.representative_last_name || ''}`.trim()}
                      </p>
                    )}
                  {sale.customer?.customer_type === 'business' &&
                    (sale.customer.representative_id_series ||
                      sale.customer.representative_id_number) && (
                      <p className="text-xs text-muted-foreground font-mono">
                        CI Repr: seria {sale.customer.representative_id_series || '—'} nr.{' '}
                        {sale.customer.representative_id_number || '—'}
                      </p>
                    )}
                  {(sale.customer?.cnp || sale.customer?.cui) && (
                    <p className="text-xs text-muted-foreground font-mono">
                      {sale.customer.customer_type === 'business' ? 'CUI' : 'CNP'}:{' '}
                      {sale.customer.customer_type === 'business'
                        ? sale.customer.cui
                        : sale.customer.cnp}
                    </p>
                  )}
                  {sale.customer?.phone && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Phone className="h-3 w-3 shrink-0" />
                      <a href={`tel:${sale.customer.phone}`} className="hover:underline">
                        {sale.customer.phone}
                      </a>
                    </p>
                  )}
                  {sale.customer?.email && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Mail className="h-3 w-3 shrink-0" />
                      <a
                        href={`mailto:${sale.customer?.email}`}
                        className="hover:underline truncate"
                      >
                        {sale.customer?.email}
                      </a>
                    </p>
                  )}
                  {sale.customer?.city && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <MapPin className="h-3 w-3 shrink-0" />
                      {sale.customer.city}
                      {sale.customer?.county ? `, ${sale.customer.county}` : ''}
                    </p>
                  )}
                  {sale.customer?.lead_status && (
                    <div className="pt-1">
                      <LeadStatusBadge status={sale.customer.lead_status} className="text-[10px]" />
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Car Card */}
              <Card className="relative">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Car className="h-4 w-4" /> Mașină
                    </span>
                    {sale.car && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => window.open(`/cars/${sale.car?.id}`, '_blank')}
                        aria-label="Deschide detalii mașină"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-2">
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
                      <a
                        href={`/cars/${sale.car?.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-sm hover:underline"
                      >
                        {carLabel}
                      </a>
                      {carSpecs && (
                        <p className="text-xs text-muted-foreground mt-0.5">{carSpecs}</p>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    {sale.car?.stock_number && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <Hash className="h-3 w-3 shrink-0" /> Stoc: {sale.car.stock_number}
                      </p>
                    )}
                    {sale.car?.vin && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5 font-mono">
                        <ShieldCheck className="h-3 w-3 shrink-0" /> {sale.car.vin}
                        <button
                          type="button"
                          className="ml-1 hover:text-foreground transition-colors"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(sale.car?.vin ?? '');
                              toast.success('VIN copiat');
                            } catch {
                              toast.error('Nu s-a putut copia VIN-ul');
                            }
                          }}
                          aria-label="Copiază VIN"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </p>
                    )}
                    {sale.car?.mileage != null && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <Gauge className="h-3 w-3 shrink-0" />{' '}
                        {sale.car.mileage.toLocaleString('ro-RO')} km
                      </p>
                    )}
                    {sale.car?.list_price != null && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <CreditCard className="h-3 w-3 shrink-0" />{' '}
                        {sale.car.list_price.toLocaleString('ro-RO')} €
                      </p>
                    )}
                  </div>
                  {sale.car && (
                    <div className="flex items-center gap-2 pt-1">
                      <CarStatusBadge status={sale.car.status} className="text-[10px]" />
                      <Badge variant="outline" className="text-[10px]">
                        {sale.car.vehicle_condition === 'new' ? 'Nou' : 'Second-hand'}
                      </Badge>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Sale details */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Detalii Vânzare</CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  <InfoRow label="Agent" value={sale.agent?.full_name} />
                  <InfoRow label="Metodă plată" value={sale.payment_method || '—'} />
                  <InfoRow label="Tip vânzare" value={sale.sale_type || 'retail'} />
                  <InfoRow label="Finanțare" value={sale.financing_provider || null} />
                </CardContent>
              </Card>

              {/* Financial summary */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Sumar Financiar</CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  <InfoRow
                    label="Preț vânzare"
                    value={`${sale.sale_price.toLocaleString('ro-RO')} RON`}
                  />
                  <InfoRow
                    label="Discount"
                    value={
                      sale.discount_amount > 0
                        ? `${sale.discount_amount.toLocaleString('ro-RO')} RON`
                        : null
                    }
                  />
                  <InfoRow
                    label="Achitat"
                    value={`${sale.total_paid.toLocaleString('ro-RO')} RON`}
                  />
                  <Separator className="my-1" />
                  <div className="flex items-start justify-between py-1.5">
                    <span className="text-sm text-muted-foreground shrink-0">Rest de plată</span>
                    <span
                      className={cn(
                        'text-sm font-medium',
                        (sale.remaining_amount || 0) > 0 ? 'text-red-600' : 'text-green-600'
                      )}
                    >
                      {(sale.remaining_amount || 0).toLocaleString('ro-RO')} RON
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Sale Extras */}
              <SaleExtrasCard
                extras={
                  ((sale.financing_details as Record<string, unknown>)?.sale_extras as string[]) ||
                  []
                }
                onToggle={(extra, checked) => {
                  const current =
                    ((sale.financing_details as Record<string, unknown>)
                      ?.sale_extras as string[]) || [];
                  const next = checked ? [...current, extra] : current.filter((e) => e !== extra);
                  saveFinancingDetails.mutate({
                    ...((sale.financing_details as Record<string, unknown>) || {}),
                    sale_extras: next,
                  });
                }}
                isPending={saveFinancingDetails.isPending}
              />

              {/* Trade-in summary */}
              {sale.trade_in_car_id && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Car className="h-4 w-4" />
                      Trade-in
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-0">
                    {sale.trade_in_car && (
                      <InfoRow
                        label="Mașină"
                        value={`${sale.trade_in_car.make} ${sale.trade_in_car.model} (${sale.trade_in_car.year})`}
                      />
                    )}
                    <InfoRow
                      label="Valoare"
                      value={
                        sale.trade_in_value
                          ? `${sale.trade_in_value.toLocaleString('ro-RO')} RON`
                          : null
                      }
                    />
                    {sale.trade_in_car && (
                      <div className="pt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1.5 text-xs w-full"
                          onClick={() => navigate(`/cars/${sale.trade_in_car_id}`)}
                        >
                          <ExternalLink className="h-3 w-3" />
                          Vezi mașina trade-in
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Documente asociate */}
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Documente asociate
                    </CardTitle>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 text-xs"
                      onClick={() =>
                        navigate(
                          `/documente/generator?customerId=${sale.customer?.id}&carId=${sale.car?.id}`
                        )
                      }
                    >
                      <Plus className="h-3 w-3" />
                      Generare document
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  {relatedContracts.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Niciun document asociat.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {relatedContracts.map((contract) => {
                        const typeInfo = getContractTypeInfo(contract.document_type);
                        const statusInfo = CONTRACT_STATUSES.find(
                          (s) => s.value === contract.status
                        );
                        return (
                          <div
                            key={contract.id}
                            className="flex items-center justify-between p-2.5 rounded-md border hover:bg-muted/50 cursor-pointer transition-colors"
                            onClick={() => navigate(`/documente/${contract.id}`)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ')
                                navigate(`/documente/${contract.id}`);
                            }}
                            tabIndex={0}
                            role="button"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate">
                                  {contract.contract_number || '—'}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {typeInfo.label}
                                  {contract.signed_date &&
                                    ` · ${format(new Date(contract.signed_date), 'dd MMM yyyy', { locale: ro })}`}
                                </p>
                              </div>
                            </div>
                            <Badge variant="outline" className="shrink-0 text-xs">
                              {statusInfo?.label || contract.status || 'Draft'}
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Service Orders for this car */}
              {saleServiceOrders.length > 0 && (
                <Card>
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
                      <Wrench className="h-4 w-4" />
                      Service ({saleServiceOrders.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4">
                    <div className="space-y-2">
                      {saleServiceOrders.map((so: any) => {
                        const statusMap: Record<string, string> = {
                          scheduled: 'Programat',
                          in_service: 'În Service',
                          completed: 'Finalizat',
                          cancelled: 'Anulat',
                        };
                        return (
                          <div
                            key={so.id}
                            className="flex items-center justify-between gap-3 rounded-md border p-2.5 hover:bg-muted/50 transition-colors cursor-pointer"
                            onClick={() => navigate(`/service/${so.id}`)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') navigate(`/service/${so.id}`);
                            }}
                            role="button"
                            tabIndex={0}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium font-mono">
                                  {so.order_number}
                                </span>
                                <Badge variant="outline" className="text-xs">
                                  {statusMap[so.status] || so.status}
                                </Badge>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-medium">
                                {new Intl.NumberFormat('ro-RO', {
                                  style: 'currency',
                                  currency: so.currency || 'RON',
                                  minimumFractionDigits: 0,
                                }).format(so.total_amount || 0)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {so.reception_date
                                  ? format(new Date(so.reception_date), 'dd MMM yyyy', {
                                      locale: ro,
                                    })
                                  : ''}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Test Drives for this customer + car */}
              {saleTestDrives.length > 0 && (
                <Card>
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
                      <CarFront className="h-4 w-4" />
                      Test Drive ({saleTestDrives.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4">
                    <div className="space-y-2">
                      {saleTestDrives.map((td: any) => {
                        const statusMap: Record<string, string> = {
                          scheduled: 'Programat',
                          completed: 'Finalizat',
                          cancelled: 'Anulat',
                          no_show: 'Neprezentare',
                        };
                        return (
                          <div
                            key={td.id}
                            className="flex items-center justify-between gap-3 rounded-md border p-2.5 hover:bg-muted/50 transition-colors cursor-pointer"
                            onClick={() => navigate(`/test-drives/${td.id}`)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ')
                                navigate(`/test-drives/${td.id}`);
                            }}
                            role="button"
                            tabIndex={0}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <Badge variant="outline" className="text-xs">
                                  {statusMap[td.status] || td.status}
                                </Badge>
                                {td.test_drive_route && (
                                  <span className="text-sm text-muted-foreground">
                                    {td.test_drive_route}
                                  </span>
                                )}
                              </div>
                            </div>
                            <p className="text-sm text-muted-foreground shrink-0">
                              {td.test_drive_date
                                ? format(new Date(td.test_drive_date), 'dd MMM yyyy', {
                                    locale: ro,
                                  })
                                : '—'}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* Plăți Tab */}
          <TabsContent
            value="plati"
            className="flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Banknote className="h-4 w-4" />
                    Plăți ({payments.length})
                  </CardTitle>
                  {sale.status !== 'cancelled' && (
                    <AddPaymentDialog
                      addPayment={addPayment}
                      remainingAmount={sale.remaining_amount || 0}
                    />
                  )}
                </div>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                {payments.length === 0 ? (
                  <EmptyTabState icon={Banknote} message="Nicio plată înregistrată." />
                ) : (
                  <div className="space-y-2">
                    {payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-md border p-3 hover:bg-muted/50 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={cn(
                                'text-sm font-medium',
                                p.type === 'refund' && 'text-red-600'
                              )}
                            >
                              {p.type === 'refund' ? '-' : '+'}
                              {p.amount.toLocaleString('ro-RO')} RON
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {PAYMENT_METHODS.find((m) => m.value === p.payment_method)?.label ||
                                p.payment_method}
                            </span>
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {safeFormatDate(p.payment_date, 'dd MMM yyyy')}
                            {p.receipt_number && ` · ${p.receipt_number}`}
                            {p.notes && ` · ${p.notes}`}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <PaymentActionButtons
                            onView={() => setPaymentDialog({ payment: p, mode: 'view' })}
                            onEdit={
                              sale.status !== 'cancelled'
                                ? () => setPaymentDialog({ payment: p, mode: 'edit' })
                                : undefined
                            }
                          />
                          {sale.status !== 'cancelled' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              onClick={() => {
                                deletePayment.mutate(p.id, {
                                  onSuccess: async () => {
                                    if (
                                      profile?.dealership_id &&
                                      profile?.id &&
                                      profile?.full_name
                                    ) {
                                      await logActivity({
                                        dealershipId: profile.dealership_id,
                                        userId: profile.id,
                                        userName: profile.full_name,
                                        actionType: 'delete',
                                        entityType: 'sale_payments',
                                        entityId: id,
                                        customerId: sale?.customer?.id,
                                        carId: sale?.car?.id,
                                        description: `Plată ștearsă: ${p.amount.toLocaleString('ro-RO')} RON`,
                                        metadata: { sale_id: id },
                                      });
                                      queryClient.invalidateQueries({
                                        queryKey: ['sale-activity-log', id],
                                      });
                                    }
                                  },
                                });
                              }}
                              title="Șterge"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Checklist Tab */}
          <TabsContent
            value="checklist"
            className="flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0">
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
              <CardContent className="flex-1 overflow-auto">
                {/* Progress bar */}
                <div className="h-2 rounded-full bg-muted overflow-hidden mb-4">
                  <div
                    className="h-full bg-green-500 rounded-full transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <div className="space-y-1">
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
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Task-uri Tab */}
          <TabsContent
            value="taskuri"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <ListTodo className="h-4 w-4" />
                    Task-uri ({saleTasks.length})
                  </CardTitle>
                  <Button size="sm" variant="outline" onClick={() => setIsTaskFormOpen(true)}>
                    <Plus className="h-4 w-4 sm:mr-1" />
                    <span className="hidden sm:inline">Adaugă Task</span>
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {saleTasks.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    Niciun task pentru această vânzare.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {saleTasks.map((task: any) => {
                      const priorityInfo = TASK_PRIORITIES.find((p) => p.value === task.priority);
                      const typeLabel = TASK_TYPES.find((t) => t.value === task.task_type)?.label;
                      const isOverdue =
                        task.due_date &&
                        task.status !== 'completed' &&
                        task.status !== 'cancelled' &&
                        isPast(new Date(task.due_date));
                      const statusLabel =
                        task.status === 'completed'
                          ? 'Finalizat'
                          : task.status === 'cancelled'
                            ? 'Anulat'
                            : 'În așteptare';
                      const statusClass =
                        task.status === 'completed'
                          ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800'
                          : task.status === 'cancelled'
                            ? 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800'
                            : 'bg-muted text-muted-foreground border-muted';
                      return (
                        <div
                          key={task.id}
                          className="group flex items-center rounded-md border p-3 hover:bg-muted/50 cursor-pointer transition-colors"
                          onClick={() => setViewTask(task)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') setViewTask(task);
                          }}
                          role="button"
                          tabIndex={0}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium">{task.title}</span>
                              <Badge
                                variant="outline"
                                className={`rounded-md text-[10px] px-1.5 py-0 ${statusClass}`}
                              >
                                {statusLabel}
                              </Badge>
                              {priorityInfo && (
                                <Badge
                                  variant="outline"
                                  className="rounded-md text-[10px] px-1.5 py-0"
                                >
                                  <Flag className="h-2.5 w-2.5 mr-0.5" />
                                  {priorityInfo.label}
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                              {task.assigned_user?.full_name && (
                                <span className="flex items-center gap-1">
                                  <UserIcon className="h-3 w-3" />
                                  {task.assigned_user.full_name}
                                </span>
                              )}
                              {task.due_date && (
                                <span
                                  className={cn(
                                    'flex items-center gap-1',
                                    isOverdue && 'text-red-600 font-semibold'
                                  )}
                                >
                                  <Calendar className="h-3 w-3" />
                                  {safeFormatDate(task.due_date, 'dd MMM yyyy')}
                                  {isOverdue && (
                                    <span className="text-[10px] bg-red-100 text-red-700 px-1 py-0.5 rounded-md dark:bg-red-950 dark:text-red-300">
                                      Depășit
                                    </span>
                                  )}
                                </span>
                              )}
                              {typeLabel && (
                                <span className="flex items-center gap-1">
                                  <Tag className="h-3 w-3" />
                                  {typeLabel}
                                </span>
                              )}
                            </div>
                          </div>
                          <Eye className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 shrink-0 ml-2" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Livrare Tab */}
          <TabsContent
            value="livrare"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="grid gap-6 md:grid-cols-2">
              {/* Delivery status */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Status Livrare</CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  <InfoRow
                    label="Status"
                    value={SALE_STATUSES.find((s) => s.value === sale.status)?.label || sale.status}
                  />
                  <InfoRow
                    label="Pregătire"
                    value={`${checkedCount}/${CHECKLIST_ITEMS.length} (${progress}%)`}
                  />
                  <InfoRow
                    label="Plată"
                    value={
                      financial === 'fully_paid'
                        ? 'Completă'
                        : financial === 'partially_paid'
                          ? 'Parțială'
                          : 'Neplătit'
                    }
                  />
                  <Separator className="my-2" />
                  <div className="flex items-center justify-between py-1.5">
                    <div className="text-sm text-muted-foreground">Finanțare securizată</div>
                    <div className="flex items-center gap-2">
                      {sale.is_financially_secured ? (
                        <Badge
                          variant="outline"
                          className="border-green-200 bg-green-50 text-green-700 text-xs"
                        >
                          Finanțare confirmată
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">Neconfirmată</span>
                      )}
                      <Switch
                        checked={sale.is_financially_secured ?? false}
                        disabled={isTerminal || toggleFinanciallySecured.isPending}
                        onCheckedChange={(checked) => toggleFinanciallySecured.mutate(checked)}
                      />
                    </div>
                  </div>
                  {canDeliver && (
                    <>
                      <Separator className="my-2" />
                      <Button
                        className="w-full gap-1.5 bg-green-600 hover:bg-green-700"
                        onClick={() => setDeliverConfirm(true)}
                      >
                        <Truck className="h-4 w-4" />
                        Marchează livrat
                      </Button>
                    </>
                  )}
                  {canGeneratePV && (
                    <>
                      <Separator className="my-2" />
                      <Button
                        variant="outline"
                        className="w-full gap-1.5"
                        disabled={generateProcesVerbal.isPending}
                        onClick={() => {
                          if (id) generateProcesVerbal.mutate({ saleId: id });
                        }}
                      >
                        {generateProcesVerbal.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Printer className="h-4 w-4" />
                        )}
                        Generează Proces Verbal
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Financing details */}
              {sale.is_financially_secured && (
                <FinancingDetailsCard
                  financingDetails={(sale.financing_details as Record<string, string>) || {}}
                  onSave={(details) => saveFinancingDetails.mutate(details)}
                  isPending={saveFinancingDetails.isPending}
                  disabled={isTerminal}
                />
              )}

              {/* Delivery dates */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Date Livrare</CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  <InfoRow
                    label="Livrare estimată"
                    value={safeFormatDate(sale.estimated_delivery_date, 'dd MMMM yyyy')}
                  />
                  <InfoRow
                    label="Livrat la"
                    value={safeFormatDate(sale.actual_delivery_date, 'dd MMMM yyyy')}
                  />
                  <InfoRow
                    label="Contract semnat"
                    value={safeFormatDate(sale.contract_signed_at, 'dd MMMM yyyy')}
                  />
                </CardContent>
              </Card>

              {/* e-Transport */}
              {sale.delivery_type === 'transport' && (
                <EtransportCard
                  saleId={sale.id}
                  salePrice={sale.sale_price || 0}
                  carMake={sale.car?.make}
                  carModel={sale.car?.model}
                  carVin={sale.car?.vin}
                  etransportStatus={sale.etransport_status || 'not_required'}
                  etransportUit={sale.etransport_uit ?? null}
                  etransportUploadId={sale.etransport_upload_id ?? null}
                  etransportData={
                    sale.etransport_data as import('@/hooks/useEtransport').EtransportData | null
                  }
                  etransportError={sale.etransport_error ?? null}
                  deliveryAddress={sale.delivery_address || ''}
                  disabled={sale.status === 'cancelled'}
                />
              )}

              {/* Trade-in */}
              {sale.trade_in_car_id && (
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Car className="h-4 w-4" />
                        Trade-in
                      </CardTitle>
                      {sale.trade_in_car && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1.5 text-xs"
                          onClick={() => navigate(`/cars/${sale.trade_in_car_id}`)}
                        >
                          <ExternalLink className="h-3 w-3" />
                          Vezi mașina
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-0">
                    {sale.trade_in_car && (
                      <>
                        <InfoRow
                          label="Mașină"
                          value={`${sale.trade_in_car.make} ${sale.trade_in_car.model} (${sale.trade_in_car.year})`}
                        />
                        <InfoRow label="VIN" value={sale.trade_in_car.vin} mono />
                        <InfoRow label="Nr. stoc" value={sale.trade_in_car.stock_number} />
                      </>
                    )}
                    <InfoRow
                      label="Valoare trade-in"
                      value={
                        sale.trade_in_value
                          ? `${sale.trade_in_value.toLocaleString('ro-RO')} RON`
                          : null
                      }
                    />
                  </CardContent>
                </Card>
              )}

              {/* Cancellation */}
              {sale.status === 'cancelled' && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base text-destructive">Anulare</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-0">
                    <InfoRow
                      label="Anulat la"
                      value={safeFormatDate(sale.cancelled_at, 'dd MMMM yyyy, HH:mm')}
                    />
                    <InfoRow label="Motiv" value={sale.cancellation_reason} />
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* Timeline Tab (mobile/tablet only — desktop shows in sidebar) */}
          <TabsContent
            value="timeline"
            className="flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden lg:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <History className="h-4 w-4" />
                  Istoric Activitate
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto pb-4">
                <UnifiedTimeline sale={sale} activityLog={activityLog} />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Right Sidebar (desktop only) */}
      <div className="hidden lg:flex lg:flex-col w-96 shrink-0 gap-4">
        {/* Quick Actions */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Acțiuni Rapide</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {sale.status !== 'cancelled' && (
              <AddPaymentDialog
                addPayment={addPayment}
                remainingAmount={sale.remaining_amount || 0}
                triggerVariant="sidebar"
              />
            )}
            {canDeliver && (
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2 text-green-600 hover:text-green-700 hover:bg-green-50"
                onClick={() => setDeliverConfirm(true)}
              >
                <Truck className="h-4 w-4" />
                Marchează livrat
              </Button>
            )}
            {canGeneratePV && (
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2"
                disabled={generateProcesVerbal.isPending}
                onClick={() => {
                  if (id) generateProcesVerbal.mutate({ saleId: id });
                }}
              >
                {generateProcesVerbal.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Printer className="h-4 w-4" />
                )}
                Generează Proces Verbal
              </Button>
            )}
            {sale.customer?.id && (
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => navigate(`/customers/${sale.customer?.id}`)}
              >
                <UserIcon className="h-4 w-4 mr-2" />
                Vezi client
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2"
              onClick={() => setIsTaskFormOpen(true)}
            >
              <ListTodo className="h-4 w-4" />
              Adaugă Task
            </Button>
            {sale.customer?.id && (
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2"
                onClick={() => setIsCommDialogOpen(true)}
              >
                <Phone className="h-4 w-4" />
                Log comunicare
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2"
              onClick={() => navigate(`/facturi/new?saleId=${id}`)}
            >
              <Receipt className="h-4 w-4" />
              Generează factură
            </Button>
          </CardContent>
        </Card>

        {/* Ultima comunicare */}
        {latestComm && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Ultima comunicare
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-1">
              <p className="font-medium">
                {CHANNEL_LABELS[latestComm.channel]} &middot;{' '}
                {DIRECTION_LABELS[latestComm.direction]}
              </p>
              {latestComm.subject && (
                <p className="text-muted-foreground line-clamp-1">{latestComm.subject}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {latestComm.agent?.full_name || 'Necunoscut'} &middot;{' '}
                {safeFormatDate(latestComm.created_at, 'dd MMM yyyy, HH:mm')}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Timeline */}
        <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <CardHeader className="pb-3 shrink-0">
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4" />
              Istoric Activitate
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-auto pb-4">
            <UnifiedTimeline sale={sale} activityLog={activityLog} />
          </CardContent>
        </Card>
      </div>

      {/* Payment view/edit dialog */}
      {paymentDialog && (
        <PaymentViewEditDialog
          payment={paymentDialog.payment}
          mode={paymentDialog.mode}
          onClose={() => setPaymentDialog(null)}
          onSave={(paymentId, data) => updatePayment.mutate({ paymentId, data })}
          isSaving={updatePayment.isPending}
        />
      )}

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

      {/* Task Form Dialog */}
      <TaskFormDialog
        open={isTaskFormOpen}
        onOpenChange={setIsTaskFormOpen}
        onSubmit={handleTaskFormSubmit}
        isSubmitting={addTask.isPending}
        fixedCustomerId={sale?.customer?.id}
        fixedCarId={sale?.car?.id}
      />

      {/* Task View Dialog */}
      <TaskViewDialog
        open={!!viewTask}
        onOpenChange={(open) => {
          if (!open) setViewTask(null);
        }}
        task={viewTask}
      />

      {sale.customer?.id && (
        <LogCommunicationDialog
          open={isCommDialogOpen}
          onOpenChange={setIsCommDialogOpen}
          customerId={sale.customer.id}
          saleId={id}
        />
      )}
    </div>
  );
}

/* Helper Components */

const FinancingDetailsCard = ({
  financingDetails,
  onSave,
  isPending,
  disabled,
}: {
  financingDetails: Record<string, string>;
  onSave: (details: Record<string, string>) => void;
  isPending: boolean;
  disabled: boolean;
}) => {
  const [form, setForm] = useState({
    financier: financingDetails.financier || '',
    approval_number: financingDetails.approval_number || '',
    down_payment: financingDetails.down_payment || '',
    contract_duration: financingDetails.contract_duration || '',
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <CreditCard className="h-4 w-4" />
          Detalii Finanțare
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="financier" className="text-sm">
            Finanțator
          </Label>
          <Input
            id="financier"
            placeholder="Ex: BRD, ING..."
            value={form.financier}
            onChange={(e) => setForm({ ...form, financier: e.target.value })}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="approval_number" className="text-sm">
            Nr. aprobare
          </Label>
          <Input
            id="approval_number"
            placeholder="Nr. aprobare credit"
            value={form.approval_number}
            onChange={(e) => setForm({ ...form, approval_number: e.target.value })}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="down_payment" className="text-sm">
            Avans
          </Label>
          <Input
            id="down_payment"
            type="number"
            placeholder="0"
            value={form.down_payment}
            onChange={(e) => setForm({ ...form, down_payment: e.target.value })}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contract_duration" className="text-sm">
            Durată contract
          </Label>
          <Input
            id="contract_duration"
            placeholder="Ex: 60 luni"
            value={form.contract_duration}
            onChange={(e) => setForm({ ...form, contract_duration: e.target.value })}
            disabled={disabled}
          />
        </div>
        <Button
          className="w-full gap-1.5"
          size="sm"
          disabled={disabled || isPending}
          onClick={() => onSave(form)}
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvează
        </Button>
      </CardContent>
    </Card>
  );
};

const SaleExtrasCard = ({
  extras,
  onToggle,
  isPending,
}: {
  extras: string[];
  onToggle: (extra: string, checked: boolean) => void;
  isPending: boolean;
}) => (
  <Card>
    <CardHeader className="pb-3">
      <CardTitle className="text-base flex items-center gap-2">
        <Package className="h-4 w-4" />
        Produse adiționale
      </CardTitle>
    </CardHeader>
    <CardContent className="space-y-2.5">
      {SALE_EXTRAS.map((extra) => {
        const id = `extra-${extra.replace(/\s+/g, '-').toLowerCase()}`;
        return (
          <label
            key={extra}
            htmlFor={id}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <Checkbox
              id={id}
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
              const id = `extra-custom-${extra.replace(/\s+/g, '-').toLowerCase()}`;
              return (
                <label
                  key={extra}
                  htmlFor={id}
                  className="flex items-center gap-2.5 cursor-pointer group"
                >
                  <Checkbox
                    id={id}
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
    </CardContent>
  </Card>
);

const InfoRow = ({
  label,
  value,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) => {
  if (value == null || value === '' || value === '—') return null;
  return (
    <div className="flex items-start justify-between py-1.5">
      <span className="text-sm text-muted-foreground shrink-0">{label}</span>
      <span className={cn('text-sm font-medium text-right max-w-[60%]', mono && 'font-mono')}>
        {value}
      </span>
    </div>
  );
};

const EmptyTabState = ({ icon: Icon, message }: { icon: typeof FileText; message: string }) => (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    <div className="rounded-full bg-muted p-3">
      <Icon className="h-8 w-8 text-muted-foreground" />
    </div>
    <p className="mt-3 text-sm text-muted-foreground">{message}</p>
  </div>
);

interface TimelineItem {
  id: string;
  color: string;
  text: string;
  subtitle?: string | null;
  date: Date;
}

const UnifiedTimeline = ({
  sale,
  activityLog,
}: {
  sale: SaleWithRelations;
  activityLog: any[];
}) => {
  // Build milestone entries from sale dates
  const milestones: TimelineItem[] = [];

  milestones.push({
    id: 'created',
    color: 'bg-primary',
    text: 'Vânzare creată',
    date: new Date(sale.created_at),
  });

  if (sale.contract_signed_at) {
    milestones.push({
      id: 'contract',
      color: 'bg-blue-500',
      text: 'Contract semnat',
      date: new Date(sale.contract_signed_at),
    });
  }

  if (sale.first_payment_at) {
    milestones.push({
      id: 'first_payment',
      color: 'bg-amber-500',
      text: 'Prima plată',
      date: new Date(sale.first_payment_at),
    });
  }

  if (sale.fully_paid_at) {
    milestones.push({
      id: 'fully_paid',
      color: 'bg-green-500',
      text: 'Plată integrală',
      date: new Date(sale.fully_paid_at),
    });
  }

  if (sale.actual_delivery_date) {
    milestones.push({
      id: 'delivered',
      color: 'bg-green-600',
      text: 'Livrat',
      date: new Date(sale.actual_delivery_date),
    });
  }

  if (sale.cancelled_at) {
    milestones.push({
      id: 'cancelled',
      color: 'bg-red-500',
      text: 'Anulat',
      subtitle: sale.cancellation_reason,
      date: new Date(sale.cancelled_at),
    });
  }

  // Convert activity log entries
  const logEntries: TimelineItem[] = activityLog.map((entry) => ({
    id: entry.id,
    color:
      entry.entity_type === 'sale'
        ? 'bg-primary'
        : entry.entity_type === 'sale_payments'
          ? 'bg-amber-500'
          : entry.entity_type === 'tasks'
            ? 'bg-blue-500'
            : 'bg-muted-foreground',
    text: entry.description || '',
    subtitle: entry.user_name || null,
    date: new Date(entry.created_at),
  }));

  // Merge and sort descending (newest first)
  const allItems = [...milestones, ...logEntries].sort(
    (a, b) => b.date.getTime() - a.date.getTime()
  );

  if (allItems.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-8">
        Nicio activitate înregistrată.
      </p>
    );
  }

  return (
    <div className="relative pl-6 space-y-4">
      <div className="absolute left-2 top-2 bottom-2 w-px bg-border" />
      {allItems.map((item) => (
        <div key={item.id} className="relative flex items-start gap-3">
          <div
            className={`absolute -left-6 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background ${item.color}`}
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm">{item.text}</p>
            <p className="text-xs text-muted-foreground">
              {item.subtitle && <span>{item.subtitle} &middot; </span>}
              {safeFormatDate(item.date.toISOString(), 'dd MMM yyyy, HH:mm')}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
};
