import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isPast } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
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
  FileText,
  Flag,
  Gauge,
  Hash,
  History,
  Info,
  ListTodo,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Pencil,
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
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import { LogCommunicationDialog } from '@/components/customers/CustomerCommunicationTab';
import { CustomerTypeBadge } from '@/components/customers/CustomerTypeBadge';
import { LeadStatusBadge } from '@/components/customers/LeadStatusBadge';
import {
  DetailPageLayout,
  DetailPageHeader,
  useDetailPageTabs,
  type SidebarSection,
  type StatusOption,
  type HeaderAction,
  type KPICardConfig,
  kpiColors,
} from '@/components/detail-pages';
import { AddPaymentDialog } from '@/components/sales/AddPaymentDialog';
import { EtransportCard } from '@/components/sales/EtransportCard';
import {
  PaymentActionButtons,
  PaymentViewEditDialog,
} from '@/components/sales/PaymentViewEditDialog';
import { FinancialBadge, SaleStatusBadge } from '@/components/sales/SaleStatusBadge';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';
import {
  CHANNEL_LABELS,
  DIRECTION_LABELS,
  useCommunicationLogs,
} from '@/hooks/useCommunicationLogs';
import { CONTRACT_STATUSES, getContractTypeInfo } from '@/hooks/useContracts';
import { PAYMENT_METHODS, useSalePayments } from '@/hooks/useSalePayments';
import { useSalePdfGenerator } from '@/hooks/useSalePdfGenerator';
import { SALE_STATUSES, type SaleWithRelations, useDeleteSaleMutation } from '@/hooks/useSales';
import { TASK_PRIORITIES, TASK_TYPES, useTasks } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { logActivity } from '@/lib/activityLogger';
import { translateDbError } from '@/lib/translateDbError';
import { cn, safeFormatDate } from '@/lib/utils';

/* ── constants ── */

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

const VALID_TABS = [
  'info',
  'note',
  'activitate',
  'plati',
  'documente',
  'facturi',
  'finantare',
  'checklist',
  'etransport',
  'sarcini',
];

const statusTriggerColors: Record<string, string> = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200',
  indigo: 'bg-indigo-100 text-indigo-700 border-indigo-200 hover:bg-indigo-200',
  yellow: 'bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-200',
  orange: 'bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-200',
  emerald: 'bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-200',
  teal: 'bg-teal-100 text-teal-700 border-teal-200 hover:bg-teal-200',
  green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
  red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
  amber: 'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200',
  blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  purple: 'bg-purple-100 text-purple-700 border-purple-200 hover:bg-purple-200',
  cyan: 'bg-cyan-100 text-cyan-700 border-cyan-200 hover:bg-cyan-200',
  gray: 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
};

/* ══════════════════════════════════════════════════════════════════ */

