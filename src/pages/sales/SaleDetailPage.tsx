import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Loader2, Package, Pencil, Printer, Truck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { LogCommunicationDialog } from '@/components/customers/LogCommunicationDialog';
import { DetailPageHeader, DetailPageLayout, useDetailPageTabs } from '@/components/detail-pages';
import { DeleteSaleDialog } from '@/components/sales/DeleteSaleDialog';
import { SaleActivityTab } from '@/components/sales/detail/SaleActivityTab';
import { DetailRow, EmptyTabState } from '@/components/sales/detail/SaleDetailFields';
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
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { useSaleNotes } from '@/hooks/useSaleNotes';
import { type SalePayment, useSalePayments } from '@/hooks/useSalePayments';
import { useSaleStatusFlow } from '@/hooks/useSaleStatusFlow';
import {
  getSaleFinancialSubstatus,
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
import { SALES_CONTRACT_TYPES } from '@/lib/documentTypeGroups';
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
  const [paymentDialog, setPaymentDialog] = useState<{
    payment: SalePayment;
    mode: 'view' | 'edit';
  } | null>(null);
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [isCommDialogOpen, setIsCommDialogOpen] = useState(false);
  // All status-change dialogs (pierdut, undo-delivery, reopen, secured-
  // deliver, livrat-confirm, generic cascade preview) live inside the
  // shared `useSaleStatusFlow` hook so /vanzari and /vanzari/:id share
  // them. State + handlers are owned there.

  /* ── auth & formatting ── */
  const queryClient = useQueryClient();
  const { profile, role } = useAuth();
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
  // V-FSM — all status changes route through `change_sale_status` RPC
  // (owns row lock, FSM validation, side-effect columns, audit ledger).
  // The shared `useSaleStatusFlow` hook wraps the mutation + dialogs so
  // list + detail pages share identical UX.
  const statusFlow = useSaleStatusFlow();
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

  /** Helper — fires the follow-up "Generează Proces Verbal" toast after a
   *  successful livrat transition. Passed as `onSuccess` to the shared
   *  flow so both detail-page entry points (dropdown + green button)
   *  benefit. */
  const handleLivratFollowup = ({ targetStatus }: { targetStatus: string }) => {
    if (targetStatus !== 'livrat' || !id) return;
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
  };

  const requestStatusChange = (newStatus: string) => {
    if (!sale) return;
    void statusFlow.requestStatusChange(sale, newStatus, {
      signedContractsCount: relatedContracts.filter(
        (c) => c.status === 'signed' && SALES_CONTRACT_TYPES.includes(c.document_type)
      ).length,
      onSuccess: handleLivratFollowup,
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
  // Livrat e selectabil dacă checklist-ul e complet. Restul de plată NU
  // blochează aici — dacă > 0 și `is_financially_secured` e false, dropdown-ul
  // trece prin confirm-dialog (setSecuredConfirmOpen) care setează flag-ul
  // automat la confirm. Cazul tipic: cumpărare prin leasing — banii vin
  // post-livrare dar contractul e securizat.
  const canDeliver = sale ? checkedCount === CHECKLIST_ITEMS.length && !isTerminal : false;
  const canGeneratePV = sale?.status === 'livrat' || sale?.status === 'pregatire_livrare';
  const incompleteChecklist = CHECKLIST_ITEMS.length - checkedCount;
  // FSM gate input — promotes "reverse from won-group / cancel post-contract"
  // from agent-allowed to owner/admin-only when a CVCS/CVC-cadru is signed.
  const hasSignedContract = relatedContracts.some(
    (c) => c.status === 'signed' && SALES_CONTRACT_TYPES.includes(c.document_type)
  );

  const {
    statusOptions,
    secondaryActions,
    extraControls,
    headerIdentity,
    sidebarSections,
    kpiConfigs,
    isStatusDisabledForPierdut,
  } = useSaleDetailPageHeader({
    sale,
    customerName,
    carLabel,
    canDeliver,
    role,
    hasSignedContract,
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
    onReopenLostClick: () => {
      if (sale) statusFlow.openReopenDialog(sale, 'negociere', handleLivratFollowup);
    },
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
          feature: 'module.documents' as const,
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
          feature: 'module.invoices' as const,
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
            <div className="flex flex-col gap-5">
              {/* Status Livrare — full-width card, 2-col stacked detail rows (info-tab style) */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between mb-4 h-8">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Truck className="h-4 w-4 text-primary" />
                    Status Livrare
                  </h3>
                  <div className="flex items-center gap-2">
                    {canGeneratePV && (
                      <Button
                        size="sm"
                        className="h-8 gap-1.5"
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
                    )}
                    {canDeliver && (
                      <Button
                        size="sm"
                        className="h-8 gap-1.5 bg-green-600 hover:bg-green-700"
                        onClick={() => {
                          if (!sale) return;
                          void statusFlow.requestStatusChange(sale, 'livrat', {
                            requireDeliveryConfirm: true,
                            signedContractsCount: relatedContracts.filter(
                              (c) =>
                                c.status === 'signed' &&
                                SALES_CONTRACT_TYPES.includes(c.document_type)
                            ).length,
                            onSuccess: handleLivratFollowup,
                          });
                        }}
                      >
                        <Truck className="h-4 w-4" />
                        Marchează livrat
                      </Button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-4">
                  <DetailRow
                    label="Status"
                    value={SALE_STATUSES.find((s) => s.value === sale.status)?.label || sale.status}
                  />
                  <DetailRow
                    label="Pregătire"
                    value={`${checkedCount}/${CHECKLIST_ITEMS.length} (${progress}%)`}
                  />
                  <DetailRow
                    label="Plată"
                    value={
                      financial === 'fully_paid'
                        ? 'Completă'
                        : financial === 'partially_paid'
                          ? 'Parțială'
                          : 'Neplătit'
                    }
                  />
                  <DetailRow
                    label="Livrare estimată"
                    value={safeFormatDate(sale.estimated_delivery_date, 'dd MMMM yyyy')}
                  />
                  <DetailRow
                    label="Livrat la"
                    value={safeFormatDate(sale.actual_delivery_date, 'dd MMMM yyyy')}
                  />
                  <DetailRow
                    label="Contract semnat"
                    value={safeFormatDate(sale.contract_signed_at, 'dd MMMM yyyy')}
                  />
                </div>
              </div>

              {/* Checklist — separate card below */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between mb-4 h-8">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" />
                    Checklist ({checkedCount}/{CHECKLIST_ITEMS.length})
                  </h3>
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
          feature: 'module.tasks' as const,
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
            onStatusChange={(v) => {
              // The shared flow opens its own dialogs and toasts on success;
              // throw a sentinel so DetailPageHeader's Promise.resolve()
              // chain skips its own toast (INV-50 — flow owns toast).
              requestStatusChange(v);
              return Promise.reject(new Error('SUPPRESS_TOAST'));
            }}
            isStatusDisabled={
              updateSaleMutation.isPending ||
              statusFlow.isChangingStatus ||
              isStatusDisabledForPierdut
            }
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

      {/* All status-change dialogs (deliver confirm, secured deliver,
          pierdut, undo delivery, reopen lost, generic cascade preview)
          live inside the shared flow so list + detail pages share them. */}
      {statusFlow.dialogs}

      <DeleteSaleDialog
        saleId={showDeleteDialog && id ? id : null}
        onClose={() => setShowDeleteDialog(false)}
        onConfirm={handleDelete}
        isDeleting={deleteSaleMutation.isPending}
      />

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
