import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Loader2, Package, Pencil, Printer, Truck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { LogCommunicationDialog } from '@/components/customers/LogCommunicationDialog';
import {
  ActivityFeed,
  DetailPageHeader,
  DetailPageLayout,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { EmptyTabState, InfoRow } from '@/components/sales/detail/SaleDetailFields';
import {
  SaleDocumentsTab,
  type SaleRelatedContract,
} from '@/components/sales/detail/SaleDocumentsTab';
import { SaleFinanceTab } from '@/components/sales/detail/SaleFinanceTab';
import { SaleInfoTab } from '@/components/sales/detail/SaleInfoTab';
import {
  SaleInvoicesTab,
  type SaleRelatedInvoice,
} from '@/components/sales/detail/SaleInvoicesTab';
import { SalePaymentsTab } from '@/components/sales/detail/SalePaymentsTab';
import { type SaleRelatedTask, SaleTasksTab } from '@/components/sales/detail/SaleTasksTab';
import { EtransportCard } from '@/components/sales/EtransportCard';
import { PaymentViewEditDialog } from '@/components/sales/PaymentViewEditDialog';
import { SaleNotesTab } from '@/components/sales/SaleNotesTab';
import { TaskFormDialog, type TaskFormValues } from '@/components/tasks/TaskFormDialog';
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
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { useCommunicationLogs } from '@/hooks/useCommunicationLogs';
import { useSaleNotes } from '@/hooks/useSaleNotes';
import { type SalePayment, useSalePayments } from '@/hooks/useSalePayments';
import { SALE_STATUSES, type SaleWithRelations, useDeleteSaleMutation } from '@/hooks/useSales';
import { useServerPdfGenerate } from '@/hooks/useServerPdf';
import { useTasks } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { translateDbError } from '@/lib/translateDbError';
import { safeFormatDate } from '@/lib/utils';
import { useSaleDetailPageHeader } from './useSaleDetailPageHeader';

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

/* ══════════════════════════════════════════════════════════════════ */

export default function SaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  /* ── tab navigation (shared hook) ── */
  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });

  /* ── UI state ── */
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deliverConfirm, setDeliverConfirm] = useState(false);
  const [paymentDialog, setPaymentDialog] = useState<{
    payment: SalePayment;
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
  const generateProcesVerbal = useServerPdfGenerate();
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

  const {
    data: activityLog = [],
    isLoading: activityLoading,
    error: activityError,
  } = useQuery({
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

  const { totalCount: saleNotesCount } = useSaleNotes(id ?? null, {
    enabled: !!id,
  });

  /* ══════════ mutations ══════════ */

  const updatePayment = useMutation({
    mutationFn: async ({ paymentId, data }: { paymentId: string; data: Partial<SalePayment> }) => {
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
          description:
            data.amount != null ? `Plată editată: ${fmt(Number(data.amount))}` : 'Plată editată',
          metadata: { sale_id: id },
        });
      }
      toast.success('Plată actualizată.');
      queryClient.invalidateQueries({ queryKey: ['sale-payments', profile?.dealership_id, id] });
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
      const newLabel = SALE_STATUSES.find((s) => s.value === newStatus)?.label || newStatus;
      if (profile) {
        await logActivity({
          actionType: 'status_change',
          entityType: 'sale',
          entityId: id,
          customerId: sale?.customer?.id,
          carId: sale?.car?.id,
          description: `Vânzare actualizată: ${newLabel}`,
          metadata: { sale_id: id, old_status: sale?.status, new_status: newStatus },
        });
      }
      if (newStatus === 'delivered') {
        toast.success('Vânzare livrată! Generează Procesul Verbal?', {
          duration: 10000,
          action: {
            label: 'Generează',
            onClick: () => {
              if (id)
                generateProcesVerbal.mutate({
                  entityType: 'sale',
                  entityId: id,
                  documentType: 'proces_verbal',
                });
            },
          },
        });
      }
      // INV-50: status-change toast is fired by DetailPageHeader; mutation stays silent.
      refetch();
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['sale-activity-log', id] });
    },
    onError: (err) => {
      toast.error(translateDbError(err.message) || 'Nu s-a putut actualiza statusul.');
    },
  });

  /* ── handlers ── */

  const handleTaskFormSubmit = async (formData: TaskFormValues) => {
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
      navigate('/vanzari');
    } catch {
      // error handled by mutation
    }
  };

  const handleDeletePayment = (payment: SalePayment) => {
    deletePayment.mutate(payment.id, {
      onSuccess: async () => {
        if (!profile) return;
        await logActivity({
          actionType: 'delete',
          entityType: 'sale_payments',
          entityId: id,
          customerId: sale?.customer?.id,
          carId: sale?.car?.id,
          description: `Plată ștearsă: ${fmt(payment.amount)}`,
          metadata: { sale_id: id },
        });
        queryClient.invalidateQueries({ queryKey: ['sale-activity-log', id] });
      },
    });
  };

  /* ── derived values ── */

  const financial = sale
    ? (sale.substatus as Record<string, string>)?.financial || 'unpaid'
    : 'unpaid';
  const customerName = sale?.customer
    ? sale.customer.customer_type === 'business'
      ? sale.customer.company_name || '—'
      : `${sale.customer.first_name || ''} ${sale.customer.last_name || ''}`.trim() || '—'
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
  const incompleteChecklist = CHECKLIST_ITEMS.length - checkedCount;

  const {
    titleDisplay,
    statusOptions,
    secondaryActions,
    extraControls,
    headerIdentity,
    sidebarSections,
    kpiConfigs,
  } = useSaleDetailPageHeader({
    sale,
    financial,
    customerName,
    carLabel,
    canDeliver,
    saleNotesCount,
    paymentsCount: payments.length,
    contractsCount: relatedContracts.length,
    invoicesCount: saleInvoices.length,
    incompleteChecklist,
    tasksCount: saleTasks.length,
    fmt,
    onPaymentsClick: () => changeTab('plati'),
    onInvoicesClick: () => changeTab('facturi'),
    onGenerateInvoiceClick: () => navigate(`/facturi/nou?saleId=${id}`),
    onCreateContractClick: () =>
      navigate(`/documente/generator?customerId=${sale?.customer?.id}&carId=${sale?.car?.id}`),
    onGenerateProcesVerbalClick: () => {
      if (id) {
        generateProcesVerbal.mutate({
          entityType: 'sale',
          entityId: id,
          documentType: 'proces_verbal',
        });
      }
    },
    isGeneratingProcesVerbal: generateProcesVerbal.isPending,
    onAddTaskClick: () => setIsTaskFormOpen(true),
    onLogCommunicationClick: () => setIsCommDialogOpen(true),
    onDeleteClick: () => setShowDeleteDialog(true),
  });

  // Guard: non-UUID ids (placed after all hooks to respect Rules of Hooks)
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

  /* ── Tab content definitions ── */
  const tabContents = sale
    ? [
        {
          id: 'info',
          content: (
            <SaleInfoTab
              sale={sale}
              customerName={customerName}
              carLabel={carLabel}
              carSpecs={carSpecs}
              latestComm={latestComm}
              onSaveFinancingDetails={(details) => saveFinancingDetails.mutate(details)}
              isSavingFinancingDetails={saveFinancingDetails.isPending}
            />
          ),
        },
        {
          id: 'note',
          content: <SaleNotesTab saleId={sale.id} enabled={activeTab === 'note'} />,
        },
        {
          id: 'activitate',
          content: (
            <ActivityFeed entries={activityLog} isLoading={activityLoading} error={activityError} />
          ),
        },
        {
          id: 'plati',
          content: (
            <SalePaymentsTab
              saleStatus={sale.status}
              remainingAmount={sale.remaining_amount || 0}
              payments={payments}
              addPayment={addPayment}
              onViewPayment={(payment) => setPaymentDialog({ payment, mode: 'view' })}
              onEditPayment={(payment) => setPaymentDialog({ payment, mode: 'edit' })}
              onDeletePayment={handleDeletePayment}
            />
          ),
        },
        {
          id: 'documente',
          content: (
            <SaleDocumentsTab
              customerId={sale.customer?.id}
              carId={sale.car?.id}
              contracts={relatedContracts as SaleRelatedContract[]}
            />
          ),
        },
        {
          id: 'facturi',
          content: <SaleInvoicesTab saleId={id} invoices={saleInvoices as SaleRelatedInvoice[]} />,
        },
        {
          id: 'finantare',
          content: (
            <SaleFinanceTab
              sale={sale}
              isTerminal={isTerminal}
              isTogglingFinanciallySecured={toggleFinanciallySecured.isPending}
              onToggleFinanciallySecured={(value) => toggleFinanciallySecured.mutate(value)}
              onSaveFinancingDetails={(details) => saveFinancingDetails.mutate(details)}
              isSavingFinancingDetails={saveFinancingDetails.isPending}
            />
          ),
        },
        {
          id: 'checklist',
          content: (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between mb-4 h-8">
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
                      <div
                        key={item.key}
                        className="flex items-center justify-between py-1.5 px-1 rounded-md hover:bg-muted/50"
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
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-card p-5">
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
                        if (id)
                          generateProcesVerbal.mutate({
                            entityType: 'sale',
                            entityId: id,
                            documentType: 'proces_verbal',
                          });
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
          id: 'sarcini',
          content: (
            <SaleTasksTab
              tasks={saleTasks as SaleRelatedTask[]}
              onAddTask={() => setIsTaskFormOpen(true)}
            />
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
        notFoundRedirect="/vanzari"
        notFoundMessage="Vânzarea nu a fost găsită."
        header={
          <DetailPageHeader
            backTo="/vanzari"
            backLabel="Înapoi la vânzări"
            identity={headerIdentity}
            status={sale?.status ?? 'prospect'}
            statusOptions={statusOptions}
            onStatusChange={async (v) => {
              if (v === 'delivered') {
                // Open confirm dialog instead of mutating directly. Suppress the
                // header's success toast — the actual delivery flow toasts on
                // its own once the user confirms.
                setDeliverConfirm(true);
                throw new Error('SUPPRESS_TOAST');
              }
              await changeStatus.mutateAsync(v);
            }}
            isStatusDisabled={changeStatus.isPending}
            primaryAction={{
              label: 'Editează',
              icon: Pencil,
              onClick: () => navigate(`/vanzari/${id}/editare`),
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