export default function SaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // Guard: non-UUID ids
  if (id && !UUID_REGEX.test(id)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <p className="text-muted-foreground">ID de vânzare invalid.</p>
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

  /* ── tab navigation (shared hook) ── */
  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });

  /* ── UI state ── */
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deliverConfirm, setDeliverConfirm] = useState(false);
  const [paymentDialog, setPaymentDialog] = useState<{
    payment: any;
    mode: 'view' | 'edit';
  } | null>(null);
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [isCommDialogOpen, setIsCommDialogOpen] = useState(false);

  /* ── auth & formatting ── */
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const fmt = useCurrencyFormat();

  /* ══════════ queries ══════════ */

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
        .is('deleted_at', null)
        .single();
      if (error) throw error;
      return data as SaleWithRelations;
    },
    enabled: !!id,
  });

  const { payments, addPayment, deletePayment } = useSalePayments(id);
  const generateProcesVerbal = useSalePdfGenerator();
  const deleteSaleMutation = useDeleteSaleMutation();
  const { logs: commLogs } = useCommunicationLogs(sale?.customer?.id ?? null);
  const latestComm = commLogs[0] ?? null;
  const { addTask } = useTasks();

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
    enabled: !!id,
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
        .is('deleted_at', null)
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

  const { data: saleInvoices = [] } = useQuery({
    queryKey: ['sale-invoices', id],
    queryFn: async () => {
      if (!id || !profile?.dealership_id) return [];
      const { data, error } = await supabase
        .from('invoices')
        .select('id, invoice_number, total_with_vat, anaf_status, issue_date, due_date')
        .eq('sale_id', id)
        .eq('dealership_id', profile.dealership_id)
        .is('deleted_at', null)
        .order('issue_date', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!id && !!profile?.dealership_id,
  });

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

  /* ══════════ mutations ══════════ */

  const updatePayment = useMutation({
    mutationFn: async ({ paymentId, data }: { paymentId: string; data: any }) => {
      const { error } = await supabase.from('sale_payments').update(data).eq('id', paymentId);
      if (error) throw error;
      return data;
    },
    onSuccess: async (data) => {
      if (profile) {
        await logActivity({
          actionType: 'update',
          entityType: 'sale_payments',
          entityId: id,
          customerId: sale?.customer?.id,
          carId: sale?.car?.id,
          description: `Plată editată: ${fmt(Number(data.amount))}`,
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
      if (profile) {
        await logActivity({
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

  /* ── handlers ── */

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

  const handleDelete = async () => {
    if (!id) return;
    try {
      await deleteSaleMutation.mutateAsync(id);
      navigate('/sales');
    } catch {
      // error handled by mutation
    }
  };

  /* ── derived values ── */

  const financial = sale
    ? (sale.substatus as Record<string, string>)?.financial || 'unpaid'
    : 'unpaid';
  const customerName = sale?.customer
    ? sale.customer.customer_type === 'business'
      ? sale.customer.company_name
      : `${sale.customer.first_name || ''} ${sale.customer.last_name || ''}`.trim()
    : '—';
  const carLabel = sale?.car ? `${sale.car.make} ${sale.car.model} ${sale.car.year || ''}` : '—';
  const carSpecs = sale?.car
    ? [
        sale.car.horsepower ? `${sale.car.horsepower} CP` : null,
        sale.car.transmission,
        sale.car.fuel_type,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const checkedCount = sale
    ? CHECKLIST_ITEMS.filter((item) => sale[item.key as keyof typeof sale] === true).length
    : 0;
  const progress = Math.round((checkedCount / CHECKLIST_ITEMS.length) * 100);
  const isTerminal = sale?.status === 'delivered' || sale?.status === 'cancelled';
  const canDeliver = sale
    ? checkedCount === CHECKLIST_ITEMS.length &&
      ((sale.remaining_amount || 0) <= 0 || sale.is_financially_secured) &&
      !isTerminal
    : false;
  const canGeneratePV = sale?.status === 'delivered' || sale?.status === 'ready';
  const existingPvr = relatedContracts.find(
    (c: { document_type: string }) => c.document_type === 'pvr'
  );
  const titleDisplay = `${customerName} — ${carLabel}`.trim();
  const incompleteChecklist = CHECKLIST_ITEMS.length - checkedCount;

  /* ── Status options for DetailPageHeader ── */
  const statusOptions: StatusOption[] = SALE_STATUSES.map((s) => {
    const baseColor = s.color.match(/bg-(\w+)-100/)?.[1] || 'gray';
    return {
      value: s.value,
      label: s.label,
      triggerClass: statusTriggerColors[baseColor],
    };
  });

  /* ── Secondary actions for DetailPageHeader ── */
  const secondaryActions: HeaderAction[] = [
    {
      label: 'Adaugă Plată',
      icon: Banknote,
      onClick: () => changeTab('plati'),
      visibleStatuses: SALE_STATUSES.filter((s) => s.value !== 'cancelled').map((s) => s.value),
    },
    {
      label: 'Generează Factură',
      icon: Receipt,
      onClick: () => navigate(`/facturi/new?saleId=${id}`),
    },
    {
      label: 'Creează Contract',
      icon: FileText,
      onClick: () =>
        navigate(`/documente/generator?customerId=${sale?.customer?.id}&carId=${sale?.car?.id}`),
    },
    {
      label: 'Generează Proces Verbal',
      icon: Printer,
      onClick: () => {
        if (id) generateProcesVerbal.mutate({ saleId: id });
      },
      disabled: generateProcesVerbal.isPending,
      visibleStatuses: ['delivered', 'ready'],
    },
    {
      label: 'Adaugă Task',
      icon: ListTodo,
      onClick: () => setIsTaskFormOpen(true),
    },
    {
      label: 'Log comunicare',
      icon: Phone,
      onClick: () => setIsCommDialogOpen(true),
    },
    {
      label: 'Șterge vânzare',
      icon: Trash2,
      onClick: () => setShowDeleteDialog(true),
      destructive: true,
    },
  ];

  /* ── Extra controls (phone + email buttons) ── */
  const extraControls = sale?.customer ? (
    <>
      {sale.customer.phone && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a
            href={`tel:${sale.customer.phone.replace(/[^0-9+\-]/g, '')}`}
            aria-label="Sună clientul"
          >
            <Phone className="h-4 w-4" />
          </a>
        </Button>
      )}
      {sale.customer.email && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a href={`mailto:${encodeURIComponent(sale.customer.email)}`} aria-label="Trimite email">
            <Mail className="h-4 w-4" />
          </a>
        </Button>
      )}
    </>
  ) : null;

  /* ── Header identity slot ── */
  const headerIdentity = sale ? (
    <>
      <SaleStatusBadge status={sale.status} className="h-6 text-xs shrink-0" />
      <h1 className="text-xl font-bold truncate">{titleDisplay}</h1>
      <FinancialBadge financial={financial} className="h-6 text-xs shrink-0" />
    </>
  ) : null;

  /* ── Sidebar sections ── */
  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        { id: 'notes', label: 'Note', Icon: MessageSquare },
        { id: 'activity', label: 'Activitate', Icon: History },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [
        { id: 'payments', label: 'Plăți', Icon: Banknote, count: payments.length || undefined },
        {
          id: 'documents',
          label: 'Documente',
          Icon: FileText,
          count: relatedContracts.length || undefined,
        },
        {
          id: 'invoices',
          label: 'Facturi',
          Icon: Receipt,
          count: saleInvoices.length || undefined,
        },
        { id: 'financing', label: 'Finanțare', Icon: CreditCard },
      ],
    },
    {
      key: 'livrare',
      label: 'Livrare',
      items: [
        {
          id: 'checklist',
          label: 'Checklist',
          Icon: ClipboardList,
          alertCount: incompleteChecklist || undefined,
        },
        { id: 'etransport', label: 'e-Transport', Icon: Truck },
      ],
    },
    {
      key: 'interactiuni',
      label: 'Interacțiuni',
      items: [
        { id: 'tasks', label: 'Sarcini', Icon: ListTodo, count: saleTasks.length || undefined },
      ],
    },
  ];

  /* ── KPI configs ── */
  const kpiConfigs: Record<string, KPICardConfig[]> = {
    default: [
      {
        label: 'Preț total',
        value: sale ? fmt(sale.sale_price) : '—',
        icon: Banknote,
        iconBg: kpiColors.blue.bg,
        iconColor: kpiColors.blue.text,
      },
      {
        label: 'Achitat',
        value: sale ? fmt(sale.total_paid) : '—',
        icon: Banknote,
        iconBg: kpiColors.emerald.bg,
        iconColor: kpiColors.emerald.text,
      },
      {
        label: 'Rest de plată',
        value: sale ? fmt(sale.remaining_amount || 0) : '—',
        icon: Banknote,
        iconBg: (sale?.remaining_amount || 0) > 0 ? kpiColors.red.bg : kpiColors.green.bg,
        iconColor: (sale?.remaining_amount || 0) > 0 ? kpiColors.red.text : kpiColors.green.text,
      },
      {
        label: 'Nr. facturi',
        value: String(saleInvoices.length),
        icon: Receipt,
        iconBg: kpiColors.purple.bg,
        iconColor: kpiColors.purple.text,
        onClick: () => changeTab('facturi'),
      },
    ],
  };

  /* ── Tab content definitions ── */
  const tabContents = sale
    ? [
        {
          id: 'info',
          content: (
            <div className="grid gap-5 md:grid-cols-2">
              {/* Client Card */}
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <div className="flex items-center justify-between mb-3">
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
                      className="h-6 w-6"
                      onClick={() => navigate(`/customers/${sale.customer?.id}`)}
                      aria-label="Deschide profil client"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{customerName}</span>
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
                        href={`mailto:${sale.customer.email}`}
                        className="hover:underline truncate"
                      >
                        {sale.customer.email}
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
                </div>
              </div>

              {/* Car Card */}
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Car className="h-4 w-4 text-primary" />
                    Mașină
                  </h3>
                  {sale.car && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => navigate(`/cars/${sale.car?.id}`)}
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
                        <CreditCard className="h-3 w-3 shrink-0" /> {fmt(sale.car.list_price)}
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
                </div>
              </div>

              {/* Sale Details */}
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Info className="h-4 w-4 text-primary" />
                  Detalii Vânzare
                </h3>
                <div className="space-y-0">
                  <InfoRow label="Agent" value={sale.agent?.full_name} />
                  <InfoRow label="Metodă plată" value={sale.payment_method || '—'} />
                  <InfoRow label="Tip vânzare" value={sale.sale_type || 'retail'} />
                  <InfoRow label="Finanțare" value={sale.financing_provider || null} />
                  <InfoRow label="Creat" value={safeFormatDate(sale.created_at, 'dd MMM yyyy')} />
                  {sale.updated_at && sale.updated_at !== sale.created_at && (
                    <InfoRow
                      label="Actualizat"
                      value={safeFormatDate(sale.updated_at, 'dd MMM yyyy')}
                    />
                  )}
                </div>
              </div>

              {/* Financial Summary */}
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Banknote className="h-4 w-4 text-primary" />
                  Sumar Financiar
                </h3>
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

              {/* Trade-in */}
              {sale.trade_in_car_id && (
                <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Car className="h-4 w-4 text-primary" />
                      Trade-in
                    </h3>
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

              {/* Service Orders */}
              {saleServiceOrders.length > 0 && (
                <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-primary" />
                    Service ({saleServiceOrders.length})
                  </h3>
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
                            <p className="text-sm font-medium">{fmt(so.total_amount || 0)}</p>
                            <p className="text-xs text-muted-foreground">
                              {so.reception_date
                                ? format(new Date(so.reception_date), 'dd MMM yyyy', { locale: ro })
                                : ''}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Test Drives */}
              {saleTestDrives.length > 0 && (
                <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <CarFront className="h-4 w-4 text-primary" />
                    Test Drive ({saleTestDrives.length})
                  </h3>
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
                              ? format(new Date(td.test_drive_date), 'dd MMM yyyy', { locale: ro })
                              : '—'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Cancellation */}
              {sale.status === 'cancelled' && (
                <div className="rounded-xl border border-destructive/30 bg-gradient-to-b from-destructive/5 to-transparent p-5 md:col-span-2">
                  <h3 className="text-sm font-semibold mb-3 text-destructive">Anulare</h3>
                  <InfoRow
                    label="Anulat la"
                    value={safeFormatDate(sale.cancelled_at, 'dd MMMM yyyy, HH:mm')}
                  />
                  <InfoRow label="Motiv" value={sale.cancellation_reason} />
                </div>
              )}

              {/* Notes */}
              {sale.notes && (
                <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 md:col-span-2">
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-primary" />
                    Note
                  </h3>
                  <p className="text-sm whitespace-pre-line break-words">{sale.notes}</p>
                </div>
              )}

              {/* Latest communication */}
              {latestComm && (
                <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 md:col-span-2">
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <Phone className="h-4 w-4 text-primary" />
                    Ultima comunicare
                  </h3>
                  <div className="text-sm space-y-1">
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
                  </div>
                </div>
              )}
            </div>
          ),
        },
        {
          id: 'notes',
          content: sale.notes ? (
            <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
              <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary" />
                Note vânzare
              </h3>
              <p className="text-sm whitespace-pre-line break-words">{sale.notes}</p>
            </div>
          ) : (
            <EmptyTabState icon={MessageSquare} message="Nicio notă pentru această vânzare." />
          ),
        },
        {
          id: 'activity',
          content: (
            <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                <History className="h-4 w-4 text-primary" />
                Istoric Activitate
              </h3>
              <UnifiedTimeline sale={sale} activityLog={activityLog} />
            </div>
          ),
        },
        {
          id: 'payments',
          content: (
            <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Banknote className="h-4 w-4 text-primary" />
                  Plăți ({payments.length})
                </h3>
                {sale.status !== 'cancelled' && (
                  <AddPaymentDialog
                    addPayment={addPayment}
                    remainingAmount={sale.remaining_amount || 0}
                  />
                )}
              </div>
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
                            {p.type === 'refund' ? '- ' : '+ '}
                            {fmt(p.amount)}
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
                                  if (profile) {
                                    await logActivity({
                                      actionType: 'delete',
                                      entityType: 'sale_payments',
                                      entityId: id,
                                      customerId: sale?.customer?.id,
                                      carId: sale?.car?.id,
                                      description: `Plată ștearsă: ${fmt(p.amount)}`,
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
            </div>
          ),
        },
        {
          id: 'documents',
          content: (
            <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  Documente asociate ({relatedContracts.length})
                </h3>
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
              {relatedContracts.length === 0 ? (
                <EmptyTabState icon={FileText} message="Niciun document asociat." />
              ) : (
                <div className="space-y-2">
                  {relatedContracts.map((contract) => {
                    const typeInfo = getContractTypeInfo(contract.document_type);
                    const statusInfo = CONTRACT_STATUSES.find((s) => s.value === contract.status);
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
            </div>
          ),
        },
        {
          id: 'invoices',
          content: (
            <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-primary" />
                  Facturi ({saleInvoices.length})
                </h3>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 text-xs"
                  onClick={() => navigate(`/facturi/new?saleId=${id}`)}
                >
                  <Plus className="h-3 w-3" />
                  Generează factură
                </Button>
              </div>
              {saleInvoices.length === 0 ? (
                <EmptyTabState icon={Receipt} message="Nicio factură pentru această vânzare." />
              ) : (
                <div className="space-y-2">
                  {saleInvoices.map((inv: any) => {
                    const anafLabels: Record<string, string> = {
                      draft: 'Draft',
                      xml_generated: 'XML generat',
                      sent: 'Trimis',
                      accepted: 'Acceptat',
                      rejected: 'Respins',
                      error: 'Eroare',
                    };
                    const isOverdue =
                      inv.due_date &&
                      !['accepted'].includes(inv.anaf_status || '') &&
                      isPast(new Date(inv.due_date));
                    return (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between p-2.5 rounded-md border hover:bg-muted/50 cursor-pointer transition-colors"
                        onClick={() => navigate(`/facturi/${inv.id}`)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') navigate(`/facturi/${inv.id}`);
                        }}
                        tabIndex={0}
                        role="button"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Receipt className="h-4 w-4 text-muted-foreground shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {inv.invoice_number || '—'}
                            </p>
                            <p
                              className={cn(
                                'text-xs text-muted-foreground',
                                isOverdue && 'text-red-600'
                              )}
                            >
                              {safeFormatDate(inv.issue_date, 'dd MMM yyyy')}
                              {inv.due_date &&
                                ` · Scadent: ${safeFormatDate(inv.due_date, 'dd MMM yyyy')}`}
                              {isOverdue && ' · Depășit'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-medium">
                            {fmt(inv.total_with_vat || 0)}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {anafLabels[inv.anaf_status] || inv.anaf_status || 'Draft'}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ),
        },
        {
          id: 'financing',
          content: (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Status Finanțare
                </h3>
                <div className="space-y-0">
                  <InfoRow label="Finanțator" value={sale.financing_provider || null} />
                  <InfoRow label="Metodă plată" value={sale.payment_method || null} />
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
                </div>
              </div>
              <FinancingDetailsCard
                financingDetails={(sale.financing_details as Record<string, string>) || {}}
                onSave={(details) => saveFinancingDetails.mutate(details)}
                isPending={saveFinancingDetails.isPending}
                disabled={isTerminal}
              />
            </div>
          ),
        },
        {
          id: 'checklist',
          content: (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" />
                    Checklist ({checkedCount}/{CHECKLIST_ITEMS.length})
                  </h3>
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
              </div>
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Truck className="h-4 w-4 text-primary" />
                  Status Livrare
                </h3>
                <div className="space-y-0">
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
                </div>
                {canDeliver && (
                  <>
                    <Separator className="my-3" />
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
                    <Separator className="my-3" />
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
              </div>
            </div>
          ),
        },
        {
          id: 'etransport',
          content:
            sale.delivery_type === 'transport' ? (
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
            ) : (
              <EmptyTabState
                icon={Truck}
                message="e-Transport nu este necesar pentru acest tip de livrare."
              />
            ),
        },
        {
          id: 'tasks',
          content: (
            <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <ListTodo className="h-4 w-4 text-primary" />
                  Task-uri ({saleTasks.length})
                </h3>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 text-xs"
                  onClick={() => setIsTaskFormOpen(true)}
                >
                  <Plus className="h-3 w-3" />
                  Adaugă Task
                </Button>
              </div>
              {saleTasks.length === 0 ? (
                <EmptyTabState icon={ListTodo} message="Niciun task pentru această vânzare." />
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
                        onClick={() => navigate(`/tasks/${task.id}`)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') navigate(`/tasks/${task.id}`);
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
            </div>
          ),
        },
      ]
    : [];

  /* ══════════════════════════ RENDER ══════════════════════════ */

  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!!sale}
        notFoundRedirect="/sales"
        notFoundMessage="Vânzarea nu a fost găsită."
        header={
          <DetailPageHeader
            backTo="/sales"
            backLabel="Înapoi la vânzări"
            identity={headerIdentity}
            status={sale?.status ?? 'prospect'}
            statusOptions={statusOptions}
            onStatusChange={(v) => {
              if (v === 'delivered') {
                setDeliverConfirm(true);
              } else {
                changeStatus.mutate(v);
              }
            }}
            isStatusDisabled={changeStatus.isPending}
            primaryAction={{
              label: 'Editează',
              icon: Pencil,
              onClick: () => navigate(`/sales/${id}/edit`),
            }}
            secondaryActions={secondaryActions}
            extraControls={extraControls}
          />
        }
        sidebarSections={sidebarSections}
        sidebarStorageKey="sale-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={kpiConfigs}
        tabs={tabContents}
      />

      {/* ── DIALOGS ── */}

      {paymentDialog && (
        <PaymentViewEditDialog
          payment={paymentDialog.payment}
          mode={paymentDialog.mode}
          onClose={() => setPaymentDialog(null)}
          onSave={(paymentId, data) => updatePayment.mutate({ paymentId, data })}
          isSaving={updatePayment.isPending}
        />
      )}

      <AlertDialog open={deliverConfirm} onOpenChange={setDeliverConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare livrare</AlertDialogTitle>
            <AlertDialogDescription>
              Marchezi această vânzare ca livrată? Verifică că toate condițiile sunt îndeplinite
              (checklist complet, plata integrală).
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
              {changeStatus.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Confirmă
              livrarea
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți vânzarea <strong>{titleDisplay}</strong>? Această acțiune nu
              poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteSaleMutation.isPending}
            >
              {deleteSaleMutation.isPending ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TaskFormDialog
        open={isTaskFormOpen}
        onOpenChange={setIsTaskFormOpen}
        onSubmit={handleTaskFormSubmit}
        isSubmitting={addTask.isPending}
        fixedCustomerId={sale?.customer?.id}
        fixedCarId={sale?.car?.id}
      />

      {sale?.customer?.id && (
        <LogCommunicationDialog
          open={isCommDialogOpen}
          onOpenChange={setIsCommDialogOpen}
          customerId={sale.customer.id}
          saleId={id}
        />
      )}
    </>
  );
}

/* ═══════════════════════ Helper Components ═══════════════════════ */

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
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
        <CreditCard className="h-4 w-4 text-primary" />
        Detalii Finanțare
      </h3>
      <div className="space-y-3">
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
      </div>
    </div>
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
  <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
    <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
      <Package className="h-4 w-4 text-primary" />
      Produse adiționale
    </h3>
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
  const milestones: TimelineItem[] = [
    { id: 'created', color: 'bg-primary', text: 'Vânzare creată', date: new Date(sale.created_at) },
  ];
  if (sale.contract_signed_at)
    milestones.push({
      id: 'contract',
      color: 'bg-blue-500',
      text: 'Contract semnat',
      date: new Date(sale.contract_signed_at),
    });
  if (sale.first_payment_at)
    milestones.push({
      id: 'first_payment',
      color: 'bg-amber-500',
      text: 'Prima plată',
      date: new Date(sale.first_payment_at),
    });
  if (sale.fully_paid_at)
    milestones.push({
      id: 'fully_paid',
      color: 'bg-green-500',
      text: 'Plată integrală',
      date: new Date(sale.fully_paid_at),
    });
  if (sale.actual_delivery_date)
    milestones.push({
      id: 'delivered',
      color: 'bg-green-600',
      text: 'Livrat',
      date: new Date(sale.actual_delivery_date),
    });
  if (sale.cancelled_at)
    milestones.push({
      id: 'cancelled',
      color: 'bg-red-500',
      text: 'Anulat',
      subtitle: sale.cancellation_reason,
      date: new Date(sale.cancelled_at),
    });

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
  const allItems = [...milestones, ...logEntries].sort(
    (a, b) => b.date.getTime() - a.date.getTime()
  );

  if (allItems.length === 0)
    return (
      <p className="text-sm text-muted-foreground text-center py-8">
        Nicio activitate înregistrată.
      </p>
    );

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
