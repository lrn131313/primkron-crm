import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ActivityTab } from '@/components/customers/ActivityTab';
import { CerereGdprDialog } from '@/components/customers/CerereGdprDialog';
import { CustomerCommunicationTab } from '@/components/customers/CustomerCommunicationTab';
import { CustomerDetailKPIs } from '@/components/customers/CustomerDetailKPIs';
import { CustomerInfoTab } from '@/components/customers/CustomerInfoTab';
import { DeleteCustomerDialog } from '@/components/customers/DeleteCustomerDialog';
import { DocumentsTab } from '@/components/customers/DocumentsTab';
import { InvoicesTab } from '@/components/customers/InvoicesTab';
import { NotesTab } from '@/components/customers/NotesTab';
import { ReservationsTab } from '@/components/customers/ReservationsTab';
import { ReserveCarDialog } from '@/components/customers/ReserveCarDialog';
import { SalesTab } from '@/components/customers/SalesTab';
import { TasksTab } from '@/components/customers/TasksTab';
import { TestDriveTab } from '@/components/customers/TestDriveTab';
import { DetailPageHeader, DetailPageLayout, useDetailPageTabs } from '@/components/detail-pages';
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
import { useCurrency } from '@/contexts/CurrencyContext';
import { TestDriveAddDialog } from '@/features/test-drives/components/TestDriveAddDialog';
import { useAllTestDrives } from '@/features/test-drives/hooks/useTestDrives';
import { useCarReservations } from '@/hooks/useCarReservations';
import { useCars } from '@/hooks/useCars';
import { useContracts } from '@/hooks/useContracts';
import { useCustomerDetailsStats } from '@/hooks/useCustomerDetailsStats';
import { useCustomerNotes } from '@/hooks/useCustomerNotes';
import { useCustomerSales } from '@/hooks/useCustomerSales';
import { CUSTOMER_STATUSES, useCustomers } from '@/hooks/useCustomers';
import { useInvoicesByCustomer } from '@/hooks/useInvoices';
import type { TaskWithRelations } from '@/hooks/useTasks';
import { useTasks } from '@/hooks/useTasks';
import { useTintaFerestrei } from '@/hooks/useTintaFerestrei';
import { logActivity } from '@/lib/activityLogger';
import { useCustomerDetailPageHeader } from './useCustomerDetailPageHeader';

const VALID_TABS = [
  'info',
  'vanzari',
  'documente',
  'test-drive',
  'rezervari',
  'note',
  'comunicare',
  'facturi',
  'sarcini',
  'activitate',
];

const CustomerDetailsPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showGdprDialog, setShowGdprDialog] = useState(false);

  const [dealContextEditing, setDealContextEditing] = useState(false);
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithRelations | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    message: string;
    onConfirm: () => void;
  } | null>(null);
  // Întrebarea se DESENEAZĂ din ținta înghețată: la închidere `confirmDialog`
  // se golește instant, dar fereastra mai stă ~150 ms cât ține animația, și în
  // milisecundele alea rămâne o casetă „Confirmare" fără nicio întrebare în ea.
  // Ce se EXECUTĂ (`onConfirm`) rămâne pe ținta vie.
  const intrebareaDesenata = useTintaFerestrei(confirmDialog);

  const [isReserveDialogOpen, setIsReserveDialogOpen] = useState(false);
  const [isAddTestDriveOpen, setIsAddTestDriveOpen] = useState(false);
  const { customers, isLoading, updateCustomer, deleteCustomer, isUpdating, isDeleting } =
    useCustomers({ customerId: id });
  const customer = customers[0] || null;
  const { notes: customerNotes } = useCustomerNotes(id || null);

  const { data: contracts = [] } = useContracts({ customerId: id });
  const { data: allTestDrives = [] } = useAllTestDrives({ customerId: id });
  const { tasks, addTask, updateTask, deleteTask } = useTasks({
    customerId: id,
  });
  const { cars: allCars } = useCars();
  const { reservations: allReservations, activeReservations } = useCarReservations(id);

  const { data: customerInvoices = [] } = useInvoicesByCustomer(id);

  const { data: customerSales = [] } = useCustomerSales(id);

  // Cursul de azi — folosit doar pentru facturile în euro care n-au înghețat unul.
  const { exchangeRate } = useCurrency();

  // Filter reserved cars for this customer
  const reservedCars = allCars.filter((c) => c.status === 'reserved' && c.sold_to === id);

  const {
    missingFields,
    openTasks,
    draftContractsCount,
    invoiceIssuesCount,
    activeDeals,
    wonDeals,
    kpiConversionRate,
    totalUnpaid,
    totalIncasat,
    totalFacturatRon,
    facturiFaraCurs,
    daysSinceContact,
    completedTds,
    tdInterestRate,
  } = useCustomerDetailsStats({
    customer,
    tasks,
    contracts,
    customerInvoices,
    customerSales,
    allTestDrives,
    exchangeRate,
  });

  const handleDelete = async () => {
    if (!customer) return;
    try {
      await deleteCustomer(customer.id);
      toast.success('Client șters cu succes!');
      navigate('/clienti');
    } catch {
      // Mutaţia a anunţat deja necazul, prin `onError` → `aratEroarea`, cu tot
      // ce a spus baza. Un al doilea anunţ aici l-ar acoperi cu un text fix —
      // măsurat: două anunţuri roşii pentru un singur refuz, iar cel inutil
      // deasupra. Aici doar oprim drumul de succes (verdele şi navigarea).
    }
  };

  const handleTaskFormSubmit = async (data: TaskFormValues) => {
    try {
      const assignees = data.assigned_to;
      if (editingTask) {
        await updateTask.mutateAsync({
          id: editingTask.id,
          title: data.title,
          description: data.description || null,
          task_type: data.task_type,
          priority: data.priority,
          status: data.status,
          assignee_ids: assignees,
          due_date: data.due_date?.toISOString() || null,
          related_customer_id: id || null,
          related_car_id: data.related_car_id || null,
          recurrence_type: data.recurrence_type || 'none',
          recurrence_interval: data.recurrence_interval || 1,
          recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
        });
        toast.success('Task actualizat cu succes!');
      } else {
        await addTask.mutateAsync({
          title: data.title,
          description: data.description || null,
          task_type: data.task_type,
          priority: data.priority,
          status: data.status || 'pending',
          assignee_ids: assignees,
          due_date: data.due_date?.toISOString() || null,
          related_customer_id: id || null,
          related_car_id: data.related_car_id || null,
          recurrence_type: data.recurrence_type || 'none',
          recurrence_interval: data.recurrence_interval || 1,
          recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
        });
      }
      setEditingTask(null);
      setIsTaskFormOpen(false);
    } catch {
      // `addTask` / `updateTask` anunţă deja prin `onError`. Aici doar ţinem
      // formularul deschis, ca omul să poată încerca din nou.
    }
  };

  // Edit mode now uses dedicated /clienti/:id/editare route (CustomerEditPage)

  const getDisplayName = () => {
    if (customer?.customer_type === 'business') {
      return customer.company_name || '—';
    }
    return `${customer?.first_name || ''} ${customer?.last_name || ''}`.trim() || '—';
  };

  const { sidebarSections, statusOptions, secondaryActions, extraControls, headerIdentity } =
    useCustomerDetailPageHeader({
      customer,
      id,
      getDisplayName,
      customerNotes,
      allTestDrives,
      activeReservations,
      openTasks,
      draftContractsCount,
      invoiceIssuesCount,
      reservedCars,
      onReserveCarClick: () => setIsReserveDialogOpen(true),
      onAddTaskClick: () => {
        setEditingTask(null);
        setIsTaskFormOpen(true);
      },
      onScheduleTestDriveClick: () => setIsAddTestDriveOpen(true),
      onGenerateDocumentClick: () => navigate(`/documente/nou?customerId=${id}`),
      onCerereGdprClick: () => setShowGdprDialog(true),
      onDeleteClick: () => setShowDeleteDialog(true),
    });

  // ── Tab content definitions ──
  const tabContents = customer
    ? [
        {
          id: 'info',
          content: (
            <CustomerInfoTab
              customer={customer}
              missingFields={missingFields}
              dealContextEditing={dealContextEditing}
              onDealContextEditingChange={setDealContextEditing}
            />
          ),
        },
        {
          id: 'vanzari',
          feature: 'module.sales' as const,
          content: <SalesTab customerId={id!} enabled={activeTab === 'vanzari'} />,
        },
        {
          id: 'documente',
          feature: 'module.documents' as const,
          content: <DocumentsTab customerId={customer.id} enabled={activeTab === 'documente'} />,
        },
        {
          id: 'test-drive',
          feature: 'module.test_drive' as const,
          content: <TestDriveTab customerId={customer.id} enabled={activeTab === 'test-drive'} />,
        },
        {
          id: 'note',
          content: <NotesTab customerId={id || ''} enabled={activeTab === 'note'} />,
        },
        {
          id: 'comunicare',
          feature: 'module.messages' as const,
          content: id ? <CustomerCommunicationTab customerId={id} /> : null,
        },
        {
          id: 'facturi',
          feature: 'module.invoices' as const,
          content: <InvoicesTab customerId={customer.id} enabled={activeTab === 'facturi'} />,
        },
        {
          id: 'rezervari',
          content: (
            <ReservationsTab
              customerId={customer.id}
              enabled={activeTab === 'rezervari'}
              onReserve={() => setIsReserveDialogOpen(true)}
            />
          ),
        },
        {
          id: 'sarcini',
          className: '',
          feature: 'module.tasks' as const,
          content: <TasksTab customerId={id!} enabled={activeTab === 'sarcini'} />,
        },
        {
          id: 'activitate',
          content: <ActivityTab customerId={id!} enabled={activeTab === 'activitate'} />,
        },
      ]
    : [];

  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!!customer}
        notFoundRedirect="/clienti"
        notFoundMessage="Clientul nu a fost găsit."
        header={
          <DetailPageHeader
            backTo="/clienti"
            backLabel="Înapoi la clienți"
            identity={headerIdentity}
            status={customer?.lead_status ?? 'nou'}
            statusOptions={statusOptions}
            onStatusChange={async (value) => {
              const previousStatus = customer?.lead_status ?? 'nou';
              if (previousStatus === value) {
                throw new Error('SUPPRESS_TOAST');
              }
              try {
                await updateCustomer({ id: customer!.id, lead_status: value });
                const toLabel = CUSTOMER_STATUSES.find((s) => s.value === value)?.label ?? value;
                void logActivity({
                  actionType: 'update',
                  entityType: 'customer',
                  entityId: customer!.id,
                  customerId: customer!.id,
                  description: `Client actualizat: ${toLabel}`,
                  metadata: { field: 'lead_status', from: previousStatus, to: value },
                });
              } catch (err) {
                toast.error('Eroare la actualizarea statusului');
                // Rethrow so DetailPageHeader's then() doesn't toast a false
                // "success" after the mutation actually failed.
                throw err;
              }
            }}
            isStatusDisabled={isUpdating}
            primaryAction={{
              label: 'Editează',
              icon: Pencil,
              onClick: () => navigate(`/clienti/${id}/editare`),
            }}
            secondaryActions={secondaryActions}
            extraControls={extraControls}
          />
        }
        sidebarSections={sidebarSections}
        sidebarStorageKey="customer-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={{}}
        kpiSlot={
          <CustomerDetailKPIs
            activeTab={activeTab}
            daysSinceContact={daysSinceContact}
            openTasksCount={openTasks.length}
            activeDealsCount={activeDeals.length}
            totalUnpaid={totalUnpaid}
            pipelineValue={activeDeals.reduce((sum, s) => sum + (s.sale_price || 0), 0)}
            wonDealsCount={wonDeals.length}
            conversionRate={kpiConversionRate}
            totalFacturatRon={totalFacturatRon}
            facturiFaraCurs={facturiFaraCurs}
            totalIncasat={totalIncasat}
            anafPending={
              customerInvoices.filter((i) =>
                ['draft', 'xml_generated', 'sent'].includes(i.anaf_status || '')
              ).length
            }
            // Test Drive KPIs
            scheduledTdCount={
              allTestDrives.filter((td) => td.status === 'scheduled' || td.status === 'in_progress')
                .length
            }
            completedTdCount={completedTds.length}
            interestRate={tdInterestRate}
            cancelledTdCount={
              allTestDrives.filter((td) => td.status === 'cancelled' || td.status === 'no_show')
                .length
            }
            // Rezervări KPIs
            activeResCount={activeReservations.length}
            expiringTodayCount={
              allReservations.filter((r) => {
                if (r.reservation_type !== 'temporary' || !r.expires_at) return false;
                const diff = new Date(r.expires_at).getTime() - Date.now();
                return diff > 0 && diff < 86400000;
              }).length
            }
            depositResCount={allReservations.filter((r) => r.reservation_type === 'deposit').length}
            totalDepositValue={allReservations.reduce((sum, r) => sum + (r.deposit_amount || 0), 0)}
          />
        }
        tabs={tabContents}
      />

      {/* Reserve Car Dialog */}
      {customer && (
        <ReserveCarDialog
          open={isReserveDialogOpen}
          onOpenChange={setIsReserveDialogOpen}
          customer={customer}
          mode="reserve"
        />
      )}

      {/* Generic Confirm Dialog */}
      <AlertDialog
        open={!!confirmDialog}
        onOpenChange={(open) => {
          if (!open) setConfirmDialog(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare</AlertDialogTitle>
            <AlertDialogDescription>{intrebareaDesenata?.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmDialog(null)}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                confirmDialog?.onConfirm();
                setConfirmDialog(null);
              }}
            >
              Confirmă
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation — block-rules + cascade preview via shared dialog */}
      <DeleteCustomerDialog
        customerId={showDeleteDialog && customer ? customer.id : null}
        customerLabel={getDisplayName()}
        onClose={() => setShowDeleteDialog(false)}
        onConfirm={() => {
          void handleDelete();
        }}
        isDeleting={isDeleting}
      />

      {/* Cerere GDPR — CITEŞTE ce ar pleca, nu şterge nimic */}
      <CerereGdprDialog
        customerId={showGdprDialog && customer ? customer.id : null}
        customerLabel={getDisplayName()}
        onClose={() => setShowGdprDialog(false)}
      />

      {/* Task Form Dialog */}
      <TaskFormDialog
        open={isTaskFormOpen}
        onOpenChange={(open) => {
          setIsTaskFormOpen(open);
          if (!open) setEditingTask(null);
        }}
        task={editingTask}
        onSubmit={handleTaskFormSubmit}
        isSubmitting={addTask.isPending || updateTask.isPending}
        fixedCustomerId={id}
      />

      <TestDriveAddDialog
        open={isAddTestDriveOpen}
        onOpenChange={setIsAddTestDriveOpen}
        customerId={id || ''}
      />
    </>
  );
};

export default CustomerDetailsPage;
