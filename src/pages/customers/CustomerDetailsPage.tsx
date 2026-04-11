import { useQuery } from '@tanstack/react-query';
import {
  Car,
  ClipboardList,
  FileText,
  History,
  Info,
  Key,
  Lock,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Receipt,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CustomerCommunicationTab } from '@/components/customers/CustomerCommunicationTab';
import { CustomerDetailKPIs } from '@/components/customers/CustomerDetailKPIs';
import { CustomerInfoTab } from '@/components/customers/CustomerInfoTab';
import { ReserveCarDialog } from '@/components/customers/ReserveCarDialog';
import { ReservationsTab } from '@/components/customers/ReservationsTab';
import { TestDriveTab } from '@/components/customers/TestDriveTab';
import { DocumentsTab } from '@/components/customers/DocumentsTab';
import { CustomerQuickNote } from '@/components/customers/CustomerQuickNote';
import { NotesTab } from '@/components/customers/NotesTab';
import { SalesTab } from '@/components/customers/SalesTab';
import { TasksTab } from '@/components/customers/TasksTab';
import { ActivityTab } from '@/components/customers/ActivityTab';
import { CustomerTypeBadge } from '@/components/customers/CustomerTypeBadge';
import { LeadStatusBadge } from '@/components/customers/LeadStatusBadge';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { TestDriveAddDialog } from '@/components/test-drives/TestDriveAddDialog';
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
import { useAllTestDrives } from '@/hooks/useAllTestDrives';
import { useCarReservations } from '@/hooks/useCarReservations';
import { useCustomerDetailsStats } from '@/hooks/useCustomerDetailsStats';
import { useCars } from '@/hooks/useCars';
import { useContracts } from '@/hooks/useContracts';
import { useCustomerNotes } from '@/hooks/useCustomerNotes';
import { CUSTOMER_STATUSES, useCustomers, type Customer } from '@/hooks/useCustomers';
import { useInvoicesByCustomer } from '@/hooks/useInvoices';
import { InvoicesTab } from '@/components/customers/InvoicesTab';
import type { TaskWithRelations } from '@/hooks/useTasks';
import { useTasks } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import {
  DetailPageLayout,
  DetailPageHeader,
  useDetailPageTabs,
  type SidebarSection,
  type StatusOption,
  type HeaderAction,
} from '@/components/detail-pages';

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

  // Card-level collapse toggle for Date Client (must be before conditional returns)
  const detailsStorageKey = `crm:details_expanded:${id}`;
  const [detailsExpanded, setDetailsExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(detailsStorageKey);
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  // React Router v6 reuses the page component on :id change, so the
  // lazy useState initializer above only runs for the first customer.
  // Re-sync from localStorage when the storage key shifts (i.e. when
  // the user navigates from one customer to another in-app).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(detailsStorageKey);
      setDetailsExpanded(saved !== null ? saved === 'true' : true);
    } catch {
      setDetailsExpanded(true);
    }
  }, [detailsStorageKey]);
  const toggleDetails = () => {
    const next = !detailsExpanded;
    setDetailsExpanded(next);
    try {
      localStorage.setItem(detailsStorageKey, String(next));
    } catch {
      /* ignore */
    }
  };

  const [dealContextEditing, setDealContextEditing] = useState(false);
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithRelations | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const [isReserveDialogOpen, setIsReserveDialogOpen] = useState(false);
  const [isAddTestDriveOpen, setIsAddTestDriveOpen] = useState(false);
  const { customers, isLoading, updateCustomer, deleteCustomer, isUpdating, isDeleting } =
    useCustomers({ customerId: id });
  const customer = customers[0] || null;
  const { notes: customerNotes } = useCustomerNotes(id || null);

  const { data: contracts = [] } = useContracts({ customerId: id });
  const { data: allTestDrives = [] } = useAllTestDrives({ customerId: id });
  const { tasks, addTask, updateTask, deleteTask } = useTasks({
    status: ['pending', 'completed', 'cancelled'],
    showCompleted: true,
    customerId: id,
  });
  const { cars: allCars } = useCars();
  const { reservations: allReservations, activeReservations } = useCarReservations(id);

  const { data: customerInvoices = [] } = useInvoicesByCustomer(id);

  const { data: customerSales = [] } = useQuery({
    queryKey: ['customer-sales', id],
    queryFn: async () => {
      if (!id) return [];
      const { data, error } = await supabase
        .from('sales')
        .select(
          'id, status, sale_price, remaining_amount, substatus, created_at, car:cars!car_id(make, model, year)'
        )
        .eq('customer_id', id)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!id,
  });

  // Filter reserved cars for this customer
  const reservedCars = allCars.filter((c) => c.status === 'reserved' && c.sold_to === id);

  const {
    missingFields,
    openTasks,
    overdueTasksCount,
    draftContractsCount,
    invoiceIssuesCount,
    activeDeals,
    wonDeals,
    kpiConversionRate,
    totalUnpaid,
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
  });

  const handleDelete = async () => {
    if (!customer) return;
    try {
      await deleteCustomer(customer.id);
      toast.success('Client șters cu succes!');
      navigate('/clienti');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la ștergerea clientului');
    }
  };

  const handleTaskFormSubmit = async (data: Parameters<typeof addTask.mutateAsync>[0]) => {
    try {
      const assignees = Array.isArray(data.assigned_to) ? data.assigned_to : [data.assigned_to];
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
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la salvarea task-ului');
    }
  };

  // Edit mode now uses dedicated /clienti/:id/editare route (CustomerEditPage)

  const getDisplayName = () => {
    if (customer?.customer_type === 'business') {
      return customer.company_name || '—';
    }
    return `${customer?.first_name || ''} ${customer?.last_name || ''}`.trim() || '—';
  };

  const statusTriggerColors: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200',
    blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
    green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
    gray: 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
    amber: 'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200',
    red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
  };
  // Sidebar / mobile tab bar sections
  const SIDEBAR_SECTIONS: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        {
          id: 'note',
          label: 'Note',
          Icon: MessageSquare,
          count: customerNotes?.length || undefined,
        },
        { id: 'activitate', label: 'Activitate', Icon: History },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [
        { id: 'vanzari', label: 'Vânzări', Icon: TrendingUp },
        {
          id: 'documente',
          label: 'Documente',
          Icon: FileText,
          alertCount: draftContractsCount || undefined,
        },
        {
          id: 'facturi',
          label: 'Facturi',
          Icon: Receipt,
          alertCount: invoiceIssuesCount || undefined,
        },
      ],
    },
    {
      key: 'interactiuni',
      label: 'Interacțiuni',
      items: [
        {
          id: 'sarcini',
          label: 'Sarcini',
          Icon: ClipboardList,
          count: openTasks.length || undefined,
          alertCount: overdueTasksCount || undefined,
        },
        {
          id: 'test-drive',
          label: 'Test Drive',
          Icon: Car,
          count:
            allTestDrives.filter((td) => td.status === 'scheduled' || td.status === 'in_progress')
              .length || undefined,
        },
        {
          id: 'rezervari',
          label: 'Rezervări',
          Icon: Lock,
          count: activeReservations.length || undefined,
        },
        { id: 'comunicare', label: 'Comunicare', Icon: Phone },
      ],
    },
  ];

  // ── Status options for DetailPageHeader ──
  const statusOptions: StatusOption[] = CUSTOMER_STATUSES.map((s) => ({
    value: s.value,
    label: s.label,
    triggerClass: statusTriggerColors[s.color ?? 'gray'],
  }));

  // ── Secondary actions for DetailPageHeader ──
  const secondaryActions: HeaderAction[] = [
    {
      label: 'Rezervă mașină',
      icon: Car,
      onClick: () => setIsReserveDialogOpen(true),
      disabled: reservedCars.length > 0,
    },
    {
      label: 'Adaugă Task',
      icon: ClipboardList,
      onClick: () => {
        setEditingTask(null);
        setIsTaskFormOpen(true);
      },
    },
    {
      label: 'Programează Test Drive',
      icon: Key,
      onClick: () => setIsAddTestDriveOpen(true),
    },
    {
      label: 'Generare Document',
      icon: FileText,
      onClick: () => navigate(`/documente/generator?customerId=${id}`),
    },
    {
      label: 'Șterge client',
      icon: Trash2,
      onClick: () => setShowDeleteDialog(true),
      destructive: true,
    },
  ];

  // ── Extra controls (phone + email buttons) ──
  const extraControls = customer ? (
    <>
      {customer.phone && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a href={`tel:${customer.phone.replace(/[^0-9+\-]/g, '')}`} aria-label="Sună clientul">
            <Phone className="h-4 w-4" />
          </a>
        </Button>
      )}
      {customer.email && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a href={`mailto:${encodeURIComponent(customer.email)}`} aria-label="Trimite email">
            <Mail className="h-4 w-4" />
          </a>
        </Button>
      )}
    </>
  ) : null;

  // ── Header identity slot ──
  const headerIdentity = customer ? (
    <>
      <h1 className="text-xl font-bold truncate">{getDisplayName()}</h1>
      <CustomerTypeBadge type={customer.customer_type} className="h-6 text-sm shrink-0" />
    </>
  ) : null;

  // ── Tab content definitions ──
  const tabContents = customer
    ? [
        {
          id: 'info',
          content: (
            <CustomerInfoTab
              customer={customer}
              missingFields={missingFields}
              detailsExpanded={detailsExpanded}
              onToggleDetails={toggleDetails}
              dealContextEditing={dealContextEditing}
              onDealContextEditingChange={setDealContextEditing}
            />
          ),
        },
        {
          id: 'vanzari',
          content: <SalesTab customerId={id!} enabled={activeTab === 'vanzari'} />,
        },
        {
          id: 'documente',
          content: <DocumentsTab customerId={customer.id} enabled={activeTab === 'documente'} />,
        },
        {
          id: 'test-drive',
          content: <TestDriveTab customerId={customer.id} enabled={activeTab === 'test-drive'} />,
        },
        {
          id: 'note',
          content: <NotesTab customerId={id || ''} enabled={activeTab === 'note'} />,
        },
        {
          id: 'comunicare',
          content: id ? <CustomerCommunicationTab customerId={id} /> : null,
        },
        {
          id: 'facturi',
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
              try {
                await updateCustomer({ id: customer!.id, lead_status: value });
              } catch {
                toast.error('Eroare la actualizarea statusului');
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
        sidebarSections={SIDEBAR_SECTIONS}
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
            totalInvoiced={customerInvoices.reduce(
              (sum, inv) => sum + (inv.total_with_vat || 0),
              0
            )}
            totalPaid={customerInvoices
              .filter((i) => i.anaf_status === 'accepted')
              .reduce((sum, inv) => sum + (inv.total_with_vat || 0), 0)}
            totalOutstanding={totalUnpaid}
            anafPending={
              customerInvoices.filter((i) =>
                ['draft', 'xml_generated', 'sent'].includes(i.anaf_status || '')
              ).length
            }
            changeTab={changeTab}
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
            <AlertDialogDescription>{confirmDialog?.message}</AlertDialogDescription>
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

      {/* Delete Confirmation */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți clientul <strong>{getDisplayName()}</strong>? Această acțiune
              nu poate fi anulată.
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
              disabled={isDeleting}
            >
              {isDeleting ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
