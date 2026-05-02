import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Loader2, Package, Pencil, Printer, Truck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { LogCommunicationDialog } from '@/components/customers/LogCommunicationDialog';
import { DetailPageHeader, DetailPageLayout, useDetailPageTabs } from '@/components/detail-pages';
import { SaleActivityTab } from '@/components/sales/detail/SaleActivityTab';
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
import { SaleTasksTab } from '@/components/sales/detail/SaleTasksTab';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { useCommunicationLogs } from '@/hooks/useCommunicationLogs';
import { useSaleNotes } from '@/hooks/useSaleNotes';
import { type SalePayment, useSalePayments } from '@/hooks/useSalePayments';
import {
  getSaleFinancialSubstatus,
  LOST_REASONS,
  SALE_STATUSES,
  type SaleWithRelations,
  useDeleteSaleMutation,
  useSaleById,
  useUpdateSaleMutation,
} from '@/hooks/useSales';
import { useServerPdfGenerate } from '@/hooks/useServerPdf';
import { useTasks } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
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
  // Confirmation when changing to 'livrat' with payment incomplete +
  // is_financially_secured = false. Flips the flag on confirm.
  const [securedConfirmOpen, setSecuredConfirmOpen] = useState(false);
  // Pierdut dialog — DB constraint chk_lost_reason_required forces a reason.
  const [lostDialogOpen, setLostDialogOpen] = useState(false);
  const [lostReasonValue, setLostReasonValue] = useState<string>('');
  const [lostReasonDetail, setLostReasonDetail] = useState<string>('');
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

  // V-M19 — useSaleById already filters by dealership_id and uses the
  // (id, dealershipId) query-key shape. The previous inline useQuery did not
  // — leaving a stale-cache hazard if the user ever switched dealership mid-
  // session.
  const { data: sale, isLoading } = useSaleById(id);

  const { payments, addPayment, updatePayment, deletePayment } = useSalePayments(id);
  const generateProcesVerbal = useServerPdfGenerate();
  const updateSaleMutation = useUpdateSaleMutation();
  const deleteSaleMutation = useDeleteSaleMutation();
  const { logs: commLogs } = useCommunicationLogs(sale?.customer?.id ?? null);
  const latestComm = commLogs[0] ?? null;
  const { addTask } = useTasks();

  // Lightweight count for sidebar badge — full task list is fetched by
  // `SaleTasksTab` via `useTasks({ saleId })` only when the tab is active.
  const { data: saleTasksCount = 0 } = useQuery({
    queryKey: ['sale-tasks-count', id],
    queryFn: async () => {
      if (!id) return 0;
      const { count, error } = await supabase
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('related_sale_id', id);
      if (error) throw error;
      return count ?? 0;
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

  const { totalCount: saleNotesCount } = useSaleNotes(id ?? null, {
    enabled: !!id,
  });

  /* ══════════ mutations ══════════ */
  // V-M1 — all sale field updates (checklist toggles, financing flag/details,
  // status change) route through `useUpdateSaleMutation`. The 5 ad-hoc inline
  // mutations that lived here previously bypassed the optimistic-lock + cross-
  // cache invalidation + activity-log path — see `audit_findings_register.md`
  // V-M1/V-S5/V-S17/V-M7 for the trace.

  const updateField = (patch: Partial<SaleWithRelations>) => {
    if (!id || !sale) return Promise.reject(new Error('Vânzarea nu a fost găsită.'));
    return updateSaleMutation.mutateAsync({
      id,
      version: sale.version ?? undefined,
      ...patch,
    });
  };

  const toggleChecklist = (key: ChecklistKey, value: boolean) =>
    updateField({ [key]: value } as Partial<SaleWithRelations>);

  const toggleFinanciallySecured = (value: boolean) =>
    updateField({ is_financially_secured: value });

  const saveFinancingDetails = async (
    details: Record<string, unknown>,
    opts?: { silent?: boolean }
  ) => {
    try {
      await updateField({ financing_details: details as Json });
      if (!opts?.silent) toast.success('Detalii finanțare salvate.');
    } catch {
      // toast already fired by mutation onError
    }
  };

  const changeStatus = async (newStatus: string) => {
    if (!sale) return;

    // Pierdut: DB constraint chk_lost_reason_required forces lost_reason.
    // Open dialog instead of mutating directly — user picks from LOST_REASONS.
    if (newStatus === 'pierdut') {
      setLostReasonValue('');
      setLostReasonDetail('');
      setLostDialogOpen(true);
      return;
    }

    // Livrat with remaining payment + is_financially_secured = false:
    // confirm with user, then flip the flag and proceed.
    if (
      newStatus === 'livrat' &&
      (sale.remaining_amount || 0) > 0 &&
      !sale.is_financially_secured
    ) {
      setSecuredConfirmOpen(true);
      return;
    }

    await updateField({ status: newStatus as SaleWithRelations['status'] });
    if (newStatus === 'livrat' && id) {
      toast.success('Vânzare livrată! Generează Procesul Verbal?', {
        duration: 10000,
        action: {
          label: 'Generează',
          onClick: () => {
            generateProcesVerbal.mutate({
              entityType: 'sale',
              entityId: id,
              documentType: 'proces_verbal',
            });
          },
        },
      });
    }
    // INV-50 — DetailPageHeader fires the status-change toast itself.
  };

  const confirmSecuredAndDeliver = async () => {
    setSecuredConfirmOpen(false);
    await updateField({
      status: 'livrat' as SaleWithRelations['status'],
      is_financially_secured: true,
    });
    if (id) {
      toast.success('Vânzare livrată cu finanțare securizată.', {
        duration: 10000,
        action: {
          label: 'Generează Proces Verbal',
          onClick: () => {
            generateProcesVerbal.mutate({
              entityType: 'sale',
              entityId: id,
              documentType: 'proces_verbal',
            });
          },
        },
      });
    }
  };

  const confirmLost = async () => {
    if (!lostReasonValue) {
      toast.error('Selectează motivul pierderii.');
      return;
    }
    setLostDialogOpen(false);
    await updateField({
      status: 'pierdut' as SaleWithRelations['status'],
      lost_reason: lostReasonValue,
      lost_reason_detail: lostReasonDetail.trim() || null,
      cancelled_at: new Date().toISOString(),
    });
  };

  /* ── handlers ── */

  const handleTaskFormSubmit = async (formData: TaskFormValues) => {
    try {
      const assignees = formData.assigned_to;
      await addTask.mutateAsync({
        title: formData.title,
        description: formData.description || null,
        task_type: formData.task_type,
        priority: formData.priority,
        status: formData.status || 'pending',
        assignee_ids: assignees,
        due_date: formData.due_date?.toISOString() || null,
        related_customer_id: sale?.customer?.id || null,
        related_car_id: sale?.car?.id || null,
        related_sale_id: id || null,
        recurrence_type: formData.recurrence_type || 'none',
        recurrence_interval: formData.recurrence_interval || 1,
        recurrence_end_date: formData.recurrence_end_date?.toISOString() || null,
      });
      toast.success('Task creat cu succes!');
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
    deletePayment.mutate(payment.id);
  };

  /* ── derived values ── */

  const financial = sale ? getSaleFinancialSubstatus(sale.substatus) : 'unpaid';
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
  const isTerminal = sale?.status === 'livrat' || sale?.status === 'pierdut';
  const canDeliver = sale
    ? checkedCount === CHECKLIST_ITEMS.length &&
      ((sale.remaining_amount || 0) <= 0 || sale.is_financially_secured) &&
      !isTerminal
    : false;
  const canGeneratePV = sale?.status === 'livrat' || sale?.status === 'pregatire_livrare';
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
    customerName,
    carLabel,
    canDeliver,
    saleNotesCount,
    paymentsCount: payments.length,
    contractsCount: relatedContracts.length,
    invoicesCount: saleInvoices.length,
    incompleteChecklist,
    tasksCount: saleTasksCount,
    fmt,
    onPaymentsClick: () => changeTab('plati'),
    onGenerateInvoiceClick: () => navigate(`/facturi/nou?saleId=${id}`),
    onCreateContractClick: () =>
      navigate(`/documente/nou?customerId=${sale?.customer?.id}&carId=${sale?.car?.id}`),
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
              onSaveFinancingDetails={saveFinancingDetails}
              isSavingFinancingDetails={updateSaleMutation.isPending}
            />
          ),
        },
        {
          id: 'note',
          content: <SaleNotesTab saleId={sale.id} enabled={activeTab === 'note'} />,
        },
        {
          id: 'activitate',
          content: <SaleActivityTab saleId={sale.id} enabled={activeTab === 'activitate'} />,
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
              saleId={sale.id}
              customerId={sale.customer?.id}
              carId={sale.car?.id}
              contracts={relatedContracts as SaleRelatedContract[]}
              enabled={activeTab === 'documente'}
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
              isTogglingFinanciallySecured={updateSaleMutation.isPending}
              onToggleFinanciallySecured={toggleFinanciallySecured}
              onSaveFinancingDetails={saveFinancingDetails}
              isSavingFinancingDetails={updateSaleMutation.isPending}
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
                          disabled={isTerminal || updateSaleMutation.isPending}
                          onCheckedChange={(checked) => {
                            void toggleChecklist(item.key, checked);
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between mb-4 h-8">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Truck className="h-4 w-4 text-primary" />
                    Status Livrare
                  </h3>
                </div>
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
                  sale.etransport_data as unknown as
                    | import('@/hooks/useEtransport').EtransportData
                    | null
                }
                etransportError={sale.etransport_error ?? null}
                deliveryAddress={sale.delivery_address || ''}
                disabled={sale.status === 'pierdut'}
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
              saleId={sale.id}
              customerId={sale.customer?.id}
              carId={sale.car?.id}
              enabled={activeTab === 'sarcini'}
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
              await changeStatus(v);
            }}
            isStatusDisabled={updateSaleMutation.isPending}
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
          onSave={(paymentId, data) =>
            updatePayment.mutate(
              { paymentId, data },
              {
                onSuccess: () => setPaymentDialog(null),
              }
            )
          }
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
              disabled={updateSaleMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                changeStatus('livrat').finally(() => setDeliverConfirm(false));
              }}
            >
              {updateSaleMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmă livrarea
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

      {/* Confirm dialog: livrare cu plată incompletă + auto-flip is_financially_secured */}
      <AlertDialog open={securedConfirmOpen} onOpenChange={setSecuredConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Livrare cu rest de plată</AlertDialogTitle>
            <AlertDialogDescription>
              Această vânzare are <strong>{fmt(sale?.remaining_amount || 0)}</strong> rest de plată.
              Confirmi că finanțarea este securizată sau plata este garantată post-livrare? La
              confirm vom marca <em>Finanțare securizată</em> pe vânzare și vom trece statusul pe
              livrat.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-green-600 hover:bg-green-700"
              disabled={updateSaleMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                void confirmSecuredAndDeliver();
              }}
            >
              {updateSaleMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmă livrarea
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Pierdut dialog: cere lost_reason (DB constraint chk_lost_reason_required) */}
      <AlertDialog open={lostDialogOpen} onOpenChange={setLostDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Marchează vânzarea ca pierdută</AlertDialogTitle>
            <AlertDialogDescription>
              Selectează motivul pierderii. Acțiunea este reversibilă (poți reveni la un alt status
              oricând).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-3 py-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Motiv</span>
              <Select value={lostReasonValue} onValueChange={setLostReasonValue}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Selectează..." />
                </SelectTrigger>
                <SelectContent>
                  {LOST_REASONS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Detalii (opțional)</span>
              <Textarea
                value={lostReasonDetail}
                onChange={(e) => setLostReasonDetail(e.target.value)}
                placeholder="Context suplimentar..."
                className="text-sm"
                rows={3}
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              disabled={!lostReasonValue || updateSaleMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                void confirmLost();
              }}
            >
              {updateSaleMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Marchează pierdută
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
