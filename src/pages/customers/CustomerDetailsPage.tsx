import { useQuery } from '@tanstack/react-query';
import {
  Building2,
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
  Shield,
  Target,
  Trash2,
  TrendingUp,
  User as UserIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CustomerCommunicationTab } from '@/components/customers/CustomerCommunicationTab';
import { CustomerDetailKPIs } from '@/components/customers/CustomerDetailKPIs';
import { ReserveCarDialog } from '@/components/customers/ReserveCarDialog';
import { ReservationsTab } from '@/components/customers/ReservationsTab';
import { TestDriveTab } from '@/components/customers/TestDriveTab';
import { DocumentsTab } from '@/components/customers/DocumentsTab';
import { getMissingFields } from '@/components/customers/ContractReadinessBadge';
import { DealContextBlock } from '@/components/customers/DealContextBlock';
import { FieldGrid } from '@/components/customers/FieldGrid';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronDown } from 'lucide-react';
import { useAllTestDrives } from '@/hooks/useAllTestDrives';
import { useCarReservations } from '@/hooks/useCarReservations';
import { useCars } from '@/hooks/useCars';
import { useContracts } from '@/hooks/useContracts';
import { useCustomerNotes } from '@/hooks/useCustomerNotes';
import { CUSTOMER_STATUSES, useCustomers } from '@/hooks/useCustomers';
import { useInvoicesByCustomer } from '@/hooks/useInvoices';
import { InvoicesTab } from '@/components/customers/InvoicesTab';
import type { TaskWithRelations } from '@/hooks/useTasks';
import { useTasks } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { cn, safeFormatDate } from '@/lib/utils';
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

  // Already filtered server-side via hook params
  const customerTasks = tasks;

  // Derived stats from tasks, contracts, invoices, sales
  const stats = useMemo(() => {
    const openTasks = customerTasks.filter(
      (t) => t.status !== 'completed' && t.status !== 'cancelled'
    );
    const overdueTasksCount = customerTasks.filter(
      (t) => t.status === 'pending' && t.due_date && new Date(t.due_date) < new Date()
    ).length;
    const draftContractsCount = contracts.filter(
      (c) => c.status === 'draft' && c.document_type !== 'test_drive'
    ).length;
    const invoiceIssuesCount = customerInvoices.filter((i) =>
      ['rejected', 'error'].includes(i.anaf_status || '')
    ).length;

    const TERMINAL_STATUSES = ['delivered', 'cancelled', 'livrat', 'pierdut'];
    const WON_STATUSES = ['delivered', 'livrat'];
    const activeDeals = customerSales.filter((s) => !TERMINAL_STATUSES.includes(s.status));
    const wonDeals = customerSales.filter((s) => WON_STATUSES.includes(s.status));
    const kpiConversionRate =
      customerSales.length > 0 ? (wonDeals.length / customerSales.length) * 100 : undefined;
    const totalUnpaid = customerSales
      .filter((s) => s.status !== 'cancelled')
      .reduce((sum, s) => sum + (s.remaining_amount || 0), 0);

    return {
      openTasks,
      overdueTasksCount,
      draftContractsCount,
      invoiceIssuesCount,
      activeDeals,
      wonDeals,
      kpiConversionRate,
      totalUnpaid,
    };
  }, [customerTasks, contracts, customerInvoices, customerSales]);

  const {
    openTasks,
    overdueTasksCount,
    draftContractsCount,
    invoiceIssuesCount,
    activeDeals,
    wonDeals,
    kpiConversionRate,
    totalUnpaid,
  } = stats;

  // KPI: days since last contact
  const daysSinceContact = useMemo(() => {
    const d = customer?.last_contact_date;
    if (!d) return null;
    const diff = Math.floor((Date.now() - new Date(d).getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
  }, [customer?.last_contact_date]);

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

  // KPI: Test Drive
  const completedTds = useMemo(() => allTestDrives.filter((td) => td.status === 'completed'), [allTestDrives]);
  const tdInterestRate = useMemo(() => {
    const interestedTds = completedTds.filter((td) => td.test_drive_interested);
    return completedTds.length > 0 ? (interestedTds.length / completedTds.length) * 100 : undefined;
  }, [completedTds]);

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
            <>
              {/* === Sidebar layout: date client left + status/context right === */}
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
                {/* LEFT — Date Client (contact + identificare + note) */}
                <div className="space-y-5">
                  {/* Card: Date Client */}
                  <div className="rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-sm font-semibold flex flex-wrap items-center gap-2">
                        {customer.customer_type === 'business' ? (
                          <Building2 className="h-4 w-4 text-primary" />
                        ) : (
                          <UserIcon className="h-4 w-4 text-primary" />
                        )}
                        Date Client
                        {(() => {
                          const missing = getMissingFields(customer);
                          return missing.length > 0 ? (
                            <span className="font-normal text-amber-600 dark:text-amber-400 basis-full sm:basis-auto">
                              — date lipsă: {missing.join(', ')}
                            </span>
                          ) : null;
                        })()}
                      </h3>
                      <button
                        type="button"
                        onClick={toggleDetails}
                        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {detailsExpanded ? 'Ascunde' : 'Arată'}
                        <ChevronDown
                          className={cn(
                            'h-3 w-3 transition-transform duration-200',
                            detailsExpanded && 'rotate-180'
                          )}
                        />
                      </button>
                    </div>

                    <div
                      className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
                      style={{ gridTemplateRows: detailsExpanded ? '1fr' : '0fr' }}
                    >
                      <div className="min-h-0 overflow-hidden">
                          {customer.customer_type === 'individual' ? (
                            <>
                              {/* PF: Contact */}
                              <FieldGrid
                                title="Contact"
                                collapsible
                                bare
                                defaultExpanded
                                storageKey={`crm:section_pf_contact:${customer.id}`}
                                fields={[
                                  { label: 'Oraș', value: customer.city, copyable: true },
                                  { label: 'Județ', value: customer.county, copyable: true },
                                  {
                                    label: 'Stradă',
                                    value: customer.street
                                      ? `${customer.street}${customer.street_number ? ` nr. ${customer.street_number}` : ''}`
                                      : null,
                                    copyable: true,
                                  },
                                  {
                                    label: 'Bloc',
                                    value:
                                      customer.building != null
                                        ? `${customer.building}${customer.staircase ? `, Sc. ${customer.staircase}` : ''}${customer.floor ? `, Et. ${customer.floor}` : ''}${customer.apartment ? `, Ap. ${customer.apartment}` : ''}`
                                        : null,
                                  },
                                  { label: 'Cod Poștal', value: customer.postal_code },
                                  { label: 'Țară', value: customer.country },
                                  { label: 'Telefon', value: customer.phone, copyable: true, linkType: 'phone' },
                                  {
                                    label: 'Tel. Secundar',
                                    value: customer.secondary_phone,
                                    copyable: true,
                                    linkType: 'phone',
                                  },
                                  { label: 'Email', value: customer.email, copyable: true, linkType: 'email' },
                                  { label: 'Sursa Lead', value: customer.lead_source },
                                ]}
                              />

                              {/* PF: Identificare */}
                              <FieldGrid
                                title="Identificare"
                                collapsible
                                bare
                                defaultExpanded
                                storageKey={`crm:section_pf_ident:${customer.id}`}
                                fields={[
                                  { label: 'CNP', value: customer.cnp, copyable: true },
                                  {
                                    label: 'CI',
                                    value:
                                      customer.id_series && customer.id_number
                                        ? `${customer.id_series} ${customer.id_number}`
                                        : null,
                                  },
                                  { label: 'Emis de', value: customer.id_issued_by },
                                  {
                                    label: 'Data emiterii',
                                    value: safeFormatDate(customer.id_issue_date, 'dd MMM yyyy'),
                                  },
                                  {
                                    label: 'Data expirării',
                                    value: safeFormatDate(customer.id_expiry_date, 'dd MMM yyyy'),
                                  },
                                  { label: 'Nr. Permis', value: customer.driving_license_number },
                                  {
                                    label: 'Data Naștere',
                                    value: safeFormatDate(customer.birth_date, 'dd MMM yyyy'),
                                  },
                                ]}
                              />

                              {/* PF: Date Bancare */}
                              <FieldGrid
                                title="Date Bancare"
                                collapsible
                                bare
                                defaultExpanded
                                storageKey={`crm:section_pf_bank:${customer.id}`}
                                fields={[
                                  { label: 'Bancă', value: customer.bank },
                                  { label: 'IBAN', value: customer.iban, copyable: true },
                                ]}
                              />
                            </>
                          ) : (
                            <>
                              {/* PJ: Contact */}
                              <FieldGrid
                                title="Contact"
                                collapsible
                                bare
                                defaultExpanded
                                storageKey={`crm:section_pj_contact:${customer.id}`}
                                fields={[
                                  { label: 'Oraș', value: customer.city, copyable: true },
                                  { label: 'Județ', value: customer.county, copyable: true },
                                  {
                                    label: 'Stradă',
                                    value: customer.street
                                      ? `${customer.street}${customer.street_number ? ` nr. ${customer.street_number}` : ''}`
                                      : null,
                                    copyable: true,
                                  },
                                  {
                                    label: 'Bloc',
                                    value:
                                      customer.building != null
                                        ? `${customer.building}${customer.staircase ? `, Sc. ${customer.staircase}` : ''}${customer.floor ? `, Et. ${customer.floor}` : ''}${customer.apartment ? `, Ap. ${customer.apartment}` : ''}`
                                        : null,
                                  },
                                  { label: 'Cod Poștal', value: customer.postal_code },
                                  { label: 'Țară', value: customer.country },
                                  { label: 'Telefon', value: customer.phone, copyable: true, linkType: 'phone' },
                                  {
                                    label: 'Tel. Secundar',
                                    value: customer.secondary_phone,
                                    copyable: true,
                                    linkType: 'phone',
                                  },
                                  { label: 'Email', value: customer.email, copyable: true, linkType: 'email' },
                                  { label: 'Sursa Lead', value: customer.lead_source },
                                ]}
                              />

                              {/* PJ: Date Firmă */}
                              <FieldGrid
                                title="Date Firmă"
                                collapsible
                                bare
                                defaultExpanded
                                storageKey={`crm:section_pj_firma:${customer.id}`}
                                fields={[
                                  { label: 'CUI', value: customer.cui, copyable: true },
                                  { label: 'Formă Juridică', value: customer.legal_form },
                                  {
                                    label: 'Plătitor TVA',
                                    value:
                                      customer.vat_payer != null
                                        ? customer.vat_payer
                                          ? 'Da'
                                          : 'Nu'
                                        : null,
                                  },
                                  {
                                    label: 'Reg. Comerț',
                                    value: customer.reg_commerce,
                                    copyable: true,
                                  },
                                ]}
                              />

                              {/* PJ: Reprezentant Legal (collapsible) */}
                              <FieldGrid
                                title="Reprezentant Legal"
                                collapsible
                                bare
                                storageKey={`crm:rep_expanded:${customer.id}`}
                                fields={[
                                  {
                                    label: 'Nume',
                                    value: customer.representative_first_name
                                      ? `${customer.representative_first_name} ${customer.representative_last_name || ''}`.trim()
                                      : null,
                                  },
                                  { label: 'Funcție', value: customer.representative_position },
                                  {
                                    label: 'CNP',
                                    value: customer.representative_cnp,
                                    copyable: true,
                                  },
                                  {
                                    label: 'Data Naștere',
                                    value: safeFormatDate(
                                      customer.representative_birth_date,
                                      'dd MMM yyyy'
                                    ),
                                  },
                                  {
                                    label: 'CI',
                                    value:
                                      customer.representative_id_series &&
                                      customer.representative_id_number
                                        ? `${customer.representative_id_series} ${customer.representative_id_number}`
                                        : null,
                                  },
                                  {
                                    label: 'Emis de',
                                    value: customer.representative_id_issued_by,
                                  },
                                  {
                                    label: 'Data emiterii',
                                    value: safeFormatDate(
                                      customer.representative_id_issue_date,
                                      'dd MMM yyyy'
                                    ),
                                  },
                                  {
                                    label: 'Data expirării',
                                    value: safeFormatDate(
                                      customer.representative_id_expiry_date,
                                      'dd MMM yyyy'
                                    ),
                                  },
                                  {
                                    label: 'Nr. Permis',
                                    value: customer.representative_driving_license,
                                  },
                                ]}
                              />

                              {/* PJ: Persoana de Contact */}
                              <FieldGrid
                                title="Persoană de Contact"
                                collapsible
                                bare
                                defaultExpanded
                                storageKey={`crm:section_pj_contact_person:${customer.id}`}
                                fields={[
                                  {
                                    label: 'Nume',
                                    value: customer.first_name
                                      ? `${customer.first_name} ${customer.last_name || ''}`.trim()
                                      : null,
                                  },
                                  {
                                    label: 'Telefon',
                                    value: customer.contact_phone,
                                    copyable: true,
                                    linkType: 'phone',
                                  },
                                  {
                                    label: 'Email',
                                    value: customer.contact_email,
                                    copyable: true,
                                    linkType: 'email',
                                  },
                                ]}
                              />

                              {/* PJ: Date Bancare */}
                              <FieldGrid
                                title="Date Bancare"
                                collapsible
                                bare
                                defaultExpanded
                                storageKey={`crm:section_pj_bank:${customer.id}`}
                                fields={[
                                  { label: 'Bancă', value: customer.bank },
                                  { label: 'IBAN', value: customer.iban, copyable: true },
                                ]}
                              />
                            </>
                          )}
                      </div>
                    </div>
                  </div>

                </div>

                {/* RIGHT SIDEBAR — Context Vânzare + Status & GDPR */}
                <div className="space-y-5">
                  <div className="rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-sm font-semibold flex items-center gap-2">
                        <Target className="h-4 w-4 text-primary" />
                        Context Vânzare
                      </h3>
                      {!dealContextEditing && (
                        <button
                          type="button"
                          onClick={() => setDealContextEditing(true)}
                          className="text-muted-foreground hover:text-foreground transition-colors"
                          aria-label="Editează context vânzare"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <DealContextBlock
                      customer={customer}
                      editing={dealContextEditing}
                      onEditingChange={setDealContextEditing}
                    />
                  </div>

                  <div className="rounded-xl border border-border bg-card p-5">
                    <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                      <Shield className="h-4 w-4 text-primary" />
                      Status & GDPR
                    </h3>
                    <div className="grid grid-cols-2 gap-x-4">
                      <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                        <span className="text-xs text-muted-foreground uppercase tracking-wide">GDPR</span>
                        <div className="flex items-center gap-1.5">
                          {customer.gdpr_consent ? (
                            <Badge className="bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800 text-sm px-1.5 py-0 pointer-events-none">
                              ✓ Da
                            </Badge>
                          ) : (
                            <Badge
                              variant="destructive"
                              className="text-sm px-1.5 py-0 pointer-events-none"
                            >
                              ✗ Nu
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                        <span className="text-xs text-muted-foreground uppercase tracking-wide">Marketing</span>
                        <div className="flex items-center gap-1.5">
                          {customer.marketing_consent ? (
                            <Badge className="bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800 text-sm px-1.5 py-0 pointer-events-none">
                              ✓ Da
                            </Badge>
                          ) : (
                            <Badge className="bg-muted text-muted-foreground border-border text-sm px-1.5 py-0 pointer-events-none">
                              Nu
                            </Badge>
                          )}
                        </div>
                      </div>
                      {customer.lead_source && (
                        <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                          <span className="text-xs text-muted-foreground uppercase tracking-wide">Sursă</span>
                          <div className="flex items-center gap-1.5"><span className="text-sm font-medium">{customer.lead_source}</span></div>
                        </div>
                      )}
                      {customer.last_contact_date && (
                        <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                          <span className="text-xs text-muted-foreground uppercase tracking-wide">Ul. contact</span>
                          <div className="flex items-center gap-1.5"><span className="text-sm font-medium">{safeFormatDate(customer.last_contact_date, 'dd MMM yyyy')}</span></div>
                        </div>
                      )}
                      <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
                        <span className="text-xs text-muted-foreground/60 uppercase tracking-wide">Adăugat</span>
                        <div className="flex items-center gap-1.5"><span className="text-sm text-muted-foreground">{safeFormatDate(customer.created_at, 'dd MMM yyyy')}</span></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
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
            activeResCount={allReservations.length}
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
