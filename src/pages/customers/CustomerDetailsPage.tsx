import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  ArrowLeft,
  Calendar,
  CalendarClock,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronsUpDown,
  ClipboardList,
  Clock,
  CreditCard,
  ExternalLink,
  Eye,
  FileText,
  History,
  Key,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  Shield,
  StickyNote,
  Tag,
  Trash2,
  User as UserIcon,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ContractTypeBadge } from '@/components/contracts/ContractTypeBadge';
import { CustomerCommunicationTab } from '@/components/customers/CustomerCommunicationTab';
import { CustomerContractsSection } from '@/components/customers/CustomerContractsSection';
import { ContractReadinessBadge } from '@/components/customers/ContractReadinessBadge';
import { DealContextBlock } from '@/components/customers/DealContextBlock';
import { FieldGrid } from '@/components/customers/FieldGrid';
import { CustomerQuickNote } from '@/components/customers/CustomerQuickNote';
import { CustomerTypeBadge } from '@/components/customers/CustomerTypeBadge';
import { LeadStatusBadge } from '@/components/customers/LeadStatusBadge';
import { FinancialBadge, SaleStatusBadge } from '@/components/sales/SaleStatusBadge';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { TaskViewDialog } from '@/components/tasks/TaskViewDialog';
import { TestDriveAddDialog } from '@/components/test-drives/TestDriveAddDialog';
import { TestDriveEditDialog } from '@/components/test-drives/TestDriveEditDialog';
import { TestDriveViewDialog } from '@/components/test-drives/TestDriveViewDialog';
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
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ErrorCard } from '@/components/ui/error-card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import type { TestDriveWithRelations } from '@/hooks/useAllTestDrives';
import {
  useAllTestDrives,
  useDeleteTestDrive,
  useUpdateTestDriveStatus,
} from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { useCarReservationMutations, useCarReservations } from '@/hooks/useCarReservations';
import { useCars } from '@/hooks/useCars';
import { useContracts } from '@/hooks/useContracts';
import { useCustomerActivityLog } from '@/hooks/useCustomerActivityLog';
import { useCustomerNotes } from '@/hooks/useCustomerNotes';
import { CUSTOMER_STATUSES, type Customer, type CustomerInsert, useCustomers } from '@/hooks/useCustomers';
import { ANAF_STATUSES, useInvoicesByCustomer } from '@/hooks/useInvoices';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { SERVICE_STATUSES, useServiceOrders } from '@/hooks/useServiceOrders';
import type { TaskWithRelations } from '@/hooks/useTasks';
import { TASK_PRIORITIES, TASK_TYPES, useTasks } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { cn, safeFormatDate } from '@/lib/utils';

const CustomerDetailsPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [isEditing, setIsEditingRaw] = useState(false);
  const setIsEditing = (editing: boolean) => {
    setIsEditingRaw(editing);
    if (editing && !location.pathname.endsWith('/edit')) {
      navigate(`/customers/${id}/edit`, { replace: true });
    } else if (!editing && location.pathname.endsWith('/edit')) {
      navigate(`/customers/${id}`, { replace: true });
    }
  };
  const validTabs = [
    'info',
    'sales',
    'masini',
    'contracts',
    'testdrives',
    'reserved',
    'notes',
    'communication',
    'facturi',
    'service',
    'tasks',
    'activity',
  ];
  const hashTab = location.hash.replace('#', '');
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const resolvedHash = hashTab;
  const activeTab = validTabs.includes(resolvedHash) ? resolvedHash : 'info';
  const changeTab = (val: string) => navigate(`#${val}`, { replace: true });

  // Set #info in URL if no hash present (so URL always reflects active tab)
  useEffect(() => {
    if (!location.hash) {
      navigate(`#info`, { replace: true });
    }
  }, [location.hash, navigate]);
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
    try { localStorage.setItem(detailsStorageKey, String(next)); } catch { /* ignore */ }
  };

  // Detect edit mode from URL path or navigation state
  useEffect(() => {
    if (location.pathname.endsWith('/edit')) {
      setIsEditingRaw(true);
    } else if ((location.state as Record<string, unknown> | null)?.edit) {
      setIsEditingRaw(true);
      navigate(`/customers/${id}/edit`, { replace: true });
    } else {
      setIsEditingRaw(false);
    }
  }, [location.pathname, location.state, id, navigate]);

  // Remove main's padding + scrollbarGutter so customer page fills edge-to-edge (L-frame pattern)
  const mainStyleRef = useRef<{ top: string; right: string; bottom: string; left: string; scrollbarGutter: string } | null>(null);
  useEffect(() => {
    const mainEl = document.querySelector('main') as HTMLElement | null;
    if (!mainEl) return;
    mainStyleRef.current = {
      top: mainEl.style.paddingTop,
      right: mainEl.style.paddingRight,
      bottom: mainEl.style.paddingBottom,
      left: mainEl.style.paddingLeft,
      scrollbarGutter: mainEl.style.scrollbarGutter,
    };
    mainEl.style.paddingTop = '0';
    mainEl.style.paddingRight = '0';
    mainEl.style.paddingBottom = '0';
    mainEl.style.paddingLeft = '0';
    mainEl.style.scrollbarGutter = 'auto';
    return () => {
      if (!mainStyleRef.current) return;
      mainEl.style.paddingTop = mainStyleRef.current.top;
      mainEl.style.paddingRight = mainStyleRef.current.right;
      mainEl.style.paddingBottom = mainStyleRef.current.bottom;
      mainEl.style.paddingLeft = mainStyleRef.current.left;
      mainEl.style.scrollbarGutter = mainStyleRef.current.scrollbarGutter;
    };
  }, []);

  const { profile } = useAuth();
  const [dealContextEditing, setDealContextEditing] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithRelations | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ message: string; onConfirm: () => void } | null>(null);

  // Nav accordion — persisted in localStorage
  const NAV_STORAGE_KEY = 'customer-nav-collapsed';
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(NAV_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const toggleSection = (section: string) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [section]: !prev[section] };
      localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [isReserveDialogOpen, setIsReserveDialogOpen] = useState(false);
  const [reserveSearch, setReserveSearch] = useState('');
  const [selectedReserveCarId, setSelectedReserveCarId] = useState<string | null>(null);
  const [selectedCancelCarIds, setSelectedCancelCarIds] = useState<Set<string>>(new Set());
  const [viewingRes, setViewingRes] = useState<(typeof allReservations)[0] | null>(null);
  const [isEditingRes, setIsEditingRes] = useState(false);
  const [isSavingRes, setIsSavingRes] = useState(false);

  const [editCarId, setEditCarId] = useState<string | null>(null);
  const [editCarSearch, setEditCarSearch] = useState('');
  const [editCarSearchOpen, setEditCarSearchOpen] = useState(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [viewTestDrive, setViewTestDrive] = useState<TestDriveWithRelations | null>(null);
  const [editTestDrive, setEditTestDrive] = useState<TestDriveWithRelations | null>(null);
  const [viewTask, setViewTask] = useState<TaskWithRelations | null>(null);
  const [isAddTestDriveOpen, setIsAddTestDriveOpen] = useState(false);
  const [identExpanded, setIdentExpanded] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const { customers, isLoading, updateCustomer, deleteCustomer, isUpdating, isDeleting } =
    useCustomers({ customerId: id });
  const customer = customers[0] || null;
  const {
    notes: customerNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useCustomerNotes(id || null);

  const { data: contracts = [] } = useContracts({ customerId: id });
  const { data: allTestDrives = [] } = useAllTestDrives({ customerId: id });
  const { tasks, addTask, updateTask, deleteTask } = useTasks({
    status: ['pending', 'completed', 'cancelled'],
    customerId: id,
  });
  const { cars: allCars, updateCar, isUpdating: isUpdatingCar } = useCars();
  const deleteTestDrive = useDeleteTestDrive();
  const updateTestDriveStatus = useUpdateTestDriveStatus();
  const { reservations: allReservations, pastReservations } = useCarReservations(id);
  const { updateReservation, reserveCarRpc, unreserveCarRpc } = useCarReservationMutations();

  const { orders: customerServiceOrders, isLoading: serviceLoading } = useServiceOrders({
    customerId: id,
  });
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
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!id,
  });

  const { data: customerServiceTotal = 0 } = useQuery({
    queryKey: ['customer-service-total', id],
    queryFn: async () => {
      if (!id) return 0;
      const { data, error } = await supabase
        .from('service_orders')
        .select('total_amount')
        .eq('customer_id', id);
      if (error || !data) return 0;
      return data.reduce((sum, row) => sum + (Number(row.total_amount) || 0), 0);
    },
    enabled: !!id,
  });

  const { data: customerCarsUnified = [] } = useQuery({
    queryKey: ['customer-cars-unified', id],
    queryFn: async () => {
      if (!id) return [];

      // Fetch from 3 sources in parallel
      const [salesRes, tdRes, resRes] = await Promise.all([
        supabase
          .from('sales')
          .select(
            'car_id, status, car:cars!car_id(id, make, model, year, vin, stock_number, primary_image_url, status)'
          )
          .eq('customer_id', id)
          .neq('status', 'cancelled'),
        supabase
          .from('test_drives')
          .select(
            'car_id, status, car:cars!test_drives_car_id_fkey(id, make, model, year, vin, stock_number, primary_image_url, status)'
          )
          .eq('customer_id', id),
        supabase
          .from('car_reservations')
          .select(
            'car_id, car:cars!car_reservations_car_id_fkey(id, make, model, year, vin, stock_number, primary_image_url, status)'
          )
          .eq('customer_id', id)
          .is('released_at', null),
      ]);

      const carMap = new Map<string, { car: any; relations: string[] }>();

      for (const sale of salesRes.data || []) {
        if (!sale.car) continue;
        const existing = carMap.get(sale.car.id) || { car: sale.car, relations: [] };
        existing.relations.push(sale.status === 'delivered' ? 'Cumpărată' : 'În vânzare');
        carMap.set(sale.car.id, existing);
      }
      for (const td of tdRes.data || []) {
        if (!td.car) continue;
        const existing = carMap.get(td.car.id) || { car: td.car, relations: [] };
        if (!existing.relations.includes('Test Drive')) existing.relations.push('Test Drive');
        carMap.set(td.car.id, existing);
      }
      for (const res of resRes.data || []) {
        if (!res.car) continue;
        const existing = carMap.get(res.car.id) || { car: res.car, relations: [] };
        if (!existing.relations.includes('Rezervată')) existing.relations.push('Rezervată');
        carMap.set(res.car.id, existing);
      }

      return Array.from(carMap.values());
    },
    enabled: !!id,
  });

  // Filter reserved cars for this customer
  const reservedCars = allCars.filter((c) => c.status === 'reserved' && c.sold_to === id);

  // Already filtered server-side via hook params
  const customerTestDrives = allTestDrives;
  const customerTasks = tasks;

  // Separate sales contracts from other documents
  const salesContracts = contracts.filter((c) => ['cvcs', 'cvc_cadru'].includes(c.document_type));

  // KPI: total sales value (contracts + sales table)
  const totalContractsValue = salesContracts.reduce((sum, c) => sum + (c.sale_price || 0), 0);
  const totalSalesTableValue = customerSales.reduce((sum, s) => sum + (s.sale_price || 0), 0);
  const totalSalesValue = totalContractsValue + totalSalesTableValue;

  // KPI: open tasks count
  const openTasks = customerTasks.filter(
    (t) => t.status !== 'completed' && t.status !== 'cancelled'
  );

  // KPI: days since last contact
  const daysSinceContact = (() => {
    const d = customer?.last_contact_date;
    if (!d) return null;
    const diff = Math.floor((Date.now() - new Date(d).getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
  })();

  // KPI: total unpaid amount across all non-cancelled sales
  const totalUnpaid = customerSales
    .filter((s) => s.status !== 'cancelled')
    .reduce((sum, s) => sum + (s.remaining_amount || 0), 0);

  // Persistent activity log from DB
  const { data: activityLog = [] } = useCustomerActivityLog(id);

  const handleEdit = async (data: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => {
    if (!customer) return;
    try {
      await updateCustomer({ id: customer.id, ...data });
      toast.success('Client actualizat cu succes!');
      setIsEditing(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la actualizarea clientului');
      throw error;
    }
  };

  const handleDelete = async () => {
    if (!customer) return;
    try {
      await deleteCustomer(customer.id);
      toast.success('Client șters cu succes!');
      navigate('/customers');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la ștergerea clientului');
    }
  };

  const handleTaskFormSubmit = async (data: Parameters<typeof addTask.mutateAsync>[0]) => {
    try {
      if (editingTask) {
        await updateTask.mutateAsync({
          id: editingTask.id,
          title: data.title,
          description: data.description || null,
          task_type: data.task_type,
          priority: data.priority,
          status: data.status,
          assigned_to: Array.isArray(data.assigned_to) ? data.assigned_to[0] : data.assigned_to,
          due_date: data.due_date?.toISOString() || null,
          related_customer_id: id || null,
          related_car_id: data.related_car_id || null,
          recurrence_type: data.recurrence_type || 'none',
          recurrence_interval: data.recurrence_interval || 1,
          recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
        });
        toast.success('Task actualizat cu succes!');
      } else {
        const assignees = Array.isArray(data.assigned_to) ? data.assigned_to : [data.assigned_to];
        const results = await Promise.allSettled(
          assignees.map((assignee) =>
            addTask.mutateAsync({
              title: data.title,
              description: data.description || null,
              task_type: data.task_type,
              priority: data.priority,
              status: data.status || 'pending',
              assigned_to: assignee,
              due_date: data.due_date?.toISOString() || null,
              related_customer_id: id || null,
              related_car_id: data.related_car_id || null,
              recurrence_type: data.recurrence_type || 'none',
              recurrence_interval: data.recurrence_interval || 1,
              recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
            })
          )
        );
        const failed = results.filter((r) => r.status === 'rejected').length;
        const succeeded = results.length - failed;
        if (failed > 0) {
          if (succeeded > 0) {
            toast.warning(`${succeeded} task-uri create, ${failed} eșuate`);
          } else {
            toast.error('Eroare la crearea task-urilor');
          }
          return;
        }
      }
      setEditingTask(null);
      setIsTaskFormOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Eroare la salvarea task-ului');
    }
  };

  const handleEditTask = (task: TaskWithRelations) => {
    setEditingTask(task);
    setIsTaskFormOpen(true);
  };

  const handleDeleteTask = async (taskId: string) => {
    await deleteTask.mutateAsync(taskId);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!customer) {
    return <ErrorCard message="Clientul nu a fost găsit." onRetry={() => navigate('/customers')} />;
  }

  // Edit mode now uses dedicated /customers/:id/edit route (CustomerEditPage)

  const getDisplayName = () => {
    if (customer.customer_type === 'business') {
      return customer.company_name || '—';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
  };


  const statusTriggerColors: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200',
    blue:  'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
    green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
    gray:  'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
    amber: 'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200',
    red:   'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
  };
  const currentStatus = CUSTOMER_STATUSES.find((s) => s.value === (customer?.lead_status ?? 'nou'));

  return (
    <div className="h-full flex flex-col overflow-x-hidden">
      {/* ── CUSTOMER HEADER ── */}
      <div className="bg-background px-3 md:px-6 pt-3 md:pt-6 pb-3 md:pb-5 border-b border-border/40 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Identity */}
        <div className="flex items-center gap-2 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={() => navigate('/customers')}
            aria-label="Înapoi la clienți"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <CustomerTypeBadge type={customer.customer_type} className="h-6 text-xs shrink-0" />
          <h1 className="text-xl font-bold truncate">{getDisplayName()}</h1>
        </div>

        {/* Actions — grouped right */}
        <div className="flex items-center gap-2 shrink-0">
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
          <Separator orientation="vertical" className="h-5 mx-1" />
          {/* Status select — styled same as action buttons */}
          <Select
            value={customer.lead_status ?? 'nou'}
            onValueChange={async (value) => {
              try {
                await updateCustomer({ id: customer.id, lead_status: value });
                toast.success('Status actualizat');
              } catch {
                toast.error('Eroare la actualizarea statusului');
              }
            }}
            disabled={isUpdating}
          >
            <SelectTrigger
              className={cn(
                'h-8 text-sm px-3 gap-1.5 border rounded-md w-auto sm:w-[200px] font-medium whitespace-nowrap',
                statusTriggerColors[currentStatus?.color ?? 'gray']
              )}
              aria-label="Status client"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CUSTOMER_STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {/* Acțiuni Rapide dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 text-sm gap-1.5">
                <Zap className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Acțiuni</span>
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem
                className="gap-2 text-sm"
                disabled={reservedCars.length > 0}
                onSelect={() => {
                  setReserveSearch('');
                  setSelectedReserveCarId(null);
                  setIsReserveDialogOpen(true);
                }}
              >
                <Car className="h-3.5 w-3.5" />
                Rezervă mașină
              </DropdownMenuItem>
              <DropdownMenuItem
                className="gap-2 text-sm"
                onSelect={() => {
                  setEditingTask(null);
                  setIsTaskFormOpen(true);
                }}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Adaugă Task
              </DropdownMenuItem>
              <DropdownMenuItem
                className="gap-2 text-sm"
                onSelect={() => setIsAddTestDriveOpen(true)}
              >
                <Key className="h-3.5 w-3.5" />
                Programează Test Drive
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="gap-2 text-sm"
                onSelect={() => navigate(`/documente/generator?customerId=${id}`)}
              >
                <FileText className="h-3.5 w-3.5" />
                Generare Document
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="default"
            size="sm"
            className="h-8 text-sm gap-1.5"
            onClick={() => navigate(`/customers/${id}/edit`)}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Editează</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                className="gap-2 text-sm text-destructive focus:text-destructive"
                onSelect={() => setShowDeleteDialog(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Șterge client
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* ── BODY: left nav + main content ── */}
      <div className="flex flex-1 min-h-0">
        {/* Left nav column — full height bg, not inside scroll */}
        <div className="hidden lg:flex flex-col w-44 shrink-0 border-r bg-background overflow-y-auto">
        <nav className="flex flex-col pb-3 pt-5 px-3">
          {/* General */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('general')}
              className={cn('w-full flex items-center justify-between px-0 py-5 text-xs font-semibold uppercase tracking-wider transition-colors', collapsedSections.general ? 'text-muted-foreground hover:text-foreground' : 'text-foreground')}
            >
              General
              <ChevronDown className={cn('h-3 w-3 transition-transform duration-200', collapsedSections.general && '-rotate-90')} />
            </button>
            <div className={cn('grid transition-all duration-200', collapsedSections.general ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]')}>
              <div className="overflow-hidden space-y-1 px-2">
                {([
                  { id: 'info', label: 'Informații', Icon: UserIcon },
                  { id: 'notes', label: 'Note', Icon: MessageSquare, count: customerNotes?.length },
                  { id: 'tasks', label: 'Sarcini', Icon: ClipboardList, count: openTasks.length || undefined },
                  { id: 'communication', label: 'Comunicare', Icon: Phone },
                ] as const).map(({ id, label, Icon, count }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => changeTab(id)}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 py-2 px-2 text-sm transition-colors rounded-md',
                      activeTab === id
                        ? 'bg-primary/[0.07] text-primary font-medium'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                    )}
                  >
                    <span className="flex items-center gap-2"><Icon className="h-3.5 w-3.5 shrink-0" />{label}</span>
                    {count != null && count > 0 && (
                      <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded-full', activeTab === id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{count}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {/* Tranzacții */}
          <hr className="border-border" />
          <div>
            <button
              type="button"
              onClick={() => toggleSection('tranzactii')}
              className={cn('w-full flex items-center justify-between px-0 py-5 text-xs font-semibold uppercase tracking-wider transition-colors', collapsedSections.tranzactii ? 'text-muted-foreground hover:text-foreground' : 'text-foreground')}
            >
              Tranzacții
              <ChevronDown className={cn('h-3 w-3 transition-transform duration-200', collapsedSections.tranzactii && '-rotate-90')} />
            </button>
            <div className={cn('grid transition-all duration-200', collapsedSections.tranzactii ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]')}>
              <div className="overflow-hidden space-y-1 px-2">
                {([
                  { id: 'contracts', label: 'Contracte', Icon: FileText },
                  { id: 'sales', label: 'Vânzări', Icon: CreditCard },
                  { id: 'facturi', label: 'Facturi', Icon: Receipt, count: customerInvoices.length || undefined },
                ] as const).map(({ id, label, Icon, count }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => changeTab(id)}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 py-2 px-2 text-sm transition-colors rounded-md',
                      activeTab === id
                        ? 'bg-primary/[0.07] text-primary font-medium'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                    )}
                  >
                    <span className="flex items-center gap-2"><Icon className="h-3.5 w-3.5 shrink-0" />{label}</span>
                    {count != null && count > 0 && (
                      <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded-full', activeTab === id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{count}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {/* Activitate */}
          <hr className="border-border" />
          <div>
            <button
              type="button"
              onClick={() => toggleSection('activitate')}
              className={cn('w-full flex items-center justify-between px-0 py-5 text-xs font-semibold uppercase tracking-wider transition-colors', collapsedSections.activitate ? 'text-muted-foreground hover:text-foreground' : 'text-foreground')}
            >
              Activitate
              <ChevronDown className={cn('h-3 w-3 transition-transform duration-200', collapsedSections.activitate && '-rotate-90')} />
            </button>
            <div className={cn('grid transition-all duration-200', collapsedSections.activitate ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]')}>
              <div className="overflow-hidden space-y-1 px-2">
                {([
                  { id: 'masini', label: 'Mașini', Icon: Car, count: customerCarsUnified.length || undefined },
                  { id: 'reserved', label: 'Rezervări', Icon: Lock, count: allReservations.length || undefined },
                  { id: 'testdrives', label: 'Test Drive', Icon: Key, count: customerTestDrives.length || undefined },
                  { id: 'service', label: 'Service', Icon: Wrench, count: customerServiceOrders.length || undefined },
                  { id: 'activity', label: 'Istoric', Icon: History },
                ] as const).map(({ id, label, Icon, count }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => changeTab(id)}
                  className={cn(
                    'w-full flex items-center justify-between gap-2 py-2 px-2 text-sm transition-colors rounded-md',
                    activeTab === id
                      ? 'bg-primary/[0.07] text-primary font-medium'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                  )}
                >
                  <span className="flex items-center gap-2"><Icon className="h-3.5 w-3.5 shrink-0" />{label}</span>
                  {count != null && count > 0 && (
                    <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded-full', activeTab === id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{count}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
        </nav>
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0 flex flex-col">

        {/* Mobile: dropdown select */}
        <div className="lg:hidden shrink-0 p-3 border-b">
          <Select
            value={activeTab}
            onValueChange={(val) => navigate(`#${val}`, { replace: true })}
          >
            <SelectTrigger className="w-full h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="info"><span className="flex items-center gap-2"><UserIcon className="h-4 w-4" />Info</span></SelectItem>
              <SelectItem value="sales"><span className="flex items-center gap-2"><CreditCard className="h-4 w-4" />Vânzări</span></SelectItem>
              <SelectItem value="masini"><span className="flex items-center gap-2"><Car className="h-4 w-4" />Mașini ({customerCarsUnified.length})</span></SelectItem>
              <SelectItem value="contracts"><span className="flex items-center gap-2"><FileText className="h-4 w-4" />Contracte</span></SelectItem>
              <SelectItem value="testdrives"><span className="flex items-center gap-2"><Key className="h-4 w-4" />Test Drive</span></SelectItem>
              <SelectItem value="reserved"><span className="flex items-center gap-2"><Lock className="h-4 w-4" />Rezervări mașini</span></SelectItem>
              <SelectItem value="tasks"><span className="flex items-center gap-2"><ClipboardList className="h-4 w-4" />Task-uri</span></SelectItem>
              <SelectItem value="notes"><span className="flex items-center gap-2"><MessageSquare className="h-4 w-4" />Note</span></SelectItem>
              <SelectItem value="communication"><span className="flex items-center gap-2"><Phone className="h-4 w-4" />Comunicare</span></SelectItem>
              <SelectItem value="facturi"><span className="flex items-center gap-2"><Receipt className="h-4 w-4" />Facturi</span></SelectItem>
              <SelectItem value="service"><span className="flex items-center gap-2"><Wrench className="h-4 w-4" />Service</span></SelectItem>
              <SelectItem value="activity"><span className="flex items-center gap-2"><History className="h-4 w-4" />Istoric</span></SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Tabs (controlled — no TabsList, nav stânga controlează) */}
        <Tabs
          value={activeTab}
          onValueChange={changeTab}
          className="flex-1 min-h-0 flex flex-col"
        >

          {/* Info Tab */}
          <TabsContent
            value="info"
            className="flex-1 min-h-0 overflow-y-scroll data-[state=inactive]:hidden px-4 pt-5 pb-4 mt-0"
            style={{ scrollbarGutter: 'stable' }}
          >
            {/* KPI Cards */}
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 mb-5">
              <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => changeTab('communication')}>
                <CardContent className="pt-4 pb-4 px-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-md p-2 bg-blue-100 dark:bg-blue-950">
                      <Phone className="h-5 w-5 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-base font-bold leading-tight tabular-nums">
                        {daysSinceContact === null ? '—' : daysSinceContact === 0 ? 'Azi' : `${daysSinceContact} zile`}
                      </p>
                      <p className="text-xs text-muted-foreground leading-tight">Ultimul Contact</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => changeTab('tasks')}>
                <CardContent className="pt-4 pb-4 px-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-md p-2 bg-rose-100 dark:bg-rose-950">
                      <ClipboardList className="h-5 w-5 text-rose-600" />
                    </div>
                    <div>
                      <p className="text-base font-bold leading-tight tabular-nums">{openTasks.length}</p>
                      <p className="text-xs text-muted-foreground leading-tight">Sarcini Deschise</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => changeTab('reserved')}>
                <CardContent className="pt-4 pb-4 px-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-md p-2 bg-orange-100 dark:bg-orange-950">
                      <Lock className="h-5 w-5 text-orange-600" />
                    </div>
                    <div>
                      <p className="text-base font-bold leading-tight tabular-nums">{allReservations.length}</p>
                      <p className="text-xs text-muted-foreground leading-tight">Rezervări Active</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => changeTab('facturi')}>
                <CardContent className="pt-4 pb-4 px-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-md p-2 bg-amber-100 dark:bg-amber-950">
                      <CreditCard className="h-5 w-5 text-amber-600" />
                    </div>
                    <div>
                      <p className="text-base font-bold leading-tight tabular-nums">
                        {totalUnpaid > 0
                          ? new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', minimumFractionDigits: 0 }).format(totalUnpaid)
                          : '—'}
                      </p>
                      <p className="text-xs text-muted-foreground leading-tight">Rest de Plată</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
            <div className="mb-5">
              <ContractReadinessBadge customer={customer} />
            </div>
            {/* === Sidebar layout: date client left + status/context right === */}
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">

              {/* LEFT — Date Client (contact + identificare + note) */}
              <div className="space-y-5">
                {/* Card: Date Client */}
                <Card className="rounded-lg shadow-sm">
                  <CardHeader className="py-3 px-4 border-b border-border/40">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-semibold">Date Client</CardTitle>
                      <button
                        type="button"
                        onClick={toggleDetails}
                        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {detailsExpanded ? 'Ascunde Detalii' : 'Arată Detalii'}
                        <ChevronDown className={cn('h-3 w-3 transition-transform duration-200', detailsExpanded && 'rotate-180')} />
                      </button>
                    </div>
                  </CardHeader>

                  <div
                    className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
                    style={{ gridTemplateRows: detailsExpanded ? '1fr' : '0fr' }}
                  >
                    <div className="min-h-0 overflow-hidden">
                    <div className="px-4 pt-3 pb-4">
                      {customer.customer_type === 'individual' ? (
                        <>
                          {/* PF: Contact */}
                          <FieldGrid
                            title="Contact"
                            collapsible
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
                                value: customer.building != null
                                  ? `${customer.building}${customer.staircase ? `, Sc. ${customer.staircase}` : ''}${customer.floor ? `, Et. ${customer.floor}` : ''}${customer.apartment ? `, Ap. ${customer.apartment}` : ''}`
                                  : null,
                              },
                              { label: 'Cod Poștal', value: customer.postal_code },
                              { label: 'Țară', value: customer.country },
                              { label: 'Telefon', value: customer.phone, copyable: true },
                              { label: 'Tel. Secundar', value: customer.secondary_phone, copyable: true },
                              { label: 'Email', value: customer.email, copyable: true },
                              { label: 'Sursa Lead', value: customer.lead_source },
                            ]}
                          />

                          {/* PF: Identificare */}
                          <FieldGrid
                            title="Identificare"
                            collapsible
                            defaultExpanded
                            storageKey={`crm:section_pf_ident:${customer.id}`}
                            fields={[
                              { label: 'CNP', value: customer.cnp, copyable: true},
                              {
                                label: 'CI',
                                value: customer.id_series && customer.id_number
                                  ? `${customer.id_series} ${customer.id_number}`
                                  : null,
                              },
                              { label: 'Emis de', value: customer.id_issued_by },
                              { label: 'Data emiterii', value: safeFormatDate(customer.id_issue_date, 'dd MMM yyyy') },
                              { label: 'Data expirării', value: safeFormatDate(customer.id_expiry_date, 'dd MMM yyyy') },
                              { label: 'Nr. Permis', value: customer.driving_license_number },
                              { label: 'Data Naștere', value: safeFormatDate(customer.birth_date, 'dd MMM yyyy') },
                            ]}
                          />

                          {/* PF: Date Bancare */}
                          <FieldGrid
                            title="Date Bancare"
                            collapsible
                            defaultExpanded
                            storageKey={`crm:section_pf_bank:${customer.id}`}
                            fields={[
                              { label: 'Bancă', value: customer.bank },
                              { label: 'IBAN', value: customer.iban, copyable: true},
                            ]}
                          />
                        </>
                      ) : (
                        <>
                          {/* PJ: Contact */}
                          <FieldGrid
                            title="Contact"
                            collapsible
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
                                value: customer.building != null
                                  ? `${customer.building}${customer.staircase ? `, Sc. ${customer.staircase}` : ''}${customer.floor ? `, Et. ${customer.floor}` : ''}${customer.apartment ? `, Ap. ${customer.apartment}` : ''}`
                                  : null,
                              },
                              { label: 'Cod Poștal', value: customer.postal_code },
                              { label: 'Țară', value: customer.country },
                              { label: 'Telefon', value: customer.phone, copyable: true },
                              { label: 'Tel. Secundar', value: customer.secondary_phone, copyable: true },
                              { label: 'Email', value: customer.email, copyable: true },
                              { label: 'Sursa Lead', value: customer.lead_source },
                            ]}
                          />

                          {/* PJ: Date Firmă */}
                          <FieldGrid
                            title="Date Firmă"
                            collapsible
                            defaultExpanded
                            storageKey={`crm:section_pj_firma:${customer.id}`}
                            fields={[
                              { label: 'CUI', value: customer.cui, copyable: true},
                              { label: 'Formă Juridică', value: customer.legal_form },
                              { label: 'Plătitor TVA', value: customer.vat_payer != null ? (customer.vat_payer ? 'Da' : 'Nu') : null },
                              { label: 'Reg. Comerț', value: customer.reg_commerce, copyable: true},
                            ]}
                          />

                          {/* PJ: Reprezentant Legal (collapsible) */}
                          <FieldGrid
                            title="Reprezentant Legal"
                            collapsible
                            storageKey={`crm:rep_expanded:${customer.id}`}
                            fields={[
                              {
                                label: 'Nume',
                                value: customer.representative_first_name
                                  ? `${customer.representative_first_name} ${customer.representative_last_name || ''}`.trim()
                                  : null,
                              },
                              { label: 'Funcție', value: customer.representative_position },
                              { label: 'CNP', value: customer.representative_cnp, copyable: true},
                              {
                                label: 'Data Naștere',
                                value: safeFormatDate(
                                  customer.representative_birth_date,
                                  'dd MMM yyyy'
                                ),
                              },
                              {
                                label: 'CI',
                                value: customer.representative_id_series && customer.representative_id_number
                                  ? `${customer.representative_id_series} ${customer.representative_id_number}`
                                  : null,
                              },
                              { label: 'Emis de', value: customer.representative_id_issued_by },
                              {
                                label: 'Data emiterii',
                                value: safeFormatDate(customer.representative_id_issue_date, 'dd MMM yyyy'),
                              },
                              {
                                label: 'Data expirării',
                                value: safeFormatDate(customer.representative_id_expiry_date, 'dd MMM yyyy'),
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
                              },
                              {
                                label: 'Email',
                                value: customer.contact_email,
                                copyable: true,
                              },
                            ]}
                          />

                          {/* PJ: Date Bancare */}
                          <FieldGrid
                            title="Date Bancare"
                            collapsible
                            defaultExpanded
                            storageKey={`crm:section_pj_bank:${customer.id}`}
                            fields={[
                              { label: 'Bancă', value: customer.bank },
                              { label: 'IBAN', value: customer.iban, copyable: true},
                            ]}
                          />
                        </>
                      )}
                    </div>
                    </div>
                  </div>
                </Card>

                {/* Card: Notă Rapidă */}
                <Card className="rounded-lg shadow-sm">
                  <CardHeader className="py-3 px-4 border-b border-border/40">
                    <CardTitle className="text-sm font-semibold">Notă Rapidă</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <CustomerQuickNote
                      customerId={id || ''}
                      recentNotes={(customerNotes || []).slice(0, 2)}
                    />
                  </CardContent>
                </Card>
              </div>

              {/* RIGHT SIDEBAR — Status & GDPR + Context Vânzare */}
              <div className="space-y-5">
                <Card className="rounded-lg shadow-sm">
                  <CardHeader className="py-3 px-4 border-b border-border/40">
                    <CardTitle className="text-sm font-semibold">Status & GDPR</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 space-y-0.5">
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-sm text-muted-foreground">Lead</span>
                      <LeadStatusBadge status={customer.lead_status} className="text-sm" />
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-sm text-muted-foreground">GDPR</span>
                      {customer.gdpr_consent ? (
                        <Badge className="bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800 text-sm px-1.5 py-0 pointer-events-none">✓ Da</Badge>
                      ) : (
                        <Badge variant="destructive" className="text-sm px-1.5 py-0 pointer-events-none">✗ Nu</Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-sm text-muted-foreground">Marketing</span>
                      {customer.marketing_consent ? (
                        <Badge className="bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800 text-sm px-1.5 py-0 pointer-events-none">✓ Da</Badge>
                      ) : (
                        <Badge className="bg-muted text-muted-foreground border-border text-sm px-1.5 py-0 pointer-events-none">Nu</Badge>
                      )}
                    </div>
                    {customer.lead_source && (
                      <div className="flex items-center justify-between py-1.5">
                        <span className="text-sm text-muted-foreground">Sursă</span>
                        <span className="text-sm font-medium">{customer.lead_source}</span>
                      </div>
                    )}
                    {customer.last_contact_date && (
                      <div className="flex items-center justify-between py-1.5">
                        <span className="text-sm text-muted-foreground">Ul. contact</span>
                        <span className="text-sm font-medium">{safeFormatDate(customer.last_contact_date, 'dd MMM yyyy')}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/30">
                      <span className="text-sm text-muted-foreground/60">Adăugat</span>
                      <span className="text-sm text-muted-foreground">{safeFormatDate(customer.created_at, 'dd MMM yyyy')}</span>
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-lg shadow-sm">
                  <CardHeader className="flex flex-row items-center justify-between py-3 px-4 border-b border-border/40">
                    <CardTitle className="text-sm font-semibold">Context Vânzare</CardTitle>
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
                  </CardHeader>
                  <CardContent className="p-4">
                    <DealContextBlock
                      customer={customer}
                      editing={dealContextEditing}
                      onEditingChange={setDealContextEditing}
                    />
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* Sales Tab */}
          <TabsContent
            value="sales"
            className="flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0">
                <CardTitle className="text-base">Vânzări & Mașini</CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto space-y-6">
                {/* Sales from sales table */}
                <div>
                  <h4 className="text-sm font-semibold mb-3">Vânzări</h4>
                  {customerSales.length === 0 ? (
                    <EmptyTabState icon={CreditCard} message="Nicio vânzare pentru acest client." />
                  ) : (
                    <div className="space-y-3">
                      {customerSales.map((sale) => {
                        const financial =
                          (sale.substatus as Record<string, string>)?.financial || 'unpaid';
                        return (
                          <div
                            key={sale.id}
                            className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                            onClick={() => navigate(`/sales/${sale.id}`)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') navigate(`/sales/${sale.id}`);
                            }}
                            role="button"
                            tabIndex={0}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                {sale.car && (
                                  <span className="text-sm font-medium">
                                    {sale.car.make} {sale.car.model} ({sale.car.year})
                                  </span>
                                )}
                                <SaleStatusBadge status={sale.status} />
                                <FinancialBadge financial={financial} />
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-medium">
                                {new Intl.NumberFormat('ro-RO', {
                                  style: 'currency',
                                  currency: 'EUR',
                                  minimumFractionDigits: 0,
                                }).format(sale.sale_price || 0)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {safeFormatDate(sale.created_at, 'dd MMM yyyy')}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Separator + Contracts section */}
                {salesContracts.length > 0 && (
                  <>
                    <Separator />
                    <div>
                      <h4 className="text-sm font-semibold mb-3">Contracte</h4>
                      <div className="space-y-3">
                        {salesContracts.map((contract) => (
                          <div
                            key={contract.id}
                            className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-medium">
                                  {contract.contract_number}
                                </span>
                                <ContractTypeBadge type={contract.document_type} />
                                <Badge variant="outline" className="text-xs">
                                  {contract.status}
                                </Badge>
                              </div>
                              {contract.car && (
                                <p className="text-sm text-muted-foreground mt-1">
                                  {contract.car.make} {contract.car.model} ({contract.car.year})
                                </p>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-medium">
                                {new Intl.NumberFormat('ro-RO', {
                                  style: 'currency',
                                  currency: 'EUR',
                                  minimumFractionDigits: 0,
                                }).format(contract.sale_price || 0)}
                              </p>
                              {contract.signed_date && (
                                <p className="text-xs text-muted-foreground">
                                  {safeFormatDate(contract.signed_date, 'dd MMM yyyy')}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Mașini (Unified Cars) Tab */}
          <TabsContent
            value="masini"
            className="flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <Car className="h-4 w-4" />
                  Toate Mașinile ({customerCarsUnified.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                {customerCarsUnified.length === 0 ? (
                  <EmptyTabState icon={Car} message="Nicio mașină asociată acestui client." />
                ) : (
                  <div className="space-y-3">
                    {customerCarsUnified.map(({ car, relations }) => (
                      <div
                        key={car.id}
                        className="flex items-center gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                        onClick={() => navigate(`/cars/${car.id}`)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') navigate(`/cars/${car.id}`);
                        }}
                        role="button"
                        tabIndex={0}
                      >
                        {car.primary_image_url ? (
                          <img
                            src={car.primary_image_url}
                            alt={`${car.make} ${car.model}`}
                            className="w-14 h-10 rounded-md object-cover shrink-0 border"
                          />
                        ) : (
                          <div className="w-14 h-10 rounded-md bg-muted flex items-center justify-center shrink-0 border">
                            <Car className="h-4 w-4 text-muted-foreground" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">
                            {car.make} {car.model} {car.year ? `(${car.year})` : ''}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            {relations.map((rel) => (
                              <Badge key={rel} variant="outline" className="text-xs">
                                {rel}
                              </Badge>
                            ))}
                          </div>
                        </div>
                        {car.vin && (
                          <p className="text-xs text-muted-foreground font-mono hidden sm:block">
                            {car.vin.slice(-6)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Contracts Tab */}
          <TabsContent
            value="contracts"
            className="flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Toate Documentele
                </CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(`/documente/generator?customerId=${id}`)}
                >
                  <Plus className="h-4 w-4 sm:mr-1" />
                  <span className="hidden sm:inline">Adaugă document</span>
                </Button>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                <CustomerContractsSection customerId={customer.id} />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Test Drives Tab */}
          <TabsContent
            value="testdrives"
            className="flex-1 min-h-0 flex flex-col overflow-auto data-[state=inactive]:hidden"
          >
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Viitoare (Upcoming) */}
              <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <CardHeader className="shrink-0 flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    Test Drive-uri Viitoare
                  </CardTitle>
                  <Button size="sm" variant="outline" onClick={() => setIsAddTestDriveOpen(true)}>
                    <Plus className="h-4 w-4 sm:mr-1" />
                    <span className="hidden sm:inline">Programează Test Drive</span>
                  </Button>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  {(() => {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const upcoming = customerTestDrives
                      .filter((td) => {
                        if (['completed', 'cancelled', 'no_show'].includes(td.status || ''))
                          return false;
                        if (!td.test_drive_date) return true; // no date yet = upcoming
                        const tdDate = new Date(td.test_drive_date);
                        return tdDate >= today;
                      })
                      .sort((a, b) => {
                        const da = a.test_drive_date ? new Date(a.test_drive_date).getTime() : 0;
                        const db = b.test_drive_date ? new Date(b.test_drive_date).getTime() : 0;
                        return da - db; // ascending — closest date first
                      });
                    if (upcoming.length === 0) {
                      return (
                        <p className="text-sm text-muted-foreground py-4 text-center">
                          Niciun test drive programat
                        </p>
                      );
                    }
                    return (
                      <div className="space-y-3">
                        {upcoming.map((td) => (
                          <div
                            key={td.id}
                            className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                {td.car && (
                                  <span className="text-sm font-medium">
                                    {td.car.make} {td.car.model} ({td.car.year})
                                  </span>
                                )}
                                <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 rounded-md dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                                  Programat
                                </Badge>
                              </div>
                              <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                                {td.test_drive_date && (
                                  <span className="flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    {safeFormatDate(td.test_drive_date, 'dd MMM yyyy, HH:mm')}
                                  </span>
                                )}
                                {td.test_drive_duration && (
                                  <span className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {td.test_drive_duration} min
                                  </span>
                                )}
                                {td.agent && (
                                  <span>
                                    Agent:{' '}
                                    {td.agent.full_name ||
                                      `${td.agent.first_name || ''} ${td.agent.last_name || ''}`.trim()}
                                  </span>
                                )}
                                {td.test_drive_route && <span>Rută: {td.test_drive_route}</span>}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-50"
                                title="Finalizează"
                                disabled={updateTestDriveStatus.isPending}
                                onClick={() =>
                                  updateTestDriveStatus.mutate({ id: td.id, status: 'completed' })
                                }
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                title="Vezi detalii"
                                onClick={() => setViewTestDrive(td)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                title="Editează"
                                onClick={() => setEditTestDrive(td)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive hover:text-destructive"
                                title="Șterge"
                                disabled={deleteTestDrive.isPending}
                                onClick={() => {
                                  setConfirmDialog({
                                    message: 'Sigur vrei să ștergi acest test drive?',
                                    onConfirm: () => deleteTestDrive.mutate(td.id),
                                  });
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>

              {/* Istoric (History) */}
              <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <CardHeader className="shrink-0">
                  <CardTitle className="text-base flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Istoric Test Drive-uri
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  {(() => {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const history = customerTestDrives
                      .filter((td) => {
                        if (['completed', 'cancelled', 'no_show'].includes(td.status || ''))
                          return true;
                        if (!td.test_drive_date) return false;
                        const tdDate = new Date(td.test_drive_date);
                        return tdDate < today;
                      })
                      .sort((a, b) => {
                        // Sort by updated_at descending (most recently finalized first)
                        const da = a.updated_at ? new Date(a.updated_at).getTime() : 0;
                        const db = b.updated_at ? new Date(b.updated_at).getTime() : 0;
                        return db - da;
                      });
                    if (history.length === 0) {
                      return (
                        <p className="text-sm text-muted-foreground py-4 text-center">
                          Niciun test drive efectuat
                        </p>
                      );
                    }

                    const getStatusBadge = (status: string | null) => {
                      switch (status) {
                        case 'cancelled':
                          return (
                            <Badge variant="destructive" className="rounded-md">
                              Anulat
                            </Badge>
                          );
                        case 'completed':
                          return (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 rounded-md dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800">
                              Finalizat
                            </Badge>
                          );
                        case 'no_show':
                          return (
                            <Badge className="bg-gray-100 text-gray-800 hover:bg-gray-100 rounded-md dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800">
                              Neprezentat
                            </Badge>
                          );
                        default:
                          return (
                            <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 rounded-md dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                              Programat
                            </Badge>
                          );
                      }
                    };

                    return (
                      <div className="space-y-3">
                        {history.map((td) => (
                          <div
                            key={td.id}
                            className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                {td.car && (
                                  <span className="text-sm font-medium">
                                    {td.car.make} {td.car.model} ({td.car.year})
                                  </span>
                                )}
                                {getStatusBadge(td.status)}
                              </div>
                              <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                                {td.test_drive_date && (
                                  <span className="flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    {safeFormatDate(td.test_drive_date, 'dd MMM yyyy, HH:mm')}
                                  </span>
                                )}
                                {td.agent && (
                                  <span>
                                    Agent:{' '}
                                    {td.agent.full_name ||
                                      `${td.agent.first_name || ''} ${td.agent.last_name || ''}`.trim()}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                title="Vezi detalii"
                                onClick={() => setViewTestDrive(td)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                title="Editează"
                                onClick={() => setEditTestDrive(td)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive hover:text-destructive"
                                title="Șterge"
                                disabled={deleteTestDrive.isPending}
                                onClick={() => {
                                  setConfirmDialog({
                                    message: 'Sigur vrei să ștergi acest test drive?',
                                    onConfirm: () => deleteTestDrive.mutate(td.id),
                                  });
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Notes Tab */}
          <TabsContent
            value="notes"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Note</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 px-4 sm:px-6">
                {/* Add note form */}
                <div className="space-y-2">
                  <Textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Scrie o notă..."
                    rows={3}
                  />
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      disabled={!newNote.trim() || addNote.isPending}
                      onClick={() => {
                        if (!newNote.trim()) return;
                        addNote.mutate(newNote.trim(), {
                          onSuccess: () => setNewNote(''),
                        });
                      }}
                    >
                      {addNote.isPending ? 'Se adaugă...' : 'Adaugă notă'}
                    </Button>
                  </div>
                </div>

                <Separator />

                {/* Notes list */}
                {notesLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                ) : customerNotes.length === 0 ? (
                  <EmptyTabState icon={MessageSquare} message="Nicio notă pentru acest client." />
                ) : (
                  <div className="space-y-3">
                    {customerNotes.map((note) => (
                      <div
                        key={note.id}
                        className="rounded-md border p-3 space-y-2 overflow-hidden"
                      >
                        {editingNoteId === note.id ? (
                          <div className="space-y-2">
                            <Textarea
                              value={editingNoteContent}
                              onChange={(e) => setEditingNoteContent(e.target.value)}
                              rows={3}
                            />
                            <div className="flex gap-2 justify-end">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7"
                                onClick={() => setEditingNoteId(null)}
                              >
                                <X className="h-3 w-3 mr-1" />
                                Anulează
                              </Button>
                              <Button
                                size="sm"
                                className="h-7"
                                disabled={!editingNoteContent.trim() || updateNote.isPending}
                                onClick={() => {
                                  updateNote.mutate(
                                    { noteId: note.id, content: editingNoteContent.trim() },
                                    { onSuccess: () => setEditingNoteId(null) }
                                  );
                                }}
                              >
                                <Check className="h-3 w-3 mr-1" />
                                {updateNote.isPending ? 'Se salvează...' : 'Salvează'}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
                        )}
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>
                            {note.author?.full_name || 'Necunoscut'} &middot;{' '}
                            {safeFormatDate(note.created_at, 'dd MMM yyyy, HH:mm')}
                            {note.updated_at && note.updated_at !== note.created_at && ' (editat)'}
                          </span>
                          {note.created_by === profile?.id && editingNoteId !== note.id && (
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2"
                                onClick={() => {
                                  setEditingNoteId(note.id);
                                  setEditingNoteContent(note.content);
                                }}
                              >
                                <Pencil className="h-3 w-3 mr-1" />
                                Editează
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-destructive hover:text-destructive"
                                onClick={() => deleteNote.mutate(note.id)}
                                disabled={deleteNote.isPending}
                              >
                                <Trash2 className="h-3 w-3 mr-1" />
                                Șterge
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Communication Tab */}
          <TabsContent
            value="communication"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            {id && <CustomerCommunicationTab customerId={id} />}
          </TabsContent>

          {/* Service Tab */}
          <TabsContent
            value="service"
            className="flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <Wrench className="h-4 w-4" />
                  Comenzi Service ({customerServiceOrders.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                {customerServiceOrders.length === 0 ? (
                  <EmptyTabState
                    icon={Wrench}
                    message="Nicio comandă service pentru acest client."
                  />
                ) : (
                  <div className="space-y-3">
                    {customerServiceOrders.map((order) => {
                      const statusInfo = SERVICE_STATUSES.find((s) => s.value === order.status);
                      return (
                        <div
                          key={order.id}
                          className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                          onClick={() => navigate(`/service/${order.id}`)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ')
                              navigate(`/service/${order.id}`);
                          }}
                          role="button"
                          tabIndex={0}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium font-mono">
                                {order.order_number}
                              </span>
                              <Badge variant="outline" className="text-xs">
                                {statusInfo?.label || order.status}
                              </Badge>
                            </div>
                            {order.car && (
                              <p className="text-sm text-muted-foreground mt-1">
                                {order.car.make} {order.car.model}{' '}
                                {order.car.year ? `(${order.car.year})` : ''}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-medium">
                              {new Intl.NumberFormat('ro-RO', {
                                style: 'currency',
                                currency: order.currency || 'RON',
                                minimumFractionDigits: 0,
                              }).format(order.total_amount || 0)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {order.reception_date
                                ? format(new Date(order.reception_date), 'dd MMM yyyy', {
                                    locale: ro,
                                  })
                                : ''}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          {/* Facturi Tab */}
          <TabsContent
            value="facturi"
            className="flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <Receipt className="h-4 w-4" />
                  Facturi ({customerInvoices.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                {customerInvoices.length === 0 ? (
                  <EmptyTabState icon={Receipt} message="Nicio factură pentru acest client." />
                ) : (
                  <div className="space-y-3">
                    {customerInvoices.map((inv) => {
                      const statusInfo = ANAF_STATUSES.find((s) => s.value === inv.anaf_status);
                      return (
                        <div
                          key={inv.id}
                          className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                          onClick={() => navigate(`/facturi/${inv.id}`)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') navigate(`/facturi/${inv.id}`);
                          }}
                          role="button"
                          tabIndex={0}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium font-mono">
                                {inv.invoice_number || '—'}
                              </span>
                              <Badge variant="outline" className="text-xs">
                                {statusInfo?.label || inv.anaf_status}
                              </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground mt-1">
                              {inv.customer_name}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-medium">
                              {new Intl.NumberFormat('ro-RO', {
                                style: 'currency',
                                currency: inv.currency || 'RON',
                                minimumFractionDigits: 0,
                              }).format(inv.total_with_vat || 0)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {inv.issue_date
                                ? format(new Date(inv.issue_date), 'dd MMM yyyy', { locale: ro })
                                : ''}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Reserved Cars Tab */}
          <TabsContent
            value="reserved"
            className="flex-1 min-h-0 flex flex-col overflow-auto data-[state=inactive]:hidden"
          >
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Rezervări Active */}
              <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <CardHeader className="shrink-0 space-y-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Lock className="h-4 w-4" />
                      Rezervări Active
                    </CardTitle>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reservedCars.length > 0}
                      title={
                        reservedCars.length > 0
                          ? 'Anulează rezervarea curentă pentru a face alta'
                          : undefined
                      }
                      onClick={() => {
                        setReserveSearch('');
                        setSelectedReserveCarId(null);
                        setIsReserveDialogOpen(true);
                      }}
                    >
                      <Plus className="h-4 w-4 sm:mr-1" />
                      <span className="hidden sm:inline">Rezervă mașină</span>
                    </Button>
                  </div>
                  {selectedCancelCarIds.size > 0 && (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={isUpdatingCar}
                      onClick={() => {
                        setConfirmDialog({
                          message: `Anulezi ${selectedCancelCarIds.size} rezervări?`,
                          onConfirm: async () => {
                            const ids = Array.from(selectedCancelCarIds);
                            const results = await Promise.allSettled(
                              ids.map((carId) =>
                                unreserveCarRpc.mutateAsync({
                                  p_car_id: carId,
                                  p_new_status: 'available',
                                })
                              )
                            );
                            const failed = results.filter((r) => r.status === 'rejected').length;
                            const succeeded = results.length - failed;
                            if (failed === 0) {
                              toast.success(
                                ids.length === 1
                                  ? 'Rezervare anulată!'
                                  : `${ids.length} rezervări anulate!`
                              );
                            } else if (succeeded > 0) {
                              toast.warning(`${succeeded} anulate, ${failed} eșuate`);
                            } else {
                              toast.error('Eroare la anularea rezervărilor');
                            }
                            setSelectedCancelCarIds(new Set());
                          },
                        });
                      }}
                    >
                      {isUpdatingCar && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                      Anulează {selectedCancelCarIds.size}
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  {reservedCars.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Nicio rezervare activă
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {reservedCars.length > 1 && (
                        <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer px-1">
                          <Checkbox
                            checked={selectedCancelCarIds.size === reservedCars.length}
                            onCheckedChange={(checked) => {
                              setSelectedCancelCarIds(
                                checked ? new Set(reservedCars.map((c) => c.id)) : new Set()
                              );
                            }}
                          />
                          Selectează toate
                        </label>
                      )}
                      {reservedCars.map((car) => {
                        const matchingRes = allReservations.find(
                          (r) => r.car_id === car.id && !r.released_at
                        );
                        const resOrFallback =
                          matchingRes ||
                          ({
                            id: `fallback-${car.id}`,
                            car_id: car.id,
                            customer_id: id || null,
                            reserved_by: null,
                            reserved_at: car.updated_at || new Date().toISOString(),
                            released_at: null,
                            release_reason: null,
                            created_at: car.updated_at || new Date().toISOString(),
                            car: {
                              id: car.id,
                              make: car.make,
                              model: car.model,
                              year: car.year,
                              stock_number: car.stock_number,
                              vin: car.vin,
                              list_price: car.list_price,
                            },
                          } as (typeof allReservations)[0]);
                        return (
                          <div
                            key={car.id}
                            className={`flex items-center gap-3 rounded-md border p-3 transition-colors cursor-pointer ${selectedCancelCarIds.has(car.id) ? 'bg-muted/60' : 'hover:bg-muted/50'}`}
                            onClick={() => {
                              setViewingRes(resOrFallback);
                              setIsEditingRes(false);
                            }}
                          >
                            <Checkbox
                              checked={selectedCancelCarIds.has(car.id)}
                              onCheckedChange={() => {
                                setSelectedCancelCarIds((prev) => {
                                  const next = new Set(prev);
                                  next.has(car.id) ? next.delete(car.id) : next.add(car.id);
                                  return next;
                                });
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-medium">
                                  {car.make} {car.model} ({car.year})
                                </span>
                                <Badge className="bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/30">
                                  <Lock className="h-3 w-3 mr-1" />
                                  Rezervat
                                </Badge>
                                {matchingRes?.reservation_type === 'temporary' &&
                                  matchingRes.expires_at &&
                                  (() => {
                                    const hoursLeft = Math.max(
                                      0,
                                      Math.round(
                                        (new Date(matchingRes.expires_at).getTime() - Date.now()) /
                                          3600000
                                      )
                                    );
                                    return (
                                      <Badge
                                        variant="outline"
                                        className={`text-[10px] px-1.5 py-0 h-4 shrink-0 ${hoursLeft <= 6 ? 'border-red-300 text-red-600' : hoursLeft <= 24 ? 'border-amber-300 text-amber-600' : 'border-blue-300 text-blue-600'}`}
                                      >
                                        {hoursLeft === 0
                                          ? 'Expiră curând'
                                          : `Expiră în ${hoursLeft}h`}
                                      </Badge>
                                    );
                                  })()}
                                {matchingRes?.reservation_type === 'deposit' && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 h-4 border-green-300 text-green-600 shrink-0"
                                  >
                                    Cu avans
                                    {matchingRes.deposit_amount
                                      ? ` (${new Intl.NumberFormat('ro-RO').format(matchingRes.deposit_amount)} RON)`
                                      : ''}
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                                {car.stock_number && <span>Stoc: {car.stock_number}</span>}
                                {car.vin && <span className="font-mono">{car.vin}</span>}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-muted-foreground"
                                title="Editează rezervarea"
                                onClick={(e) => {
                                  e.stopPropagation();

                                  setEditCarId(resOrFallback.car_id);
                                  setViewingRes(resOrFallback);
                                  setIsEditingRes(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                title="Anulează rezervarea"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDialog({
                                    message: `Anulezi rezervarea pentru ${car.make} ${car.model}?`,
                                    onConfirm: async () => {
                                      try {
                                        await unreserveCarRpc.mutateAsync({
                                          p_car_id: car.id,
                                          p_new_status: 'available',
                                        });
                                        toast.success('Rezervare anulată!');
                                      } catch {
                                        toast.error('Eroare la anulare');
                                      }
                                    },
                                  });
                                }}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Istoric Rezervări — din car_reservations */}
              <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <CardHeader className="shrink-0">
                  <CardTitle className="text-base flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Istoric Rezervări
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  {pastReservations.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Nicio rezervare anterioară
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {pastReservations.map((res) => {
                        return (
                          <div
                            key={res.id}
                            className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                            onClick={() => {
                              setViewingRes(res);
                              setIsEditingRes(false);
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-medium">
                                  {res.car
                                    ? `${res.car.make} ${res.car.model} (${res.car.year})`
                                    : 'Mașină ștearsă'}
                                </span>
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] px-1.5 py-0 h-4 shrink-0 ${res.release_reason === 'expired' ? 'border-red-300 text-red-600' : res.release_reason === 'sold' ? 'border-green-300 text-green-600' : 'border-muted-foreground/30 text-muted-foreground'}`}
                                >
                                  {res.release_reason === 'expired'
                                    ? 'Expirată'
                                    : res.release_reason === 'sold'
                                      ? 'Vândut'
                                      : res.release_reason === 'replaced'
                                        ? 'Înlocuită'
                                        : 'Anulată'}
                                </Badge>
                                {res.reservation_type === 'deposit' && res.deposit_amount && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 h-4 border-green-300 text-green-600 shrink-0"
                                  >
                                    Avans:{' '}
                                    {new Intl.NumberFormat('ro-RO').format(res.deposit_amount)} RON
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                                {res.car?.stock_number && <span>Stoc: {res.car.stock_number}</span>}
                                {res.reserved_at && (
                                  <span>
                                    Rezervat: {safeFormatDate(res.reserved_at, 'dd MMM yyyy')}
                                  </span>
                                )}
                                {res.released_at && (
                                  <span>
                                    Eliberat: {safeFormatDate(res.released_at, 'dd MMM yyyy')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/*
             * Reservation detail/edit dialog
             *
             * Audit #9 — Verified behavior (not a bug):
             * - The car dropdown (editCarId) shows ALL available/reserved cars from the
             *   dealership (via useCars), not just this customer's cars. This is intentional:
             *   the user may want to reassign the reservation to a different car.
             * - There is no customer reassignment dropdown because we are already on the
             *   customer's detail page — the reservation is implicitly tied to this customer
             *   (id). The only toggle is "general" (no customer) vs "per client" (this customer).
             */}
            <Dialog
              open={!!viewingRes}
              onOpenChange={(open) => {
                if (!open) {
                  setViewingRes(null);
                  setIsEditingRes(false);
                  setEditCarId(null);
                  setEditCarSearch('');
                }
              }}
            >
              <DialogContent className="max-w-md [&>*]:min-w-0">
                {viewingRes &&
                  (() => {
                    const res = viewingRes;
                    const isActive = !res.released_at;
                    const carLabel = res.car
                      ? `${res.car.make} ${res.car.model} (${res.car.year})`
                      : 'Mașină ștearsă';
                    return (
                      <>
                        <DialogHeader>
                          <DialogTitle className="flex items-center gap-2">
                            <CalendarClock className="h-5 w-5" />
                            Detalii Rezervare
                          </DialogTitle>
                        </DialogHeader>

                        <div className="space-y-4">
                          {/* Status */}
                          <div className="flex items-center gap-2">
                            <div
                              className={`h-2.5 w-2.5 rounded-full ${isActive ? 'bg-amber-500' : res.release_reason === 'sold' ? 'bg-green-500' : 'bg-gray-400'}`}
                            />
                            <span className="text-sm font-medium">
                              {isActive
                                ? 'Activă'
                                : res.release_reason === 'sold'
                                  ? 'Vândut'
                                  : res.release_reason === 'replaced'
                                    ? 'Înlocuit'
                                    : 'Anulată'}
                            </span>
                          </div>

                          <Separator />

                          {/* Details grid: client, tip, data */}
                          <div className="grid grid-cols-2 gap-3 text-sm min-w-0">
                            <div className="min-w-0">
                              <p className="text-muted-foreground text-xs">Client</p>
                              <p className="font-medium truncate">
                                {customer
                                  ? customer.customer_type === 'business'
                                    ? customer.company_name
                                    : `${customer.first_name || ''} ${customer.last_name || ''}`.trim()
                                  : '—'}
                              </p>
                            </div>
                            <div>
                              <p className="text-muted-foreground text-xs">Tip rezervare</p>
                              <p className="font-medium">
                                {res.customer_id ? 'Per client' : 'Generală'}
                              </p>
                            </div>
                            <div>
                              <p className="text-muted-foreground text-xs">Data rezervare</p>
                              <p className="font-medium">
                                {safeFormatDate(res.reserved_at, 'dd MMM yyyy, HH:mm')}
                              </p>
                            </div>
                            {res.released_at && (
                              <>
                                <div>
                                  <p className="text-muted-foreground text-xs">Data eliberare</p>
                                  <p className="font-medium">
                                    {safeFormatDate(res.released_at, 'dd MMM yyyy, HH:mm')}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-muted-foreground text-xs">Motiv</p>
                                  <p className="font-medium">
                                    {res.release_reason === 'sold'
                                      ? 'Vândut'
                                      : res.release_reason === 'replaced'
                                        ? 'Înlocuit'
                                        : 'Anulat'}
                                  </p>
                                </div>
                              </>
                            )}
                          </div>

                          {/* Car card with link + price — hidden in edit mode */}
                          {!isEditingRes && res.car && (
                            <div className="rounded-md border p-3 space-y-1">
                              <p className="text-xs text-muted-foreground">Mașină</p>
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="font-medium truncate">{carLabel}</p>
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 flex-wrap">
                                    {res.car.stock_number && (
                                      <span>Stoc: {res.car.stock_number}</span>
                                    )}
                                    {res.car.vin && (
                                      <span className="font-mono">{res.car.vin}</span>
                                    )}
                                  </div>
                                  {res.car.list_price != null && res.car.list_price > 0 && (
                                    <p className="text-sm font-medium mt-1">
                                      {new Intl.NumberFormat('ro-RO', {
                                        style: 'currency',
                                        currency: 'EUR',
                                        minimumFractionDigits: 0,
                                      }).format(res.car.list_price)}
                                    </p>
                                  )}
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs shrink-0"
                                  onClick={() => window.open(`/cars/${res.car_id}`, '_blank')}
                                >
                                  <ExternalLink className="h-3.5 w-3.5 mr-1" />
                                  Deschide
                                </Button>
                              </div>
                            </div>
                          )}

                          {/* Edit mode */}
                          {isActive &&
                            isEditingRes &&
                            (() => {
                              const normalize = (s: string) =>
                                s
                                  .normalize('NFD')
                                  .replace(/[\u0300-\u036f]/g, '')
                                  .toLowerCase();
                              const editTerm = normalize(editCarSearch.trim());
                              const availableForEdit = allCars
                                .filter(
                                  (c) =>
                                    c.status === 'available' ||
                                    c.status === 'reserved' ||
                                    c.id === res.car_id
                                )
                                .sort((a, b) => {
                                  // Current car first, then available, then reserved
                                  if (a.id === res.car_id) return -1;
                                  if (b.id === res.car_id) return 1;
                                  return (
                                    (a.status === 'reserved' ? 1 : 0) -
                                    (b.status === 'reserved' ? 1 : 0)
                                  );
                                });
                              const filteredForEdit = editTerm
                                ? availableForEdit.filter((c) => {
                                    const fields = [
                                      c.make,
                                      c.model,
                                      c.year?.toString(),
                                      c.vin,
                                      c.stock_number,
                                    ].filter(Boolean) as string[];
                                    return fields.some((f) => normalize(f).includes(editTerm));
                                  })
                                : availableForEdit;
                              const selectedEditCar = allCars.find((c) => c.id === editCarId);
                              return (
                                <div className="space-y-4">
                                  {(() => {
                                    const selectedCarLabel = selectedEditCar
                                      ? `${selectedEditCar.make} ${selectedEditCar.model} (${selectedEditCar.year})${selectedEditCar.stock_number ? ` — ${selectedEditCar.stock_number}` : ''}`
                                      : null;
                                    return (
                                      <div className="space-y-2">
                                        <Label className="text-xs">Selectează mașina</Label>
                                        <Popover
                                          open={editCarSearchOpen}
                                          onOpenChange={setEditCarSearchOpen}
                                        >
                                          <PopoverTrigger asChild>
                                            <Button
                                              variant="outline"
                                              role="combobox"
                                              className="w-full justify-between font-normal overflow-hidden"
                                            >
                                              <span className="truncate">
                                                {selectedCarLabel || 'Caută mașină...'}
                                              </span>
                                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                          </PopoverTrigger>
                                          <PopoverContent
                                            className="w-[--radix-popover-trigger-width] p-0"
                                            align="start"
                                          >
                                            <Command shouldFilter={false}>
                                              <CommandInput
                                                placeholder="Caută după marcă, model, stoc, VIN..."
                                                value={editCarSearch}
                                                onValueChange={setEditCarSearch}
                                              />
                                              <CommandList>
                                                <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                                                <CommandGroup>
                                                  {filteredForEdit.map((c) => {
                                                    const isReservedCar =
                                                      c.status === 'reserved' &&
                                                      c.id !== res.car_id;
                                                    const carName = `${c.make} ${c.model} (${c.year})${c.stock_number ? ` — ${c.stock_number}` : ''}`;
                                                    return (
                                                      <CommandItem
                                                        key={c.id}
                                                        value={c.id}
                                                        disabled={isReservedCar}
                                                        onSelect={() => {
                                                          if (isReservedCar) return;
                                                          setEditCarId(c.id);
                                                          setEditCarSearchOpen(false);
                                                          setEditCarSearch('');
                                                        }}
                                                        className={
                                                          isReservedCar ? 'opacity-50' : ''
                                                        }
                                                      >
                                                        <Check
                                                          className={cn(
                                                            'mr-2 h-4 w-4',
                                                            editCarId === c.id
                                                              ? 'opacity-100'
                                                              : 'opacity-0'
                                                          )}
                                                        />
                                                        <div className="flex-1 min-w-0">
                                                          <div className="flex items-center gap-2">
                                                            <span className="text-xs font-medium truncate">
                                                              {carName}
                                                            </span>
                                                            {isReservedCar && (
                                                              <Badge
                                                                variant="outline"
                                                                className="text-[10px] px-1.5 py-0 h-4 border-amber-300 text-amber-600 shrink-0"
                                                              >
                                                                Rezervat
                                                              </Badge>
                                                            )}
                                                          </div>
                                                          <div className="text-xs text-muted-foreground truncate">
                                                            {c.vin && (
                                                              <span className="font-mono">
                                                                {c.vin}
                                                              </span>
                                                            )}
                                                            {c.list_price != null &&
                                                              c.list_price > 0 && (
                                                                <span className="font-semibold text-foreground">
                                                                  {c.vin ? ' • ' : ''}
                                                                  {new Intl.NumberFormat('ro-RO', {
                                                                    style: 'currency',
                                                                    currency: 'EUR',
                                                                    minimumFractionDigits: 0,
                                                                  }).format(c.list_price)}
                                                                </span>
                                                              )}
                                                          </div>
                                                        </div>
                                                      </CommandItem>
                                                    );
                                                  })}
                                                </CommandGroup>
                                              </CommandList>
                                            </Command>
                                          </PopoverContent>
                                        </Popover>
                                      </div>
                                    );
                                  })()}
                                </div>
                              );
                            })()}
                        </div>

                        {/* Footer actions */}
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                          {isActive && !isEditingRes && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEditCarId(res.car_id);
                                  setIsEditingRes(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5 mr-1" />
                                Editează
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => {
                                  setConfirmDialog({
                                    message: 'Anulezi această rezervare?',
                                    onConfirm: async () => {
                                      setIsSavingRes(true);
                                      try {
                                        await unreserveCarRpc.mutateAsync({
                                          p_car_id: res.car_id,
                                          p_new_status: 'available',
                                        });
                                        toast.success('Rezervare anulată!');
                                        setViewingRes(null);
                                      } catch {
                                        toast.error('Eroare la anulare');
                                      } finally {
                                        setIsSavingRes(false);
                                      }
                                    },
                                  });
                                }}
                                disabled={isSavingRes}
                              >
                                {isSavingRes && (
                                  <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                                )}
                                Anulează rezervarea
                              </Button>
                            </>
                          )}
                          {isActive && isEditingRes && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setIsEditingRes(false)}
                              >
                                Anulează
                              </Button>
                              <Button
                                size="sm"
                                disabled={isSavingRes || !editCarId}
                                onClick={async () => {
                                  setIsSavingRes(true);
                                  try {
                                    const newCustomerId = id!;
                                    // If car changed, reserve new car first then release old one
                                    if (editCarId && editCarId !== res.car_id) {
                                      await reserveCarRpc.mutateAsync({
                                        p_car_id: editCarId,
                                        p_customer_id: newCustomerId,
                                      });
                                      try {
                                        await unreserveCarRpc.mutateAsync({
                                          p_car_id: res.car_id,
                                          p_new_status: 'available',
                                        });
                                      } catch {
                                        // Rollback: release the newly reserved car to avoid 2 active reservations
                                        await unreserveCarRpc.mutateAsync({
                                          p_car_id: editCarId,
                                          p_new_status: 'available',
                                        });
                                        throw new Error('Swap rezervare eșuat — rollback efectuat');
                                      }
                                    } else {
                                      await updateReservation.mutateAsync({
                                        id: res.id,
                                        customer_id: newCustomerId,
                                      });
                                      await updateCar({ id: res.car_id, sold_to: newCustomerId });
                                    }
                                    toast.success('Rezervare actualizată!');
                                    setViewingRes(null);
                                    setIsEditingRes(false);
                                  } catch {
                                    toast.error('Eroare la salvare');
                                  } finally {
                                    setIsSavingRes(false);
                                  }
                                }}
                              >
                                {isSavingRes && (
                                  <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                                )}
                                Salvează
                              </Button>
                            </>
                          )}
                        </div>
                      </>
                    );
                  })()}
              </DialogContent>
            </Dialog>
          </TabsContent>

          {/* Tasks Tab */}
          <TabsContent
            value="tasks"
            className="flex-1 min-h-0 flex flex-col overflow-auto data-[state=inactive]:hidden"
          >
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Active Tasks */}
              <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <CardHeader className="shrink-0 space-y-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      <ClipboardList className="h-4 w-4" />
                      Task-uri Active
                    </CardTitle>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingTask(null);
                        setIsTaskFormOpen(true);
                      }}
                    >
                      <Plus className="h-4 w-4 sm:mr-1" />
                      <span className="hidden sm:inline">Adaugă task</span>
                    </Button>
                  </div>
                  {selectedTaskIds.size > 0 && (
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-green-600 border-green-200 hover:bg-green-50 hover:text-green-700"
                        disabled={updateTask.isPending}
                        onClick={async () => {
                          const ids = Array.from(selectedTaskIds);
                          await Promise.all(
                            ids.map((tid) =>
                              updateTask.mutateAsync({ id: tid, status: 'completed' })
                            )
                          );
                          toast.success(`${ids.length} task-uri finalizate!`);
                          setSelectedTaskIds(new Set());
                        }}
                      >
                        {updateTask.isPending && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                        Finalizează {selectedTaskIds.size}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={deleteTask.isPending}
                        onClick={() => {
                          setConfirmDialog({
                            message: `Ștergi ${selectedTaskIds.size} task-uri?`,
                            onConfirm: async () => {
                              const ids = Array.from(selectedTaskIds);
                              await Promise.allSettled(ids.map((tid) => deleteTask.mutateAsync(tid)));
                              toast.success(`${ids.length} task-uri șterse!`);
                              setSelectedTaskIds(new Set());
                            },
                          });
                        }}
                      >
                        {deleteTask.isPending && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                        Șterge {selectedTaskIds.size}
                      </Button>
                    </div>
                  )}
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  {(() => {
                    const activeTasks = customerTasks.filter(
                      (t) => t.status !== 'completed' && t.status !== 'cancelled'
                    );
                    if (activeTasks.length === 0) {
                      return (
                        <p className="text-sm text-muted-foreground text-center py-4">
                          Niciun task activ
                        </p>
                      );
                    }
                    return (
                      <div className="space-y-2">
                        {activeTasks.length > 1 && (
                          <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer px-1">
                            <Checkbox
                              checked={selectedTaskIds.size === activeTasks.length}
                              onCheckedChange={(checked) => {
                                setSelectedTaskIds(
                                  checked ? new Set(activeTasks.map((t) => t.id)) : new Set()
                                );
                              }}
                            />
                            Selectează toate
                          </label>
                        )}
                        {activeTasks.map((task) => {
                          const priorityInfo = TASK_PRIORITIES.find(
                            (p) => p.value === task.priority
                          );
                          const typeLabel = TASK_TYPES.find(
                            (t) => t.value === task.task_type
                          )?.label;
                          const _priorityColor =
                            task.priority === 'high'
                              ? 'bg-orange-500'
                              : task.priority === 'medium'
                                ? 'bg-yellow-500'
                                : 'bg-gray-400';
                          return (
                            <div
                              key={task.id}
                              className={`group flex items-center rounded-md border p-3 transition-colors ${selectedTaskIds.has(task.id) ? 'bg-muted/60' : 'hover:bg-muted/50'}`}
                            >
                              <div className="flex items-center pr-2">
                                <Checkbox
                                  checked={selectedTaskIds.has(task.id)}
                                  onCheckedChange={() => {
                                    setSelectedTaskIds((prev) => {
                                      const next = new Set(prev);
                                      next.has(task.id) ? next.delete(task.id) : next.add(task.id);
                                      return next;
                                    });
                                  }}
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-medium">{task.title}</span>
                                  <Badge
                                    variant="outline"
                                    className="rounded-md text-[10px] px-1.5 py-0"
                                  >
                                    {priorityInfo?.label || 'Normal'}
                                  </Badge>
                                </div>
                                {task.description && (
                                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                    {task.description}
                                  </p>
                                )}
                                <div className="flex items-center justify-between mt-2">
                                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                    {task.due_date && (
                                      <span className="flex items-center gap-1">
                                        <Calendar className="h-3 w-3" />
                                        {safeFormatDate(task.due_date, 'dd MMM yyyy')}
                                      </span>
                                    )}
                                    {typeLabel && (
                                      <span className="flex items-center gap-1">
                                        <Tag className="h-3 w-3" />
                                        {typeLabel}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex gap-1">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-50"
                                      onClick={() =>
                                        updateTask.mutate({ id: task.id, status: 'completed' })
                                      }
                                      disabled={updateTask.isPending}
                                      title="Finalizează task"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7"
                                      onClick={() => setViewTask(task)}
                                      title="Vezi detalii"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7"
                                      onClick={() => handleEditTask(task)}
                                      title="Editează"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-destructive hover:text-destructive"
                                      onClick={() => handleDeleteTask(task.id)}
                                      disabled={deleteTask.isPending}
                                      title="Șterge"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>

              {/* Completed / Cancelled Tasks */}
              <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <CardHeader className="shrink-0">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4" />
                    Task-uri Finalizate
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  {(() => {
                    const doneTasks = customerTasks
                      .filter((t) => t.status === 'completed' || t.status === 'cancelled')
                      .sort(
                        (a, b) =>
                          new Date(b.updated_at || b.created_at).getTime() -
                          new Date(a.updated_at || a.created_at).getTime()
                      );
                    if (doneTasks.length === 0) {
                      return (
                        <p className="text-sm text-muted-foreground text-center py-4">
                          Niciun task finalizat
                        </p>
                      );
                    }
                    return (
                      <div className="space-y-2">
                        {doneTasks.map((task) => {
                          const typeLabel = TASK_TYPES.find(
                            (t) => t.value === task.task_type
                          )?.label;
                          const _priorityColor =
                            task.status === 'completed' ? 'bg-green-500' : 'bg-gray-400';
                          return (
                            <div
                              key={task.id}
                              className="group flex items-center rounded-md border p-3 opacity-75 hover:opacity-100 transition-all"
                            >
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-medium">{task.title}</span>
                                  {task.status === 'completed' ? (
                                    <Badge className="bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800 text-[10px] px-1.5 py-0">
                                      Finalizat
                                    </Badge>
                                  ) : (
                                    <Badge className="bg-gray-100 text-gray-500 border-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800 text-[10px] px-1.5 py-0">
                                      Anulat
                                    </Badge>
                                  )}
                                </div>
                                <div className="flex items-center justify-between mt-2">
                                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                    {task.due_date && (
                                      <span className="flex items-center gap-1">
                                        <Calendar className="h-3 w-3" />
                                        {safeFormatDate(task.due_date, 'dd MMM yyyy')}
                                      </span>
                                    )}
                                    {typeLabel && (
                                      <span className="flex items-center gap-1">
                                        <Tag className="h-3 w-3" />
                                        {typeLabel}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex gap-1">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7"
                                      onClick={() => setViewTask(task)}
                                      title="Vezi detalii"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7"
                                      onClick={() => handleEditTask(task)}
                                      title="Editează"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-destructive hover:text-destructive"
                                      onClick={() => handleDeleteTask(task.id)}
                                      disabled={deleteTask.isPending}
                                      title="Șterge"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Activity Tab */}
          <TabsContent
            value="activity"
            className="flex-1 min-h-0 flex flex-col overflow-auto data-[state=inactive]:hidden"
          >
            <Card className="flex flex-col min-h-[350px] max-h-[60vh]">
              <CardHeader className="pb-3 shrink-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <History className="h-4 w-4" />
                  Istoric Activitate
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                {activityLog.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    Nicio activitate înregistrată.
                  </p>
                ) : (
                  <div className="relative pl-6 space-y-4">
                    <div className="absolute left-2 top-2 bottom-2 w-px bg-border" />
                    {activityLog.map((entry) => {
                      const dotColor =
                        entry.entity_type === 'contracts'
                          ? 'bg-primary'
                          : entry.entity_type === 'tasks'
                            ? 'bg-amber-500'
                            : entry.entity_type === 'notes'
                              ? 'bg-purple-500'
                              : entry.entity_type === 'cars'
                                ? 'bg-blue-500'
                                : entry.entity_type === 'service_orders'
                                  ? 'bg-green-500'
                                  : entry.entity_type === 'customer'
                                    ? 'bg-emerald-500'
                                    : 'bg-muted-foreground';
                      return (
                        <div key={entry.id} className="relative flex items-start gap-3">
                          <div
                            className={`absolute -left-6 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background ${dotColor}`}
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm">{entry.description}</p>
                            <p className="text-xs text-muted-foreground">
                              {entry.user_name && <span>{entry.user_name} &middot; </span>}
                              {safeFormatDate(entry.created_at, 'dd MMM yyyy, HH:mm')}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>{/* /main content */}
      </div>{/* /body flex */}

      {/* Reserve Car Dialog */}
      <Dialog open={isReserveDialogOpen} onOpenChange={setIsReserveDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[80vh] sm:max-h-[55vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Car className="h-5 w-5" />
              Rezervă mașină
            </DialogTitle>
            <DialogDescription>Selectează o mașină disponibilă pentru rezervare.</DialogDescription>
          </DialogHeader>
          {reservedCars.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
              <p className="font-medium text-amber-800">
                Clientul are deja{' '}
                {reservedCars.length === 1
                  ? 'o mașină rezervată'
                  : `${reservedCars.length} mașini rezervate`}
                :
              </p>
              <ul className="mt-1 space-y-0.5 text-amber-700">
                {reservedCars.map((car) => (
                  <li key={car.id}>
                    • {car.make} {car.model} ({car.year})
                    {car.stock_number ? ` — #${car.stock_number}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Caută după marcă, model, an, VIN, nr. stoc..."
              value={reserveSearch}
              onChange={(e) => setReserveSearch(e.target.value)}
              className="pl-9"
              autoFocus={!('ontouchstart' in window || navigator.maxTouchPoints > 0)}
            />
          </div>
          <div className="flex-1 overflow-y-auto space-y-2">
            {(() => {
              const normalize = (s: string) =>
                s
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')
                  .toLowerCase();
              const term = normalize(reserveSearch.trim());
              const listableCars = allCars
                .filter((c) => c.status === 'available' || c.status === 'reserved')
                .sort(
                  (a, b) => (a.status === 'reserved' ? 1 : 0) - (b.status === 'reserved' ? 1 : 0)
                );
              const filtered = term
                ? listableCars.filter((c) => {
                    const fields = [
                      c.make,
                      c.model,
                      c.year?.toString(),
                      c.vin,
                      c.stock_number,
                    ].filter(Boolean) as string[];
                    return fields.some((f) => normalize(f).includes(term));
                  })
                : listableCars;

              if (filtered.length === 0) {
                return (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    {listableCars.length === 0
                      ? 'Nu există mașini disponibile.'
                      : 'Nicio mașină găsită.'}
                  </p>
                );
              }

              return filtered.map((car) => {
                const isReserved = car.status === 'reserved';
                const isSelected = selectedReserveCarId === car.id;
                return (
                  <button
                    type="button"
                    key={car.id}
                    disabled={isReserved}
                    onClick={() => {
                      if (isReserved) return;
                      setSelectedReserveCarId(isSelected ? null : car.id);
                    }}
                    className={`flex items-center gap-3 rounded-md border p-3 transition-colors w-full text-left ${isReserved ? 'opacity-50 cursor-not-allowed' : isSelected ? 'bg-muted/60 border-primary' : 'hover:bg-muted/50 cursor-pointer'}`}
                  >
                    <div
                      className={`h-4 w-4 shrink-0 rounded-full border flex items-center justify-center ${isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40'}`}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium truncate">
                          {car.make} {car.model} ({car.year})
                        </span>
                        {isReserved && (
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 h-4 border-amber-300 text-amber-600 shrink-0"
                          >
                            Rezervat
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                        {car.stock_number && <span>Stoc: {car.stock_number}</span>}
                        {car.vin && <span className="font-mono">{car.vin}</span>}
                      </div>
                    </div>
                    <div className="text-right shrink-0 self-end">
                      {car.list_price != null && car.list_price > 0 && (
                        <p className="text-xs text-muted-foreground font-medium">
                          {new Intl.NumberFormat('ro-RO', {
                            style: 'currency',
                            currency: 'EUR',
                            minimumFractionDigits: 0,
                          }).format(car.list_price)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              });
            })()}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsReserveDialogOpen(false)}>
              Anulează
            </Button>
            <Button
              disabled={!selectedReserveCarId || isUpdatingCar}
              onClick={async () => {
                if (!selectedReserveCarId) return;
                try {
                  await reserveCarRpc.mutateAsync({
                    p_car_id: selectedReserveCarId,
                    p_customer_id: id!,
                  });
                  toast.success('Mașină rezervată cu succes!');
                  setSelectedReserveCarId(null);
                  setIsReserveDialogOpen(false);
                } catch (err: any) {
                  if (err?.code === '23505') {
                    toast.error(
                      'Mașina are deja o rezervare activă. Anulează rezervarea existentă pentru a face una nouă.'
                    );
                  } else {
                    toast.error('Eroare la rezervarea mașinii');
                  }
                }
              }}
            >
              {isUpdatingCar && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Rezervă
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Generic Confirm Dialog */}
      <AlertDialog open={!!confirmDialog} onOpenChange={(open) => { if (!open) setConfirmDialog(null); }}>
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

      <TaskViewDialog
        open={!!viewTask}
        onOpenChange={(open) => {
          if (!open) setViewTask(null);
        }}
        task={viewTask}
      />

      <TestDriveViewDialog
        open={!!viewTestDrive}
        onOpenChange={(open) => {
          if (!open) setViewTestDrive(null);
        }}
        testDrive={viewTestDrive}
      />

      <TestDriveEditDialog
        open={!!editTestDrive}
        onOpenChange={(open) => {
          if (!open) setEditTestDrive(null);
        }}
        testDrive={editTestDrive}
      />

      <TestDriveAddDialog
        open={isAddTestDriveOpen}
        onOpenChange={setIsAddTestDriveOpen}
        customerId={id || ''}
      />
    </div>
  );
};

/* Helper Components */

const EmptyTabState = ({ icon: Icon, message }: { icon: typeof FileText; message: string }) => (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    <div className="rounded-full bg-muted p-3">
      <Icon className="h-8 w-8 text-muted-foreground" />
    </div>
    <p className="mt-3 text-sm text-muted-foreground">{message}</p>
  </div>
);

export default CustomerDetailsPage;
