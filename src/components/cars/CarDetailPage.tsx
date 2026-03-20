import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CarFront,
  Car as CarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  ClipboardList,
  Copy,
  DollarSign,
  ExternalLink,
  Eye,
  FileText,
  Fuel,
  Gauge,
  GitCompareArrows,
  History,
  Image,
  ImageIcon,
  Key,
  ListChecks,
  Loader2,
  MapPin,
  MessageSquare,
  Palette,
  Pencil,
  Plus,
  Search,
  Settings,
  Share2,
  StickyNote,
  Tag,
  Trash2,
  Truck,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { SaleStatusBadge } from '@/components/sales/SaleStatusBadge';
import { ServiceFormDialog } from '@/components/service/ServiceFormDialog';
import { ServiceStatusBadge } from '@/components/service/ServiceStatusBadge';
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
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
} from '@/components/ui/carousel';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
import { EQUIPMENT_CATEGORIES } from '@/constants/carEquipment';
import { useCompare } from '@/contexts/CompareContext';
import { useAuth } from '@/hooks/useAuth';
import { useCarActivityLog } from '@/hooks/useCarActivityLog';
import { useCarNotes } from '@/hooks/useCarNotes';
import { useCarReservationsByCar } from '@/hooks/useCarReservations';
import { useWaitlistByCar, useWaitlistMutations } from '@/hooks/useReservationWaitlist';
import type { Car } from '@/hooks/useCars';
import type { ActivityLogEntry } from '@/hooks/useCustomerActivityLog';
import { useCustomers } from '@/hooks/useCustomers';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';
import { type ServiceOrderWithRelations, useServiceOrders } from '@/hooks/useServiceOrders';
import { TASK_PRIORITIES, TASK_TYPES, type TaskWithRelations, useTasks } from '@/hooks/useTasks';
import { useTestDrivesByCar } from '@/hooks/useTestDrives';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { cn, safeFormatDate } from '@/lib/utils';
import { CustomerTypeBadge } from '../customers/CustomerTypeBadge';
import { CarStatusBadge } from './CarStatusBadge';
import { ItpRcaAlerts } from './ItpRcaBadge';
import { ShareCarDialog } from './ShareCarDialog';

interface CarDetailPageProps {
  car: Car;
  onBack: () => void;
  onEdit: (car: Car) => void;
  onDelete: (car: Car) => void;
  onStatusChange: (carId: string, status: string) => void;
  onUpdateCar: (data: { id: string; [key: string]: unknown }) => Promise<unknown>;
  onReserve?: (car: Car) => void;
  onCancelReservations?: (
    reservationIds: { car_id: string; customer_id: string | null }[]
  ) => Promise<void>;
  onUpdateReservation?: (reservationId: string, customerId: string | null) => Promise<void>;
  onCreateDocument?: (car: Car, type?: string) => void;
  onAddTestDrive?: () => void;
  isUpdating?: boolean;
}

const STATUSES = [
  { value: 'available', label: 'Disponibil', color: 'bg-green-500' },
  { value: 'reserved', label: 'Rezervat', color: 'bg-yellow-500' },
  { value: 'in_transit', label: 'Pe drum', color: 'bg-purple-500' },
  { value: 'in_compliance', label: 'Conformizare', color: 'bg-sky-500' },
  { value: 'sold', label: 'Vândut', color: 'bg-red-500' },
];

function formatCurrency(value: number | null | undefined, currency: 'EUR' | 'RON' = 'EUR'): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('ro-RO').format(value);
}

function calculateDaysInInventory(createdAt: string | null): number {
  if (!createdAt) return 0;
  const created = new Date(createdAt);
  const now = new Date();
  return Math.ceil(Math.abs(now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24));
}

const DetailRow = ({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}) => {
  if (value == null || value === '' || value === '-' || value === '—') return null;
  return (
    <div className="flex items-start justify-between py-1.5">
      <div className="flex items-center gap-2 text-muted-foreground">
        {Icon && <Icon className="h-4 w-4" />}
        <span className="text-sm">{label}</span>
      </div>
      <span className="text-sm font-medium text-right max-w-[60%]">{value}</span>
    </div>
  );
};

function getActivityDotColor(actionType: string): string {
  if (actionType.startsWith('contract')) return 'bg-primary';
  if (actionType.startsWith('task')) return 'bg-amber-500';
  if (actionType.startsWith('car_reserved') || actionType.startsWith('car_reservation'))
    return 'bg-purple-500';
  if (actionType.startsWith('car')) return 'bg-blue-500';
  if (actionType.startsWith('service')) return 'bg-green-500';
  if (actionType.startsWith('deal')) return 'bg-emerald-500';
  if (actionType.startsWith('test_drive')) return 'bg-cyan-500';
  return 'bg-muted-foreground';
}

function ActivityTimeline({ entries }: { entries: ActivityLogEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-8">
        Nicio activitate inregistrata.
      </p>
    );
  }

  return (
    <div className="relative pl-6 space-y-4">
      <div className="absolute left-2 top-2 bottom-2 w-px bg-border" />
      {entries.map((entry) => {
        const dotColor = getActivityDotColor(entry.action_type);
        return (
          <div key={entry.id} className="relative flex items-start gap-3">
            <div
              className={`absolute -left-6 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background ${dotColor}`}
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm">{entry.description?.replace(/\s*\(cancelled\)\s*/gi, '')}</p>
              <p className="text-xs text-muted-foreground">
                {entry.user_name && <span>{entry.user_name} &middot; </span>}
                {safeFormatDate(entry.created_at, 'dd MMM yyyy, HH:mm')}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Inline notes editor
// Inline feature adder
function FeatureAdder({
  carId,
  currentFeatures,
  onSave,
}: {
  carId: string;
  currentFeatures: string[];
  onSave: (data: { id: string; [key: string]: unknown }) => Promise<unknown>;
}) {
  const [newFeature, setNewFeature] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    const trimmed = newFeature.trim();
    if (!trimmed || currentFeatures.includes(trimmed)) return;
    setSaving(true);
    try {
      await onSave({ id: carId, features: [...currentFeatures, trimmed] });
      setNewFeature('');
    } finally {
      setSaving(false);
    }
  };

  const _handleRemove = async (feature: string) => {
    setSaving(true);
    try {
      await onSave({ id: carId, features: currentFeatures.filter((f) => f !== feature) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center gap-2 mt-3 pt-3 border-t">
      <Input
        value={newFeature}
        onChange={(e) => setNewFeature(e.target.value)}
        placeholder="Adauga dotare..."
        className="flex-1 h-8 text-sm"
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            handleAdd();
          }
        }}
        disabled={saving}
      />
      <Button
        size="sm"
        variant="outline"
        className="h-8"
        onClick={handleAdd}
        disabled={!newFeature.trim() || saving}
      >
        {saving ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Plus className="h-3.5 w-3.5" />
        )}
      </Button>
    </div>
  );
}

export function CarDetailPage({
  car,
  onBack,
  onEdit,
  onDelete,
  onStatusChange,
  onUpdateCar,
  onReserve,
  onCancelReservations,
  onUpdateReservation,
  onCreateDocument,
  onAddTestDrive,
  isUpdating,
}: CarDetailPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuth();
  const { addCar, isSelected } = useCompare();
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [displayCurrency, setDisplayCurrency] = useState<'EUR' | 'RON'>('EUR');
  const [equipmentSearch, setEquipmentSearch] = useState('');

  // Normalize diacritics for search (ă→a, î→i, ș→s, ț→t, â→a)
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  // Tab persistence via hash (controlled)
  const validTabs = [
    'gallery',
    'specs',
    'equipment',
    'financials',
    'prices',
    'documents',
    'tasks',
    'service',
    'reservations',
    'testdrives',
    'notes',
    'activity',
  ];
  const hashTab = location.hash.replace('#', '');
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const resolvedHash = hashTab === 'activity' && isDesktop ? 'gallery' : hashTab;
  const activeTab = validTabs.includes(resolvedHash) ? resolvedHash : 'gallery';
  const changeTab = (val: string) => navigate(`#${val}`, { replace: true });

  // Fetch price history
  const { data: priceHistory = [] } = useQuery({
    queryKey: ['car-price-history', car.id],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          // Table not yet in generated types — will be added after migration is applied
          .from('car_price_history' as 'cars')
          .select('id, old_price, new_price, price_field, changed_at, changed_by')
          .eq('car_id', car.id)
          .order('changed_at', { ascending: false });
        if (error) return [];
        return data || [];
      } catch {
        return [];
      }
    },
    enabled: !!car.id && activeTab === 'prices',
    retry: false,
  });

  // Fetch activity log
  const { data: activityLog = [] } = useCarActivityLog(car.id);

  // Fetch test drives for this car
  const { data: carTestDrives = [] } = useTestDrivesByCar(car.id);

  // Check if car has an active sale
  const { data: carSale } = useQuery({
    queryKey: ['car-sale', car.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales')
        .select(
          'id, status, customer:customers!customer_id(first_name, last_name, company_name, customer_type)'
        )
        .eq('car_id', car.id)
        .not('status', 'eq', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!car.id,
  });

  // Active pipeline deals for this car (prevents double-selling)
  const { data: activePipelineDeals = [] } = useQuery({
    queryKey: ['car-pipeline-deals', car.id],
    queryFn: async () => {
      if (!car.id) return [];
      const { data, error } = await supabase
        .from('sales_pipeline')
        .select(
          'id, deal_name, stage, expected_price, created_at, customer:customers!customer_id(first_name, last_name, company_name, customer_type)'
        )
        .eq('car_id', car.id)
        .not('stage', 'in', '("castigat","pierdut")')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!car.id,
  });

  // Tasks for this car (only car-linked, no customer)
  const {
    tasks: allTasks,
    addTask,
    updateTask,
    deleteTask,
    completeTask,
  } = useTasks({ status: ['pending', 'completed', 'cancelled'] });
  const carTasks = useMemo(
    () => allTasks.filter((t) => t.related_car_id === car.id && !t.related_customer_id),
    [allTasks, car.id]
  );
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithRelations | null>(null);
  const [viewTask, setViewTask] = useState<TaskWithRelations | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());

  // Service orders for this car
  const {
    orders: carServiceOrders,
    addOrder,
    updateOrder,
    updateStatus: updateServiceStatus,
    deleteOrder,
    isLoading: serviceLoading,
  } = useServiceOrders({ carId: car.id });
  const [isServiceFormOpen, setIsServiceFormOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceOrderWithRelations | null>(null);
  const activeServices = useMemo(
    () => carServiceOrders.filter((o) => o.status === 'scheduled' || o.status === 'in_service'),
    [carServiceOrders]
  );
  const completedServices = useMemo(
    () => carServiceOrders.filter((o) => o.status === 'completed' || o.status === 'cancelled'),
    [carServiceOrders]
  );

  // Car reservations
  const {
    reservations: allCarReservations,
    activeReservations: activeCarReservations,
    pastReservations: pastCarReservations,
    isLoading: reservationsLoading,
  } = useCarReservationsByCar(car.id);
  const [selectedCancelResIds, setSelectedCancelResIds] = useState<Set<string>>(new Set());
  const [cancelConfirmResId, setCancelConfirmResId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [viewingReservation, setViewingReservation] = useState<
    (typeof allCarReservations)[0] | null
  >(null);
  const [isEditingReservation, setIsEditingReservation] = useState(false);
  const [editReserveType, setEditReserveType] = useState<'general' | 'customer'>('general');
  const [editCustomerId, setEditCustomerId] = useState<string | null>(null);
  const [editCustomerSearchOpen, setEditCustomerSearchOpen] = useState(false);
  const [editCustomerSearch, setEditCustomerSearch] = useState('');
  const [isSavingReservation, setIsSavingReservation] = useState(false);
  const { customers } = useCustomers();

  // Customers with active reservations (any car)
  const { data: customersWithReservation = new Set<string>() } = useQuery({
    queryKey: [...queryKeys.carReservations, 'active-customer-ids'],
    queryFn: async () => {
      const { data } = await supabase
        .from('car_reservations')
        .select('customer_id')
        .is('released_at', null)
        .not('customer_id', 'is', null);
      const ids = new Set<string>();
      for (const row of data || []) {
        if (row.customer_id) ids.add(row.customer_id);
      }
      return ids;
    },
  });

  // Waitlist
  const { waitlist, isLoading: waitlistLoading } = useWaitlistByCar(car.id);
  const { addToWaitlist, removeFromWaitlist, promoteFromWaitlist } = useWaitlistMutations();
  const [showWaitlistCustomerPicker, setShowWaitlistCustomerPicker] = useState(false);
  const [waitlistCustomerSearch, setWaitlistCustomerSearch] = useState('');
  const [waitlistCustomerSearchOpen, setWaitlistCustomerSearchOpen] = useState(false);
  const [waitlistSelectedCustomerId, setWaitlistSelectedCustomerId] = useState<string>('');

  const filteredWaitlistCustomers = useMemo(() => {
    if (!waitlistCustomerSearch) return customers;
    const normalize = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const term = normalize(waitlistCustomerSearch);
    return customers.filter((customer) => {
      const name =
        customer.customer_type === 'business'
          ? customer.company_name || ''
          : `${customer.first_name || ''} ${customer.last_name || ''}`;
      return (
        normalize(name).includes(term) ||
        normalize(customer.email || '').includes(term) ||
        customer.phone?.includes(waitlistCustomerSearch)
      );
    });
  }, [customers, waitlistCustomerSearch]);

  const filteredEditCustomers = useMemo(() => {
    if (!editCustomerSearch) return customers;
    const normalize = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const term = normalize(editCustomerSearch);
    return customers.filter((c) => {
      const name =
        c.customer_type === 'business'
          ? c.company_name || ''
          : `${c.first_name || ''} ${c.last_name || ''}`;
      return (
        normalize(name).includes(term) ||
        normalize(c.email || '').includes(term) ||
        c.phone?.includes(editCustomerSearch)
      );
    });
  }, [customers, editCustomerSearch]);

  // Car notes
  const {
    notes: carNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useCarNotes(car.id);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  // Fetch all images
  const { data: carImages } = useQuery({
    queryKey: ['car-images', car.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('car_images')
        .select('*')
        .eq('car_id', car.id)
        .order('is_primary', { ascending: false })
        .order('display_order', { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!car.id,
  });

  const hasListPrice = car.list_price != null && car.list_price > 0;
  const hasTotalCost = car.total_cost != null && car.total_cost > 0;
  const potentialProfit = hasListPrice && hasTotalCost ? car.list_price! - car.total_cost! : null;
  const profitMargin =
    potentialProfit != null && hasTotalCost
      ? ((potentialProfit / car.total_cost!) * 100).toFixed(1)
      : null;
  const missingMsg =
    !hasListPrice && !hasTotalCost
      ? 'Lipsă preț și cost'
      : !hasListPrice
        ? 'Lipsă preț vânzare'
        : 'Lipsă cost total';
  const daysInInventory = calculateDaysInInventory(car.invoice_date || car.created_at);
  const daysColor =
    daysInInventory <= 30
      ? 'text-green-600'
      : daysInInventory <= 60
        ? 'text-yellow-600'
        : daysInInventory <= 90
          ? 'text-orange-500'
          : 'text-destructive';
  const profitPerDay =
    potentialProfit != null && daysInInventory > 0 ? potentialProfit / daysInInventory : null;

  const rate = car.exchange_rate || 5.0;
  const toDisplay = (val: number | null | undefined): number | null | undefined => {
    if (val === null || val === undefined) return val;
    return displayCurrency === 'RON' ? Math.round(val * rate) : val;
  };
  const fc = (val: number | null | undefined) => formatCurrency(toDisplay(val), displayCurrency);

  const images = carImages || [];
  const hasMultipleImages = images.length > 1;

  const onCarouselSelect = useCallback(() => {
    if (!carouselApi) return;
    setCurrentSlide(carouselApi.selectedScrollSnap());
  }, [carouselApi]);

  useEffect(() => {
    if (!carouselApi) return;
    onCarouselSelect();
    carouselApi.on('select', onCarouselSelect);
    return () => {
      carouselApi.off('select', onCarouselSelect);
    };
  }, [carouselApi, onCarouselSelect]);

  useEffect(() => {
    if (carouselApi) carouselApi.scrollTo(0, true);
  }, [carouselApi]);

  const [vinCopied, setVinCopied] = useState(false);
  const vinTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const handleCopyVIN = async () => {
    if (car.vin) {
      try {
        await navigator.clipboard.writeText(car.vin);
        setVinCopied(true);
        toast.success('VIN copiat', { description: car.vin });
        if (vinTimeoutRef.current) clearTimeout(vinTimeoutRef.current);
        vinTimeoutRef.current = setTimeout(() => setVinCopied(false), 2000);
      } catch {
        toast.error('Nu s-a putut copia');
      }
    }
  };

  const _handleAddToCompare = () => {
    const added = addCar(car.id);
    if (added) {
      toast.success('Adaugat la comparatie', {
        description: `${car.make} ${car.model} a fost adaugat.`,
        action: {
          label: 'Vezi comparatie',
          onClick: () => navigate(`/compare?carId=${car.id}`),
        },
      });
    }
  };

  // Group features by category — show ALL categories with all possible features
  const featuresSet = useMemo(() => new Set(car.features || []), [car.features]);
  const customFeatures = useMemo(() => {
    const matched = new Set<string>();
    EQUIPMENT_CATEGORIES.forEach((cat) => {
      cat.checkboxes.forEach((cb) => matched.add(cb));
      cat.selects.forEach((sel) =>
        sel.options.forEach((opt) => matched.add(`${sel.label}: ${opt}`))
      );
    });
    return (car.features || []).filter((f) => !matched.has(f));
  }, [car.features]);

  const conditionLabel =
    car.vehicle_condition === 'new'
      ? 'Nou'
      : car.vehicle_condition === 'used'
        ? 'Second-hand'
        : car.vehicle_condition;

  return (
    <div className="flex gap-6 lg:h-[calc(100vh-100px)]">
      {/* Left: Main Content */}
      <div className="flex-1 min-w-0 flex flex-col gap-6 overflow-auto lg:overflow-hidden">
        {/* 1. Back button */}
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-2 shrink-0 self-start">
          <ArrowLeft className="h-4 w-4" />
          Inapoi la inventar
        </Button>

        {/* 2. Header Card */}
        <Card className="shrink-0">
          <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6 space-y-4">
            {/* Top row: badges + actions */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 flex-wrap">
                <CarStatusBadge status={car.status || 'available'} />
                {conditionLabel && <Badge variant="outline">{conditionLabel}</Badge>}
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={car.status || 'available'}
                  onValueChange={(value) => onStatusChange(car.id, value)}
                  disabled={isUpdating}
                >
                  <SelectTrigger className="w-[140px] h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        <span className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${s.color}`} />
                          {s.label}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={() => setShowShareDialog(true)}
                >
                  <Share2 className="h-3.5 w-3.5 mr-1.5" />
                  Distribuie
                </Button>
                <Button variant="outline" size="sm" className="h-8" onClick={() => onEdit(car)}>
                  <Pencil className="h-3.5 w-3.5 mr-1.5" />
                  Editeaza
                </Button>
                <Button
                  variant="destructive"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setShowDeleteDialog(true)}
                  aria-label="Sterge masina"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Title + VIN */}
            <div>
              <h1 className="text-lg font-bold">
                {car.make} {car.model}
              </h1>
              <div className="flex items-center gap-2 flex-wrap text-sm text-muted-foreground">
                <span>{car.year}</span>
                <span>&bull;</span>
                <span>{car.trim || 'Standard'}</span>
                <span>&bull;</span>
                <span className="font-medium text-foreground">Stoc #{car.stock_number}</span>
              </div>
              {car.vin && (
                <button
                  onClick={handleCopyVIN}
                  className={`mt-1 text-sm font-mono transition-colors cursor-pointer inline-flex items-center gap-1.5 ${vinCopied ? 'text-green-600' : 'text-primary/80 hover:text-primary'}`}
                  title="Click pentru copiere"
                  aria-label="Copiaza VIN"
                >
                  <span className="font-semibold text-foreground">VIN:</span>{' '}
                  <span className="tracking-wide">{car.vin}</span>
                  {vinCopied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 opacity-50" />
                  )}
                </button>
              )}
            </div>

            {/* ITP/RCA alerts inline */}
            <ItpRcaAlerts itpExpiryDate={car.itp_expiry_date} rcaExpiryDate={car.rca_expiry_date} />

            {/* Reservation panel inline */}
            {car.status === 'reserved' && (
              <div className="flex items-center gap-3 p-3 rounded-md border border-yellow-200 bg-yellow-50 dark:bg-yellow-900/10 dark:border-yellow-800">
                <CalendarCheck className="h-5 w-5 text-yellow-600 shrink-0" />
                <div className="flex items-center gap-2 flex-wrap text-sm flex-1">
                  <span className="font-medium">Rezervare:</span>
                  {car.reserved_customer ? (
                    <>
                      <span>Client:</span>
                      <Link
                        to={`/customers/${car.reserved_customer.id}`}
                        className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                      >
                        {car.reserved_customer.customer_type === 'business'
                          ? car.reserved_customer.company_name ||
                            [car.reserved_customer.first_name, car.reserved_customer.last_name]
                              .filter(Boolean)
                              .join(' ')
                          : [car.reserved_customer.first_name, car.reserved_customer.last_name]
                              .filter(Boolean)
                              .join(' ')}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                      <CustomerTypeBadge type={car.reserved_customer.customer_type} />
                    </>
                  ) : (
                    <span className="text-muted-foreground">Generala</span>
                  )}
                </div>
                {onCancelReservations && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-yellow-700 hover:text-destructive hover:bg-yellow-100"
                    title="Anulează rezervarea"
                    onClick={() => {
                      if (car.sold_to) {
                        setCancelConfirmResId('banner');
                      } else {
                        setCancelConfirmResId('banner-general');
                      }
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            )}

            {/* Sale indicator */}
            {carSale && (
              <div
                className={cn(
                  'flex items-center gap-3 p-3 rounded-md border',
                  carSale.status === 'delivered'
                    ? 'border-green-200 bg-green-50 dark:bg-green-900/10 dark:border-green-800'
                    : 'border-blue-200 bg-blue-50 dark:bg-blue-900/10 dark:border-blue-800'
                )}
              >
                <DollarSign
                  className={cn(
                    'h-5 w-5 shrink-0',
                    carSale.status === 'delivered' ? 'text-green-600' : 'text-blue-600'
                  )}
                />
                <div className="flex items-center gap-2 flex-wrap text-sm flex-1">
                  <span className="font-medium">Vânzare:</span>
                  <SaleStatusBadge status={carSale.status} />
                  {carSale.customer && (
                    <>
                      <span className="text-muted-foreground">—</span>
                      <span>
                        {carSale.customer.customer_type === 'business'
                          ? carSale.customer.company_name ||
                            [carSale.customer.first_name, carSale.customer.last_name]
                              .filter(Boolean)
                              .join(' ')
                          : [carSale.customer.first_name, carSale.customer.last_name]
                              .filter(Boolean)
                              .join(' ')}
                      </span>
                    </>
                  )}
                </div>
                <Button variant="ghost" size="sm" className="h-7 shrink-0" asChild>
                  <Link to={`/sales/${carSale.id}`}>
                    <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                    Vezi vânzarea
                  </Link>
                </Button>
              </div>
            )}

            {/* Active pipeline deals warning */}
            {activePipelineDeals.length > 0 && (
              <div className="flex items-start gap-3 p-3 rounded-md border border-amber-200 bg-amber-50 dark:bg-amber-900/10 dark:border-amber-800">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                <div className="flex-1 text-sm">
                  <span className="font-medium text-amber-800 dark:text-amber-300">
                    {activePipelineDeals.length} deal
                    {activePipelineDeals.length > 1 ? '-uri active' : ' activ'} pe acest VIN
                  </span>
                  <div className="mt-1.5 space-y-1">
                    {activePipelineDeals.map((deal) => {
                      const stageInfo = PIPELINE_STAGES.find((s) => s.value === deal.stage);
                      const customer = deal.customer as {
                        first_name?: string;
                        last_name?: string;
                        company_name?: string;
                        customer_type?: string;
                      } | null;
                      const customerName = customer
                        ? customer.customer_type === 'business'
                          ? customer.company_name ||
                            [customer.first_name, customer.last_name].filter(Boolean).join(' ')
                          : [customer.first_name, customer.last_name].filter(Boolean).join(' ')
                        : '—';
                      return (
                        <div
                          key={deal.id}
                          className="flex items-center gap-2 text-amber-700 dark:text-amber-400"
                        >
                          <span className="text-xs">•</span>
                          <Link
                            to={`/pipeline?dealId=${deal.id}`}
                            className="hover:underline font-medium"
                          >
                            {deal.deal_name}
                          </Link>
                          <span className="text-muted-foreground">—</span>
                          <span>{customerName}</span>
                          {stageInfo && (
                            <Badge variant="outline" className="text-xs py-0 h-5">
                              {stageInfo.label}
                            </Badge>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* KPI Row */}
            <div className="flex items-center justify-end mb-1">
              <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                <span>Valută:</span>
                <div className="inline-flex items-center rounded-md border">
                  <button
                    onClick={() => setDisplayCurrency('EUR')}
                    className={`px-2.5 py-1 rounded-l-md transition-colors inline-flex items-center gap-1.5 ${displayCurrency === 'EUR' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                    aria-pressed={displayCurrency === 'EUR'}
                  >
                    {displayCurrency === 'EUR' && (
                      <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                    )}
                    EUR
                  </button>
                  <button
                    onClick={() => setDisplayCurrency('RON')}
                    className={`px-2.5 py-1 rounded-r-md transition-colors inline-flex items-center gap-1.5 ${displayCurrency === 'RON' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                    aria-pressed={displayCurrency === 'RON'}
                  >
                    {displayCurrency === 'RON' && (
                      <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                    )}
                    RON
                  </button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="p-3 rounded-md border bg-muted/30">
                <p className="text-xs text-muted-foreground">Pret Vanzare</p>
                <p className="text-lg font-semibold">{fc(car.list_price)}</p>
              </div>
              <div className="p-3 rounded-md border bg-muted/30">
                <p className="text-xs text-muted-foreground">Cost Total</p>
                <p className="text-lg font-semibold">{fc(car.total_cost)}</p>
              </div>
              <div className="p-3 rounded-md border bg-muted/30">
                <p className="text-xs text-muted-foreground">Marja %</p>
                {profitMargin ? (
                  <p
                    className={`text-lg font-bold ${potentialProfit != null && potentialProfit >= 0 ? 'text-green-600' : 'text-destructive'}`}
                  >
                    {profitMargin}%
                  </p>
                ) : (
                  <>
                    <p className="text-lg font-bold text-muted-foreground/60">—</p>
                    <p className="text-[11px] text-muted-foreground -mt-1">{missingMsg}</p>
                  </>
                )}
              </div>
              <div className="p-3 rounded-md border bg-muted/30">
                <p className="text-xs text-muted-foreground">Zile in Inventar</p>
                <div className="flex items-center gap-2">
                  <p className={`text-lg font-bold ${daysColor}`}>{daysInInventory}</p>
                </div>
              </div>
              <div className="p-3 rounded-md border bg-muted/30">
                <p className="text-xs text-muted-foreground">Kilometraj</p>
                <p className="text-lg font-semibold">
                  {car.mileage != null ? `${formatNumber(car.mileage)} km` : '—'}
                </p>
              </div>
            </div>

            {/* Timestamps */}
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              {car.created_at && (
                <span>Adaugat: {safeFormatDate(car.created_at, 'dd MMM yyyy, HH:mm') || '—'}</span>
              )}
              {car.updated_at && (
                <span>
                  Ultima actualizare: {safeFormatDate(car.updated_at, 'dd MMM yyyy, HH:mm') || '—'}
                </span>
              )}
            </div>

            {/* Inline notes (set at creation) */}
            {car.notes && (
              <div className="flex items-start gap-2 p-3 rounded-md border bg-muted/30">
                <StickyNote className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-0.5">Note interne</p>
                  <p className="text-sm whitespace-pre-line break-words">{car.notes}</p>
                </div>
              </div>
            )}
            {car.inspection_notes && (
              <div className="flex items-start gap-2 p-3 rounded-md border bg-muted/30">
                <ClipboardList className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground mb-0.5">
                    Observații Inspecție
                  </p>
                  <p className="text-sm whitespace-pre-line break-words">{car.inspection_notes}</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 3. Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={changeTab}
          className="flex-1 min-h-0 min-w-0 w-full flex flex-col"
        >
          {/* Mobile: dropdown */}
          <div className="sm:hidden shrink-0">
            <Select
              value={activeTab}
              onValueChange={(val) => {
                setActiveTab(val);
                window.history.replaceState(null, '', `${location.pathname}#${val}`);
              }}
            >
              <SelectTrigger className="w-full h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="gallery">
                  <span className="flex items-center gap-2">
                    <Image className="h-4 w-4" />
                    Galerie{images.length > 0 ? ` (${images.length})` : ''}
                  </span>
                </SelectItem>
                <SelectItem value="specs">
                  <span className="flex items-center gap-2">
                    <Settings className="h-4 w-4" />
                    Specificații
                  </span>
                </SelectItem>
                <SelectItem value="equipment">
                  <span className="flex items-center gap-2">
                    <ListChecks className="h-4 w-4" />
                    Dotări
                  </span>
                </SelectItem>
                <SelectItem value="financials">
                  <span className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    Financiar
                  </span>
                </SelectItem>
                <SelectItem value="documents">
                  <span className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Documente
                  </span>
                </SelectItem>
                <SelectItem value="reservations">
                  <span className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4" />
                    Rezervări mașină
                  </span>
                </SelectItem>
                <SelectItem value="testdrives">
                  <span className="flex items-center gap-2">
                    <CarFront className="h-4 w-4" />
                    Test Drive ({carTestDrives.length})
                  </span>
                </SelectItem>
                <SelectItem value="tasks">
                  <span className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4" />
                    Task-uri
                  </span>
                </SelectItem>
                <SelectItem value="service">
                  <span className="flex items-center gap-2">
                    <Wrench className="h-4 w-4" />
                    Service{carServiceOrders.length > 0 ? ` (${carServiceOrders.length})` : ''}
                  </span>
                </SelectItem>
                <SelectItem value="notes">
                  <span className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4" />
                    Observații
                  </span>
                </SelectItem>
                <SelectItem value="activity" className="lg:hidden">
                  <span className="flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Activitate
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          {/* Desktop: tabs */}
          <TabsList className="w-full justify-start overflow-x-auto flex-nowrap shrink-0 gap-1 hidden sm:flex">
            <TabsTrigger value="gallery" className="gap-1.5 px-3">
              <Image className="h-4 w-4" />
              Galerie{images.length > 0 ? ` (${images.length})` : ''}
            </TabsTrigger>
            <TabsTrigger value="specs" className="gap-1.5 px-3">
              <Settings className="h-4 w-4" />
              Specificații
            </TabsTrigger>
            <TabsTrigger value="equipment" className="gap-1.5 px-3">
              <ListChecks className="h-4 w-4" />
              Dotări
            </TabsTrigger>
            <TabsTrigger value="financials" className="gap-1.5 px-3">
              <DollarSign className="h-4 w-4" />
              Financiar
            </TabsTrigger>
            <TabsTrigger value="prices" className="gap-1.5 px-3">
              <DollarSign className="h-4 w-4" />
              Istoric Prețuri ({priceHistory.length})
            </TabsTrigger>
            <TabsTrigger value="documents" className="gap-1.5 px-3">
              <FileText className="h-4 w-4" />
              Documente
            </TabsTrigger>
            <TabsTrigger value="reservations" className="gap-1.5 px-3">
              <CalendarClock className="h-4 w-4" />
              Rezervări mașină
            </TabsTrigger>
            <TabsTrigger value="testdrives" className="gap-1.5 px-3">
              <CarFront className="h-4 w-4" />
              Test Drive ({carTestDrives.length})
            </TabsTrigger>
            <TabsTrigger value="tasks" className="gap-1.5 px-3">
              <ClipboardList className="h-4 w-4" />
              Task-uri
            </TabsTrigger>
            <TabsTrigger value="service" className="gap-1.5 px-3">
              <Wrench className="h-4 w-4" />
              Service{carServiceOrders.length > 0 ? ` (${carServiceOrders.length})` : ''}
            </TabsTrigger>
            <TabsTrigger value="notes" className="gap-1.5 px-3">
              <MessageSquare className="h-4 w-4" />
              Observații
            </TabsTrigger>
            <TabsTrigger value="activity" className="gap-1.5 px-3 lg:hidden">
              <History className="h-4 w-4" />
              Activitate
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Specificatii */}
          <TabsContent
            value="specs"
            className="flex-1 min-h-0 overflow-auto mt-4 data-[state=inactive]:hidden"
          >
            <div className="grid gap-6 md:grid-cols-2">
              {/* Technical Specs */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Settings className="h-4 w-4" />
                    Specificatii Tehnice
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  <DetailRow icon={CarIcon} label="Caroserie" value={car.body_type} />
                  <DetailRow icon={Settings} label="Motor" value={car.engine} />
                  <DetailRow
                    icon={Gauge}
                    label="Putere"
                    value={car.horsepower ? `${car.horsepower} CP` : null}
                  />
                  <DetailRow
                    label="Transmisie"
                    value={
                      car.transmission === 'automatic'
                        ? 'Automata'
                        : car.transmission === 'manual'
                          ? 'Manuala'
                          : car.transmission
                    }
                  />
                  <DetailRow icon={Truck} label="Tractiune" value={car.drivetrain} />
                  <DetailRow icon={Fuel} label="Combustibil" value={car.fuel_type} />
                  <DetailRow label="Consum" value={car.fuel_economy} />
                  <DetailRow
                    label="Kilometraj"
                    value={car.mileage != null ? `${formatNumber(car.mileage)} km` : null}
                  />
                  <DetailRow
                    label="Capacitate"
                    value={
                      car.engine_capacity_cc != null
                        ? `${formatNumber(car.engine_capacity_cc)} cmc`
                        : null
                    }
                  />
                  <DetailRow label="Serie Motor" value={car.engine_serial} />
                  <DetailRow label="Norma Poluare" value={car.emission_standard} />
                  <DetailRow
                    label="Emisii CO2"
                    value={car.co2_emissions != null ? `${car.co2_emissions} g/km` : null}
                  />
                  <DetailRow label="Portiere" value={car.doors} />
                  <DetailRow label="Nr. Locuri" value={car.seats} />
                  <DetailRow label="Generatie" value={car.generation} />
                  <DetailRow
                    label="Prima Inmatriculare"
                    value={
                      car.first_registration_date
                        ? safeFormatDate(car.first_registration_date, 'dd MMM yyyy')
                        : null
                    }
                  />
                  <DetailRow
                    label="Data Fabricatiei"
                    value={
                      car.fabrication_date
                        ? safeFormatDate(car.fabrication_date, 'dd MMM yyyy')
                        : null
                    }
                  />
                </CardContent>
              </Card>

              {/* Identification & Documents */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CarIcon className="h-4 w-4" />
                    Identificare & Documente
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  {car.vin && (
                    <div className="flex items-start justify-between py-1.5">
                      <span className="text-sm text-muted-foreground">VIN</span>
                      <button
                        onClick={handleCopyVIN}
                        className={`text-sm font-mono font-medium transition-colors cursor-pointer tracking-wide ${vinCopied ? 'text-green-600' : 'text-primary/80 hover:text-primary'}`}
                        title="Click pentru copiere"
                      >
                        {car.vin}
                        {vinCopied ? (
                          <Check className="h-3 w-3 inline ml-1" />
                        ) : (
                          <Copy className="h-3 w-3 inline ml-1 opacity-50" />
                        )}
                      </button>
                    </div>
                  )}
                  <DetailRow label="Nr. Stoc" value={car.stock_number} />
                  <DetailRow label="Conditie" value={conditionLabel} />
                  <DetailRow label="Nr. Inmatriculare" value={car.registration_number} />
                  <DetailRow label="Seria CIV" value={car.civ_series} />
                  <DetailRow
                    label="Inmatriculat RO"
                    value={
                      car.registered_in_romania != null
                        ? car.registered_in_romania
                          ? 'Da'
                          : 'Nu'
                        : null
                    }
                  />
                  <Separator className="my-2" />
                  <DetailRow
                    label="ITP expira"
                    value={safeFormatDate(car.itp_expiry_date, 'dd MMM yyyy')}
                  />
                  <DetailRow label="Nr. Certificat ITP" value={car.itp_certificate_number} />
                  <DetailRow
                    label="RCA expira"
                    value={safeFormatDate(car.rca_expiry_date, 'dd MMM yyyy')}
                  />
                  <DetailRow label="Asigurator RCA" value={car.rca_insurer} />
                  <DetailRow label="Nr. Polita RCA" value={car.rca_policy_number} />
                  <DetailRow icon={Key} label="Nr. Chei" value={car.num_keys} />
                  <DetailRow
                    label="Carte service"
                    value={car.service_book != null ? (car.service_book ? 'Da' : 'Nu') : null}
                  />
                </CardContent>
              </Card>

              {/* Appearance & Origin */}
              <Card className="md:col-span-2">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Palette className="h-4 w-4" />
                    Aspect & Origine
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid sm:grid-cols-2 gap-x-8">
                    <DetailRow icon={Palette} label="Exterior" value={car.color_exterior} />
                    <DetailRow icon={Palette} label="Interior" value={car.color_interior} />
                    <DetailRow
                      label="Tip culoare"
                      value={
                        car.color_type
                          ? car.color_type.charAt(0).toUpperCase() + car.color_type.slice(1)
                          : null
                      }
                    />
                    <DetailRow label="Tara origine" value={car.country_of_origin} />
                    <DetailRow label="Furnizor" value={car.supplier} />
                    <DetailRow icon={MapPin} label="Locatie" value={car.location_spot} />
                  </div>
                  {(car.first_owner ||
                    car.no_accident ||
                    car.vintage_car ||
                    car.tuning ||
                    car.right_hand_drive ||
                    car.negotiable ||
                    car.leasing_takeover ||
                    car.vat_deductible) && (
                    <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t">
                      {car.first_owner && <Badge variant="outline">Primul proprietar</Badge>}
                      {car.no_accident && <Badge variant="outline">Fara accident</Badge>}
                      {car.right_hand_drive && <Badge variant="outline">Volan dreapta</Badge>}
                      {car.vintage_car && <Badge variant="outline">De epoca</Badge>}
                      {car.tuning && <Badge variant="outline">Tuning</Badge>}
                      {car.negotiable && <Badge variant="outline">Negociabil</Badge>}
                      {car.leasing_takeover && <Badge variant="outline">Predare leasing</Badge>}
                      {car.vat_deductible && <Badge variant="outline">TVA deductibil</Badge>}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Tab: Dotari */}
          <TabsContent
            value="equipment"
            className="flex-1 min-h-0 overflow-hidden mt-4 data-[state=inactive]:hidden"
          >
            <div className="flex gap-4 h-full min-h-0">
              {/* Left: Dotări list — 70% */}
              <Card
                className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden"
                style={{ flex: '7' }}
              >
                <CardContent className="p-4 flex-1 flex flex-col min-h-0">
                  <Tabs defaultValue="all" className="w-full flex-1 flex flex-col min-h-0">
                    <TabsList className="w-full justify-start overflow-x-auto scrollbar-none h-auto flex-wrap gap-1 bg-muted/50 p-1 shrink-0">
                      <TabsTrigger value="all" className="text-xs">
                        Toate ({car.features?.length || 0})
                      </TabsTrigger>
                      {EQUIPMENT_CATEGORIES.map((cat) => {
                        const count =
                          cat.checkboxes.filter((cb) => featuresSet.has(cb)).length +
                          cat.selects.filter((s) =>
                            s.options.some((o) => featuresSet.has(`${s.label}: ${o}`))
                          ).length;
                        return (
                          <TabsTrigger key={cat.key} value={cat.key} className="text-xs">
                            {cat.label}{' '}
                            {count > 0 && <span className="ml-0.5 text-primary">({count})</span>}
                          </TabsTrigger>
                        );
                      })}
                      {customFeatures.length > 0 && (
                        <TabsTrigger value="custom" className="text-xs">
                          Alte dotări ({customFeatures.length})
                        </TabsTrigger>
                      )}
                    </TabsList>

                    {/* Search input */}
                    <div className="relative mt-2 shrink-0">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                      <input
                        type="text"
                        value={equipmentSearch}
                        onChange={(e) => setEquipmentSearch(e.target.value)}
                        placeholder="Caută dotare..."
                        className="w-full pl-8 pr-3 py-1.5 text-sm rounded-md border bg-background placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                        style={{ fontSize: '16px' }}
                      />
                      {equipmentSearch && (
                        <button
                          onClick={() => setEquipmentSearch('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2"
                        >
                          <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                        </button>
                      )}
                    </div>

                    {/* Tab: Toate — doar dotările bifate, grupate pe categorie */}
                    <TabsContent
                      value="all"
                      className="flex-1 min-h-0 overflow-auto mt-3 pr-1 space-y-4"
                    >
                      {(() => {
                        const q = norm(equipmentSearch.trim());
                        const allFeatures = car.features || [];
                        if (allFeatures.length === 0)
                          return (
                            <p className="text-sm text-muted-foreground text-center py-4">
                              Nicio dotare inregistrata.
                            </p>
                          );

                        let hasResults = false;
                        const content = (
                          <>
                            {EQUIPMENT_CATEGORIES.map((cat) => {
                              const selectedSelects = cat.selects
                                .map((s) => {
                                  const sel = s.options.find((o) =>
                                    featuresSet.has(`${s.label}: ${o}`)
                                  );
                                  return sel ? `${s.label}: ${sel}` : null;
                                })
                                .filter(Boolean) as string[];
                              const selectedCheckboxes = cat.checkboxes.filter((cb) =>
                                featuresSet.has(cb)
                              );
                              const filteredSelects = q
                                ? selectedSelects.filter((f) => norm(f).includes(q))
                                : selectedSelects;
                              const filteredCbs = q
                                ? selectedCheckboxes.filter((f) => norm(f).includes(q))
                                : selectedCheckboxes;
                              if (filteredSelects.length === 0 && filteredCbs.length === 0)
                                return null;
                              hasResults = true;
                              return (
                                <div key={cat.key}>
                                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                                    {cat.label}
                                  </p>
                                  {filteredSelects.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mb-2">
                                      {filteredSelects.map((item) => (
                                        <Badge
                                          key={item}
                                          variant="secondary"
                                          className="text-xs font-normal"
                                        >
                                          {item}
                                        </Badge>
                                      ))}
                                    </div>
                                  )}
                                  <div
                                    className={`grid gap-x-12 gap-y-1.5 ${filteredCbs.length > 10 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
                                  >
                                    {filteredCbs.map((feature) => (
                                      <div key={feature} className="flex items-center gap-2 py-1">
                                        <div className="h-4 w-4 rounded-sm border border-primary bg-primary flex items-center justify-center shrink-0">
                                          <Check className="h-3 w-3 text-primary-foreground" />
                                        </div>
                                        <span className="text-sm">{feature}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                            {(() => {
                              const filteredCustom = q
                                ? customFeatures.filter((f) => norm(f).includes(q))
                                : customFeatures;
                              if (filteredCustom.length === 0) return null;
                              hasResults = true;
                              return (
                                <div>
                                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                                    Alte dotări
                                  </p>
                                  <div
                                    className={`grid gap-x-12 gap-y-1.5 ${filteredCustom.length > 10 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
                                  >
                                    {filteredCustom.map((feature) => (
                                      <div key={feature} className="flex items-center gap-2 py-1">
                                        <div className="h-4 w-4 rounded-sm border border-primary bg-primary flex items-center justify-center shrink-0">
                                          <Check className="h-3 w-3 text-primary-foreground" />
                                        </div>
                                        <span className="text-sm">{feature}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            })()}
                          </>
                        );
                        if (q && !hasResults) {
                          // Check if it exists in any category but not selected
                          const allKnown = EQUIPMENT_CATEGORIES.flatMap((c) => [
                            ...c.checkboxes,
                            ...c.selects.flatMap((s) => s.options.map((o) => `${s.label}: ${o}`)),
                          ]);
                          const existsButNotSelected = allKnown.some((f) => norm(f).includes(q));
                          return (
                            <p className="text-sm text-muted-foreground text-center py-4">
                              {existsButNotSelected
                                ? `„${equipmentSearch}" nu este selectată pe această mașină.`
                                : `„${equipmentSearch}" nu a fost găsită.`}
                            </p>
                          );
                        }
                        return content;
                      })()}
                    </TabsContent>

                    {/* Tab per categorie — doar dotările activate, cu search */}
                    {EQUIPMENT_CATEGORIES.map((cat) => {
                      const q = norm(equipmentSearch.trim());
                      const selectedSelects = cat.selects
                        .map((s) => {
                          const opt = s.options.find((o) => featuresSet.has(`${s.label}: ${o}`));
                          return opt ? `${s.label}: ${opt}` : null;
                        })
                        .filter(Boolean) as string[];
                      const selectedCbs = cat.checkboxes.filter((cb) => featuresSet.has(cb));
                      const filteredSelects = q
                        ? selectedSelects.filter((f) => norm(f).includes(q))
                        : selectedSelects;
                      const filteredCbs = q
                        ? selectedCbs.filter((f) => norm(f).includes(q))
                        : selectedCbs;
                      const totalFiltered = filteredSelects.length + filteredCbs.length;
                      return (
                        <TabsContent
                          key={cat.key}
                          value={cat.key}
                          className="flex-1 min-h-0 overflow-auto mt-3 pr-1 space-y-3"
                        >
                          {totalFiltered === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-4">
                              {q
                                ? cat.checkboxes.some((cb) => norm(cb).includes(q)) ||
                                  cat.selects.some((s) =>
                                    s.options.some((o) => norm(`${s.label}: ${o}`).includes(q))
                                  )
                                  ? `„${equipmentSearch}" nu este selectată.`
                                  : `„${equipmentSearch}" nu există în ${cat.label}.`
                                : 'Nicio dotare selectată în această categorie.'}
                            </p>
                          ) : (
                            <>
                              {filteredSelects.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mb-1">
                                  {filteredSelects.map((item) => (
                                    <Badge
                                      key={item}
                                      variant="secondary"
                                      className="text-xs font-normal"
                                    >
                                      {item}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                              <div
                                className={`grid gap-x-12 gap-y-1.5 ${totalFiltered > 10 ? 'grid-cols-2' : 'grid-cols-1'}`}
                              >
                                {filteredCbs.map((cb) => (
                                  <div key={cb} className="flex items-center gap-2 py-1">
                                    <div className="h-4 w-4 rounded-sm border border-primary bg-primary flex items-center justify-center shrink-0">
                                      <Check className="h-3 w-3 text-primary-foreground" />
                                    </div>
                                    <span className="text-sm">{cb}</span>
                                  </div>
                                ))}
                              </div>
                            </>
                          )}
                        </TabsContent>
                      );
                    })}

                    {/* Tab: Alte dotări (custom) */}
                    {customFeatures.length > 0 && (
                      <TabsContent
                        value="custom"
                        className="flex-1 min-h-0 overflow-auto mt-3 pr-1"
                      >
                        {(() => {
                          const q = norm(equipmentSearch.trim());
                          const filtered = q
                            ? customFeatures.filter((f) => norm(f).includes(q))
                            : customFeatures;
                          if (filtered.length === 0)
                            return (
                              <p className="text-sm text-muted-foreground text-center py-4">
                                „{equipmentSearch}" nu a fost găsită în dotările suplimentare.
                              </p>
                            );
                          return (
                            <div
                              className={`grid gap-x-12 gap-y-1.5 ${filtered.length > 10 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
                            >
                              {filtered.map((feature) => (
                                <div key={feature} className="flex items-center gap-2 py-1.5">
                                  <div className="h-4 w-4 rounded-sm border border-primary bg-primary flex items-center justify-center shrink-0">
                                    <Check className="h-3 w-3 text-primary-foreground" />
                                  </div>
                                  <span className="text-sm">{feature}</span>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </TabsContent>
                    )}
                  </Tabs>
                </CardContent>
              </Card>

              {/* Right: Adaugă dotare suplimentară — 30% */}
              <Card
                className="hidden lg:flex flex-col min-h-0 overflow-hidden"
                style={{ flex: '3' }}
              >
                <CardHeader className="pb-3 shrink-0">
                  <CardTitle className="text-sm">Dotări suplimentare</CardTitle>
                </CardHeader>
                <div className="px-6 shrink-0">
                  <p className="text-xs text-muted-foreground mb-3">
                    Adaugă dotări custom care nu se regăsesc în lista standard.
                  </p>
                  <FeatureAdder
                    carId={car.id}
                    currentFeatures={car.features || []}
                    onSave={onUpdateCar}
                  />
                </div>
                {customFeatures.length > 0 && (
                  <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-4">
                    <div className="mt-4 pt-3 border-t space-y-1">
                      <p className="text-xs font-medium text-muted-foreground mb-2">
                        Adăugate ({customFeatures.length})
                      </p>
                      {customFeatures.map((f) => (
                        <div key={f} className="flex items-center gap-2 text-sm">
                          <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="truncate">{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            </div>

            {/* Mobile: Adaugă dotare — sub card */}
            <Card className="lg:hidden mt-4">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground mb-1.5">Dotări suplimentare</p>
                <FeatureAdder
                  carId={car.id}
                  currentFeatures={car.features || []}
                  onSave={onUpdateCar}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab: Financiar */}
          <TabsContent
            value="financials"
            className="flex-1 min-h-0 overflow-auto mt-4 space-y-6 data-[state=inactive]:hidden"
          >
            {/* Profit KPI Row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-3 rounded-md border bg-muted/30 text-center">
                <p className="text-xs text-muted-foreground">Cost Total</p>
                <p className="text-base font-semibold mt-0.5">{fc(car.total_cost)}</p>
              </div>
              <div className="p-3 rounded-md border bg-muted/30 text-center">
                <p className="text-xs text-muted-foreground">Pret Vanzare</p>
                <p className="text-base font-semibold mt-0.5">{fc(car.list_price)}</p>
              </div>
              <div className="p-3 rounded-md border bg-muted/30 text-center">
                <p className="text-xs text-muted-foreground">Profit Potential</p>
                {potentialProfit != null ? (
                  <p
                    className={`text-base font-bold mt-0.5 ${potentialProfit >= 0 ? 'text-green-600' : 'text-destructive'}`}
                  >
                    {fc(potentialProfit)}
                  </p>
                ) : (
                  <>
                    <p className="text-base font-bold text-muted-foreground/60 mt-0.5">—</p>
                    <p className="text-[11px] text-muted-foreground -mt-1">{missingMsg}</p>
                  </>
                )}
              </div>
              <div className="p-3 rounded-md border bg-muted/30 text-center">
                <p className="text-xs text-muted-foreground">Marja</p>
                {profitMargin ? (
                  <p
                    className={`text-base font-bold mt-0.5 ${potentialProfit != null && potentialProfit >= 0 ? 'text-green-600' : 'text-destructive'}`}
                  >
                    {profitMargin}%
                  </p>
                ) : (
                  <>
                    <p className="text-base font-bold text-muted-foreground/60 mt-0.5">—</p>
                    <p className="text-[11px] text-muted-foreground -mt-1">{missingMsg}</p>
                  </>
                )}
              </div>
              <div className="p-3 rounded-md border bg-muted/30 text-center">
                <p className="text-xs text-muted-foreground">Zile Inventar</p>
                <div className="flex items-center justify-center gap-1.5 mt-0.5">
                  <p className={`text-base font-bold ${daysColor}`}>{daysInInventory}</p>
                </div>
              </div>
              <div className="p-3 rounded-md border bg-muted/30 text-center">
                <p className="text-xs text-muted-foreground">Profit / zi</p>
                {profitPerDay != null ? (
                  <p
                    className={`text-base font-semibold mt-0.5 ${profitPerDay >= 0 ? 'text-green-600' : 'text-destructive'}`}
                  >
                    {fc(profitPerDay)}
                  </p>
                ) : (
                  <>
                    <p className="text-base font-bold text-muted-foreground/60 mt-0.5">—</p>
                    <p className="text-[11px] text-muted-foreground -mt-1">{missingMsg}</p>
                  </>
                )}
              </div>
            </div>

            {/* Cost Breakdown + Acquisition side by side */}
            <div className="grid gap-6 md:grid-cols-2">
              {/* Cost Breakdown */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Detalii Costuri</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Pret Achizitie */}
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                      Pret Achizitie
                    </p>
                    <div className="space-y-0">
                      <DetailRow
                        label="Pret EUR"
                        value={car.price_eur != null ? formatCurrency(car.price_eur, 'EUR') : null}
                      />
                      <DetailRow label="Curs Valutar" value={car.exchange_rate} />
                      <DetailRow
                        label="Pret RON"
                        value={car.price_ron != null ? formatCurrency(car.price_ron, 'RON') : '—'}
                      />
                    </div>
                  </div>

                  {/* Pregatire Auto */}
                  {car.cost_reconditioning ||
                  car.cost_detailing ||
                  car.cost_tires ||
                  car.cost_maintenance ? (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                        Pregatire Auto
                      </p>
                      <div className="space-y-0">
                        <DetailRow label="Reconditionare" value={fc(car.cost_reconditioning)} />
                        <DetailRow label="Detailing" value={fc(car.cost_detailing)} />
                        <DetailRow label="Anvelope" value={fc(car.cost_tires)} />
                        <DetailRow label="Mentenanta" value={fc(car.cost_maintenance)} />
                      </div>
                    </div>
                  ) : null}

                  {/* Logistica & Conformare */}
                  {car.cost_transport ||
                  car.cost_rar ||
                  car.cost_tv ||
                  car.cost_temp_plates ||
                  car.cost_rca ||
                  car.cost_warranty ? (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                        Logistica & Conformare
                      </p>
                      <div className="space-y-0">
                        <DetailRow label="Transport" value={fc(car.cost_transport)} />
                        <DetailRow label="Activitati RAR" value={fc(car.cost_rar)} />
                        <DetailRow label="Cost T/V" value={fc(car.cost_tv)} />
                        <DetailRow label="Numere Provizorii" value={fc(car.cost_temp_plates)} />
                        <DetailRow label="Asigurare RCA" value={fc(car.cost_rca)} />
                        <DetailRow label="Garantie Auto" value={fc(car.cost_warranty)} />
                      </div>
                    </div>
                  ) : null}

                  {/* Comisioane & Vanzare */}
                  {car.cost_buyer_commission || car.cost_sale_commission || car.cost_ad_platform ? (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                        Comisioane & Vanzare
                      </p>
                      <div className="space-y-0">
                        <DetailRow
                          label="Comision Achizitor"
                          value={fc(car.cost_buyer_commission)}
                        />
                        <DetailRow label="Comision Vanzare" value={fc(car.cost_sale_commission)} />
                        <DetailRow label="Publicare Platforma" value={fc(car.cost_ad_platform)} />
                      </div>
                    </div>
                  ) : null}

                  {/* Alte Costuri */}
                  {car.cost_other || car.cost_other_2 || car.cost_other_3 ? (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                        Alte Costuri
                      </p>
                      <div className="space-y-0">
                        {car.cost_other && car.cost_other > 0 ? (
                          <div className="relative group">
                            <DetailRow
                              label={car.cost_other_label || 'Cost suplimentar 1'}
                              value={fc(car.cost_other)}
                            />
                            <button
                              type="button"
                              className="absolute right-0 top-1/2 -translate-y-1/2 -mr-6 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
                              title="Șterge costul"
                              onClick={async () => {
                                if (car.cost_other_2 && car.cost_other_2 > 0) {
                                  await onUpdateCar({
                                    id: car.id,
                                    cost_other: car.cost_other_2,
                                    cost_other_label: car.cost_other_2_label,
                                    cost_other_2: car.cost_other_3 || 0,
                                    cost_other_2_label: car.cost_other_3_label || null,
                                    cost_other_3: 0,
                                    cost_other_3_label: null,
                                  });
                                } else {
                                  await onUpdateCar({
                                    id: car.id,
                                    cost_other: 0,
                                    cost_other_label: null,
                                  });
                                }
                              }}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : null}
                        {car.cost_other_2 && car.cost_other_2 > 0 ? (
                          <div className="relative group">
                            <DetailRow
                              label={car.cost_other_2_label || 'Cost suplimentar 2'}
                              value={fc(car.cost_other_2)}
                            />
                            <button
                              type="button"
                              className="absolute right-0 top-1/2 -translate-y-1/2 -mr-6 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
                              title="Șterge costul"
                              onClick={async () => {
                                if (car.cost_other_3 && car.cost_other_3 > 0) {
                                  await onUpdateCar({
                                    id: car.id,
                                    cost_other_2: car.cost_other_3,
                                    cost_other_2_label: car.cost_other_3_label,
                                    cost_other_3: 0,
                                    cost_other_3_label: null,
                                  });
                                } else {
                                  await onUpdateCar({
                                    id: car.id,
                                    cost_other_2: 0,
                                    cost_other_2_label: null,
                                  });
                                }
                              }}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : null}
                        {car.cost_other_3 && car.cost_other_3 > 0 ? (
                          <div className="relative group">
                            <DetailRow
                              label={car.cost_other_3_label || 'Cost suplimentar 3'}
                              value={fc(car.cost_other_3)}
                            />
                            <button
                              type="button"
                              className="absolute right-0 top-1/2 -translate-y-1/2 -mr-6 opacity-0 group-hover:opacity-100 transition-opacity p-1 text-muted-foreground hover:text-destructive"
                              title="Șterge costul"
                              onClick={() =>
                                onUpdateCar({
                                  id: car.id,
                                  cost_other_3: 0,
                                  cost_other_3_label: null,
                                })
                              }
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {/* Total */}
                  <div className="pt-3 border-t">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">COST TOTAL</span>
                      <span className="text-base font-bold">{fc(car.total_cost)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Right column: Acquisition + extras */}
              <div className="space-y-6">
                {/* Acquisition */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Achizitie</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-0">
                    <DetailRow label="Nr. Factura" value={car.invoice_number} />
                    <DetailRow
                      label="Data Factura"
                      value={safeFormatDate(car.invoice_date, 'dd MMM yyyy')}
                    />
                    <DetailRow label="MSRP" value={car.msrp ? fc(car.msrp) : null} />
                  </CardContent>
                </Card>

                {/* vs MSRP comparison */}
                {car.msrp != null && car.msrp > 0 && car.list_price != null && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Comparatie MSRP</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <DetailRow label="MSRP" value={fc(car.msrp)} />
                      <DetailRow label="Pret Vanzare" value={fc(car.list_price)} />
                      <Separator className="my-2" />
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">Diferenta</span>
                        <span
                          className={`text-sm font-bold ${car.list_price <= car.msrp ? 'text-green-600' : 'text-destructive'}`}
                        >
                          {car.list_price < car.msrp
                            ? `-${((1 - car.list_price / car.msrp) * 100).toFixed(1)}% sub MSRP`
                            : car.list_price > car.msrp
                              ? `+${((car.list_price / car.msrp - 1) * 100).toFixed(1)}% peste MSRP`
                              : 'La MSRP'}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </TabsContent>

          {/* Tab: Istoric Prețuri */}
          <TabsContent
            value="prices"
            className="flex-1 min-h-0 flex flex-col mt-4 data-[state=inactive]:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  Istoric Modificări Preț
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                {priceHistory.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Nicio modificare de preț înregistrată.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {priceHistory.map((entry: any) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-3 rounded-md border p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-muted-foreground line-through">
                              {formatCurrency(entry.old_price)}
                            </span>
                            <span className="text-sm">→</span>
                            <span className="text-sm font-medium">
                              {formatCurrency(entry.new_price)}
                            </span>
                            {entry.old_price && entry.new_price && (
                              <Badge
                                variant="outline"
                                className={`text-xs ${entry.new_price > entry.old_price ? 'text-red-600' : 'text-green-600'}`}
                              >
                                {entry.new_price > entry.old_price ? '+' : ''}
                                {Math.round(
                                  ((entry.new_price - entry.old_price) / entry.old_price) * 100
                                )}
                                %
                              </Badge>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground shrink-0">
                          {format(new Date(entry.changed_at), 'dd MMM yyyy, HH:mm', { locale: ro })}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 3: Documente */}
          <TabsContent
            value="documents"
            className="flex-1 min-h-0 overflow-auto mt-4 data-[state=inactive]:hidden"
          >
            <div className="grid gap-6 md:grid-cols-2">
              {/* Warranty */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Garantie Producator</CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  {car.warranty_date || car.warranty_km ? (
                    <>
                      <DetailRow
                        label="Expira la"
                        value={safeFormatDate(car.warranty_date, 'dd MMM yyyy')}
                      />
                      <DetailRow
                        label="Garantie km"
                        value={car.warranty_km ? `${formatNumber(car.warranty_km)} km` : null}
                      />
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Nicio informatie despre garantie.
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* ITP/RCA Documents */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Documente ITP / RCA</CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  <DetailRow
                    label="ITP expira"
                    value={safeFormatDate(car.itp_expiry_date, 'dd MMM yyyy')}
                  />
                  <DetailRow label="Nr. Certificat ITP" value={car.itp_certificate_number} />
                  <Separator className="my-2" />
                  <DetailRow
                    label="RCA expira"
                    value={safeFormatDate(car.rca_expiry_date, 'dd MMM yyyy')}
                  />
                  <DetailRow label="Asigurator RCA" value={car.rca_insurer} />
                  <DetailRow label="Nr. Polita RCA" value={car.rca_policy_number} />
                  {!car.itp_expiry_date &&
                    !car.itp_certificate_number &&
                    !car.rca_expiry_date &&
                    !car.rca_insurer &&
                    !car.rca_policy_number && (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        Nicio informatie ITP/RCA.
                      </p>
                    )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Tab 5: Galerie */}
          <TabsContent
            value="gallery"
            className="flex-1 min-h-0 overflow-auto mt-4 data-[state=inactive]:hidden"
          >
            <Card className="max-w-2xl">
              <CardContent className="p-4">
                {images.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {/* Carousel main image */}
                    <div className="relative">
                      <Carousel setApi={setCarouselApi} opts={{ loop: true }}>
                        <CarouselContent className="ml-0">
                          {images.map((img, idx) => (
                            <CarouselItem key={img.id} className="pl-0">
                              <div className="aspect-[16/10] rounded-lg overflow-hidden bg-muted">
                                <img
                                  src={img.image_url}
                                  alt={`${car.make} ${car.model} - ${idx + 1}`}
                                  className="w-full h-full object-cover object-center"
                                  loading="lazy"
                                />
                              </div>
                            </CarouselItem>
                          ))}
                        </CarouselContent>
                      </Carousel>
                      {hasMultipleImages && (
                        <>
                          <button
                            className="absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/80 hover:bg-white text-gray-800 shadow-sm backdrop-blur-sm transition-colors flex items-center justify-center"
                            onClick={() => carouselApi?.scrollPrev()}
                            aria-label="Slide anterior"
                          >
                            <ChevronLeft className="h-5 w-5" />
                          </button>
                          <button
                            className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/80 hover:bg-white text-gray-800 shadow-sm backdrop-blur-sm transition-colors flex items-center justify-center"
                            onClick={() => carouselApi?.scrollNext()}
                            aria-label="Slide urmator"
                          >
                            <ChevronRight className="h-5 w-5" />
                          </button>
                          <div className="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded-md">
                            {currentSlide + 1} / {images.length}
                          </div>
                        </>
                      )}
                    </div>
                    {/* Thumbnails */}
                    {hasMultipleImages && (
                      <div className="flex gap-2 overflow-x-auto scrollbar-none py-1 px-1">
                        {images.map((img, idx) => (
                          <button
                            key={img.id}
                            onClick={() => carouselApi?.scrollTo(idx)}
                            className={`shrink-0 w-20 h-14 rounded-lg overflow-hidden transition-all ${
                              idx === currentSlide
                                ? 'ring-2 ring-primary ring-offset-2 opacity-100'
                                : 'opacity-60 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={img.image_url}
                              alt={`Thumbnail ${idx + 1}`}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : car.primary_image_url ? (
                  <div className="max-w-2xl mx-auto aspect-[16/10] rounded-lg overflow-hidden bg-muted">
                    <img
                      src={car.primary_image_url}
                      alt={`${car.make} ${car.model}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                    <ImageIcon className="h-12 w-12 mb-2" />
                    <p className="text-sm">Nicio imagine disponibila.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab: Task-uri */}
          <TabsContent
            value="tasks"
            className="flex-1 min-h-0 flex flex-col mt-4 data-[state=inactive]:hidden"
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
                        onClick={async () => {
                          if (!window.confirm(`Ștergi ${selectedTaskIds.size} task-uri?`)) return;
                          const ids = Array.from(selectedTaskIds);
                          await Promise.all(ids.map((tid) => deleteTask.mutateAsync(tid)));
                          toast.success(`${ids.length} task-uri șterse!`);
                          setSelectedTaskIds(new Set());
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
                    const activeTasks = carTasks.filter(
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
                          return (
                            <div
                              key={task.id}
                              className={`group flex items-center rounded-md border overflow-hidden transition-colors ${selectedTaskIds.has(task.id) ? 'bg-muted/60' : 'hover:border-primary/30'}`}
                            >
                              <div className="flex items-center px-2">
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
                              <div className="flex-1 min-w-0 p-3 pl-0">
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
                                      onClick={() => completeTask.mutate(task.id)}
                                      disabled={completeTask.isPending}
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
                                      onClick={() => {
                                        setEditingTask(task);
                                        setIsTaskFormOpen(true);
                                      }}
                                      title="Editează"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-destructive hover:text-destructive"
                                      onClick={() => deleteTask.mutate(task.id)}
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
                    const doneTasks = carTasks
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
                          return (
                            <div
                              key={task.id}
                              className="group flex items-center rounded-md border overflow-hidden opacity-75 hover:opacity-100 transition-all"
                            >
                              <div className="flex-1 min-w-0 p-3">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-medium">{task.title}</span>
                                  {task.status === 'completed' ? (
                                    <Badge
                                      variant="outline"
                                      className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800 text-[10px] px-1.5 py-0"
                                    >
                                      Finalizat
                                    </Badge>
                                  ) : (
                                    <Badge
                                      variant="outline"
                                      className="rounded-md bg-gray-100 text-gray-500 border-gray-200 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700 text-[10px] px-1.5 py-0"
                                    >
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
                                      onClick={() => {
                                        setEditingTask(task);
                                        setIsTaskFormOpen(true);
                                      }}
                                      title="Editează"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-destructive hover:text-destructive"
                                      onClick={() => deleteTask.mutate(task.id)}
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

          {/* Tab: Rezervări — reservation history for this car */}
          <TabsContent
            value="reservations"
            className="flex-1 min-h-0 flex flex-col mt-4 data-[state=inactive]:hidden"
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 overflow-auto">
              {/* Active Reservations — left */}
              <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <CardHeader className="shrink-0 space-y-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      <CalendarClock className="h-4 w-4" />
                      Rezervări Active
                    </CardTitle>
                    {onReserve && (
                      <Button size="sm" variant="outline" onClick={() => onReserve(car)}>
                        <Plus className="h-4 w-4 sm:mr-1" />
                        <span className="hidden sm:inline">Rezervă mașină</span>
                      </Button>
                    )}
                  </div>
                  {selectedCancelResIds.size > 0 && onCancelReservations && (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={isCancelling}
                      onClick={async () => {
                        if (!window.confirm(`Anulezi ${selectedCancelResIds.size} rezervări?`))
                          return;
                        setIsCancelling(true);
                        try {
                          const toCancel = activeCarReservations
                            .filter((r) => selectedCancelResIds.has(r.id))
                            .map((r) => ({ car_id: r.car_id, customer_id: r.customer_id }));
                          await onCancelReservations(toCancel);
                          setSelectedCancelResIds(new Set());
                        } finally {
                          setIsCancelling(false);
                        }
                      }}
                    >
                      {isCancelling && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                      Anulează {selectedCancelResIds.size}
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  {reservationsLoading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-14 w-full" />
                      <Skeleton className="h-14 w-full" />
                    </div>
                  ) : activeCarReservations.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Nicio rezervare activă
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activeCarReservations.length > 1 && (
                        <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer px-1">
                          <Checkbox
                            checked={selectedCancelResIds.size === activeCarReservations.length}
                            onCheckedChange={(checked) => {
                              setSelectedCancelResIds(
                                checked
                                  ? new Set(activeCarReservations.map((r) => r.id))
                                  : new Set()
                              );
                            }}
                          />
                          Selectează toate
                        </label>
                      )}
                      {activeCarReservations.map((res) => {
                        const clientName = res.customer
                          ? res.customer.customer_type === 'business'
                            ? res.customer.company_name || 'Firmă'
                            : `${res.customer.first_name || ''} ${res.customer.last_name || ''}`.trim() ||
                              'Client'
                          : null;

                        // Compute time remaining for temporary reservations
                        const expiresAt = res.expires_at ? new Date(res.expires_at) : null;
                        const now = new Date();
                        const hoursLeft = expiresAt
                          ? Math.max(0, Math.round((expiresAt.getTime() - now.getTime()) / 3600000))
                          : null;

                        return (
                          <div
                            key={res.id}
                            className={`flex items-center gap-3 rounded-md border p-3 transition-colors cursor-pointer ${selectedCancelResIds.has(res.id) ? 'bg-muted/60' : 'hover:bg-muted/50'}`}
                            onClick={() => {
                              setViewingReservation(res);
                              setIsEditingReservation(false);
                              setEditCustomerId(res.customer_id || null);
                            }}
                          >
                            <Checkbox
                              checked={selectedCancelResIds.has(res.id)}
                              onCheckedChange={() => {
                                setSelectedCancelResIds((prev) => {
                                  const next = new Set(prev);
                                  next.has(res.id) ? next.delete(res.id) : next.add(res.id);
                                  return next;
                                });
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-medium">
                                  {clientName ? `Rezervare: ${clientName}` : 'Rezervare generală'}
                                </span>
                                {res.reservation_type === 'temporary' && hoursLeft !== null && (
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      'text-[10px] px-1.5 py-0 h-4 shrink-0',
                                      hoursLeft <= 6
                                        ? 'border-red-300 text-red-600'
                                        : hoursLeft <= 24
                                          ? 'border-amber-300 text-amber-600'
                                          : 'border-blue-300 text-blue-600'
                                    )}
                                  >
                                    {hoursLeft === 0
                                      ? 'Expiră curând'
                                      : `Expiră în ${hoursLeft}h`}
                                  </Badge>
                                )}
                                {res.reservation_type === 'deposit' && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 h-4 border-green-300 text-green-600 shrink-0"
                                  >
                                    Cu avans
                                    {res.deposit_amount
                                      ? ` (${new Intl.NumberFormat('ro-RO').format(res.deposit_amount)} RON)`
                                      : ''}
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                                {res.reserved_at && (
                                  <span>
                                    Rezervat: {safeFormatDate(res.reserved_at, 'dd MMM yyyy')}
                                  </span>
                                )}
                              </div>
                            </div>
                            {onUpdateReservation && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-muted-foreground"
                                title="Editează rezervarea"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setViewingReservation(res);
                                  setIsEditingReservation(true);
                                  setEditReserveType(res.customer_id ? 'customer' : 'general');
                                  setEditCustomerId(res.customer_id || null);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {onCancelReservations && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                                title="Anulează rezervarea"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCancelConfirmResId(res.id);
                                }}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Past Reservations — right */}
              <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <CardHeader className="shrink-0">
                  <CardTitle className="text-base flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Istoric Rezervări
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  {reservationsLoading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-14 w-full" />
                      <Skeleton className="h-14 w-full" />
                    </div>
                  ) : pastCarReservations.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Nicio rezervare anterioară
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {pastCarReservations.map((res) => {
                        const clientName = res.customer
                          ? res.customer.customer_type === 'business'
                            ? res.customer.company_name || 'Firmă'
                            : `${res.customer.first_name || ''} ${res.customer.last_name || ''}`.trim() ||
                              'Client'
                          : null;

                        const releaseLabel =
                          res.release_reason === 'expired'
                            ? 'Expirată'
                            : res.release_reason === 'sold'
                              ? 'Vândut'
                              : res.release_reason === 'replaced'
                                ? 'Înlocuită'
                                : 'Anulată';

                        return (
                          <div
                            key={res.id}
                            className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                            onClick={() => {
                              setViewingReservation(res);
                              setIsEditingReservation(false);
                              setEditCustomerId(res.customer_id || null);
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-medium">
                                  {clientName ? `Rezervare: ${clientName}` : 'Rezervare generală'}
                                </span>
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    'text-[10px] px-1.5 py-0 h-4 shrink-0',
                                    res.release_reason === 'expired'
                                      ? 'border-red-300 text-red-600'
                                      : res.release_reason === 'sold'
                                        ? 'border-green-300 text-green-600'
                                        : 'border-muted-foreground/30 text-muted-foreground'
                                  )}
                                >
                                  {releaseLabel}
                                </Badge>
                                {res.reservation_type === 'deposit' && res.deposit_amount && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 h-4 border-green-300 text-green-600 shrink-0"
                                  >
                                    Avans: {new Intl.NumberFormat('ro-RO').format(res.deposit_amount)} RON
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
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

            {/* Waitlist Section */}
            <Card className="mt-4">
              <CardHeader className="shrink-0">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    Listă de așteptare
                    {waitlist.length > 0 && (
                      <Badge variant="secondary" className="text-xs">
                        {waitlist.length}
                      </Badge>
                    )}
                  </CardTitle>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setShowWaitlistCustomerPicker(true);
                      setWaitlistSelectedCustomerId('');
                      setWaitlistCustomerSearch('');
                    }}
                  >
                    <Plus className="h-4 w-4 sm:mr-1" />
                    <span className="hidden sm:inline">Adaugă pe listă</span>
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {waitlistLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-14 w-full" />
                    <Skeleton className="h-14 w-full" />
                  </div>
                ) : waitlist.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Nimeni pe lista de așteptare.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {waitlist.map((entry) => {
                      const clientName = entry.customer
                        ? entry.customer.customer_type === 'business'
                          ? entry.customer.company_name || 'Firmă'
                          : `${entry.customer.first_name || ''} ${entry.customer.last_name || ''}`.trim() ||
                            'Client'
                        : 'Client';
                      return (
                        <div
                          key={entry.id}
                          className="flex items-center gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors"
                        >
                          <Badge
                            variant="outline"
                            className="shrink-0 h-7 w-7 flex items-center justify-center rounded-full text-xs font-bold"
                          >
                            #{entry.position}
                          </Badge>
                          <div className="min-w-0 flex-1">
                            <span className="text-sm font-medium">{clientName}</span>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              Adăugat: {safeFormatDate(entry.created_at, 'dd MMM yyyy')}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={
                                activeCarReservations.length > 0 || promoteFromWaitlist.isPending
                              }
                              title={
                                activeCarReservations.length > 0
                                  ? 'Există deja o rezervare activă'
                                  : 'Promovează la rezervare'
                              }
                              onClick={() => {
                                if (activeCarReservations.length > 0) {
                                  toast.error(
                                    'Există deja o rezervare activă. Anulează rezervarea existentă pentru a promova din waitlist.'
                                  );
                                  return;
                                }
                                promoteFromWaitlist.mutate({
                                  waitlistEntryId: entry.id,
                                  car_id: entry.car_id,
                                  customer_id: entry.customer_id,
                                  reserved_by: profile?.id,
                                });
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 sm:mr-1" />
                              <span className="hidden sm:inline">Promovează</span>
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              title="Elimină din listă"
                              onClick={() => removeFromWaitlist.mutate(entry.id)}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Waitlist Customer Picker Dialog */}
            <Dialog
              open={showWaitlistCustomerPicker}
              onOpenChange={(open) => {
                setShowWaitlistCustomerPicker(open);
                if (!open) {
                  setWaitlistSelectedCustomerId('');
                  setWaitlistCustomerSearch('');
                }
              }}
            >
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Adaugă pe lista de așteptare</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <Label>Selectează clientul</Label>
                  <Popover
                    open={waitlistCustomerSearchOpen}
                    onOpenChange={setWaitlistCustomerSearchOpen}
                  >
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={waitlistCustomerSearchOpen}
                        className="w-full justify-between font-normal"
                      >
                        {waitlistSelectedCustomerId
                          ? (() => {
                              const c = customers.find(
                                (cu) => cu.id === waitlistSelectedCustomerId
                              );
                              if (!c) return 'Client selectat';
                              return c.customer_type === 'business'
                                ? c.company_name || 'Firmă'
                                : `${c.first_name || ''} ${c.last_name || ''}`.trim() || 'Client';
                            })()
                          : 'Caută client...'}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                      <Command shouldFilter={false}>
                        <CommandInput
                          placeholder="Caută după nume, email, telefon..."
                          value={waitlistCustomerSearch}
                          onValueChange={setWaitlistCustomerSearch}
                        />
                        <CommandList>
                          <CommandEmpty>Nu s-a găsit niciun client.</CommandEmpty>
                          <CommandGroup>
                            {filteredWaitlistCustomers.map((customer) => {
                              const alreadyOnWaitlist = waitlist.some(
                                (w) => w.customer_id === customer.id
                              );
                              const hasActiveReservation = customersWithReservation.has(
                                customer.id
                              );
                              const isExcluded = alreadyOnWaitlist || hasActiveReservation;
                              const displayName =
                                customer.customer_type === 'business'
                                  ? customer.company_name || 'Firmă'
                                  : `${customer.first_name || ''} ${customer.last_name || ''}`.trim() ||
                                    'Client';
                              return (
                                <CommandItem
                                  key={customer.id}
                                  value={customer.id}
                                  disabled={isExcluded}
                                  onSelect={() => {
                                    if (isExcluded) return;
                                    setWaitlistSelectedCustomerId(customer.id);
                                    setWaitlistCustomerSearchOpen(false);
                                    setWaitlistCustomerSearch('');
                                  }}
                                  className={isExcluded ? 'opacity-50' : ''}
                                >
                                  <Check
                                    className={cn(
                                      'mr-2 h-4 w-4',
                                      waitlistSelectedCustomerId === customer.id
                                        ? 'opacity-100'
                                        : 'opacity-0'
                                    )}
                                  />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-medium truncate">{displayName}</span>
                                      {isExcluded && (
                                        <Badge
                                          variant="outline"
                                          className="text-[10px] px-1.5 py-0 h-4 border-amber-300 text-amber-600 shrink-0"
                                        >
                                          {hasActiveReservation ? 'Are rezervare' : 'Deja pe listă'}
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="text-xs text-muted-foreground truncate">
                                      {customer.phone}
                                      {customer.email && ` • ${customer.email}`}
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
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setShowWaitlistCustomerPicker(false)}>
                    Anulează
                  </Button>
                  <Button
                    disabled={!waitlistSelectedCustomerId || addToWaitlist.isPending}
                    onClick={() => {
                      if (!waitlistSelectedCustomerId) return;
                      addToWaitlist.mutate(
                        {
                          car_id: car.id,
                          customer_id: waitlistSelectedCustomerId,
                        },
                        {
                          onSuccess: () => {
                            setShowWaitlistCustomerPicker(false);
                            setWaitlistSelectedCustomerId('');
                          },
                        }
                      );
                    }}
                  >
                    {addToWaitlist.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Adaugă pe listă
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </TabsContent>

          {/* Test Drives Tab */}
          <TabsContent
            value="testdrives"
            className="flex-1 min-h-0 flex flex-col mt-4 data-[state=inactive]:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CarFront className="h-4 w-4" />
                    Test Drive-uri ({carTestDrives.length})
                  </CardTitle>
                  {onAddTestDrive && (
                    <Button size="sm" variant="outline" onClick={onAddTestDrive}>
                      <Plus className="h-4 w-4 sm:mr-1" />
                      <span className="hidden sm:inline">Adaugă</span>
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                {carTestDrives.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Niciun test drive pentru această mașină.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {carTestDrives.map((td) => {
                      const customerName = td.customer
                        ? td.customer.customer_type === 'business'
                          ? td.customer.company_name
                          : `${td.customer.first_name || ''} ${td.customer.last_name || ''}`
                        : '—';
                      const statusMap: Record<string, { label: string; color: string }> = {
                        scheduled: {
                          label: 'Programat',
                          color: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
                        },
                        completed: {
                          label: 'Finalizat',
                          color:
                            'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
                        },
                        cancelled: {
                          label: 'Anulat',
                          color: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
                        },
                        no_show: {
                          label: 'Neprezentare',
                          color: 'bg-gray-100 text-gray-700 dark:bg-gray-950 dark:text-gray-300',
                        },
                      };
                      const statusInfo = statusMap[td.status || ''] || {
                        label: td.status,
                        color: '',
                      };
                      return (
                        <Link
                          key={td.id}
                          to={`/test-drives/${td.id}`}
                          className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium">{customerName}</span>
                              <Badge variant="outline" className={`text-xs ${statusInfo.color}`}>
                                {statusInfo.label}
                              </Badge>
                            </div>
                            {td.test_drive_route && (
                              <p className="text-sm text-muted-foreground mt-1">
                                {td.test_drive_route}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm text-muted-foreground">
                              {td.test_drive_date
                                ? format(new Date(td.test_drive_date), 'dd MMM yyyy, HH:mm', {
                                    locale: ro,
                                  })
                                : '—'}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Confirm cancel single reservation */}
          <AlertDialog
            open={!!cancelConfirmResId}
            onOpenChange={(open) => !open && setCancelConfirmResId(null)}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Anulează rezervarea</AlertDialogTitle>
                <AlertDialogDescription>
                  Ești sigur că dorești să anulezi această rezervare?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Nu</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={async (e) => {
                    e.preventDefault();
                    if (!cancelConfirmResId || !onCancelReservations) return;
                    setIsCancelling(true);
                    try {
                      if (cancelConfirmResId === 'banner' && car.sold_to) {
                        await onCancelReservations([{ car_id: car.id, customer_id: car.sold_to }]);
                      } else if (cancelConfirmResId === 'banner-general') {
                        await onCancelReservations([{ car_id: car.id, customer_id: null }]);
                      } else {
                        const res = activeCarReservations.find((r) => r.id === cancelConfirmResId);
                        if (res)
                          await onCancelReservations([
                            { car_id: res.car_id, customer_id: res.customer_id },
                          ]);
                      }
                    } finally {
                      setIsCancelling(false);
                      setCancelConfirmResId(null);
                    }
                  }}
                >
                  Da, anulează
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Reservation detail/edit dialog */}
          <Dialog
            open={!!viewingReservation}
            onOpenChange={(open) => {
              if (!open) {
                setViewingReservation(null);
                setIsEditingReservation(false);
              }
            }}
          >
            <DialogContent className="max-w-md">
              {viewingReservation &&
                (() => {
                  const res = viewingReservation;
                  const isActive = !res.released_at;
                  const customerName = res.customer
                    ? res.customer.customer_type === 'business'
                      ? res.customer.company_name || 'Firmă'
                      : `${res.customer.first_name || ''} ${res.customer.last_name || ''}`.trim() ||
                        'Client'
                    : null;
                  const selectedEditCustomer = customers.find((c) => c.id === editCustomerId);
                  const editCustomerName = selectedEditCustomer
                    ? selectedEditCustomer.customer_type === 'business'
                      ? selectedEditCustomer.company_name || 'Firmă'
                      : `${selectedEditCustomer.first_name || ''} ${selectedEditCustomer.last_name || ''}`.trim() ||
                        'Client'
                    : null;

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

                        {/* Details grid */}
                        <div className="grid grid-cols-2 gap-3 text-sm">
                          <div>
                            <p className="text-muted-foreground text-xs">Mașină</p>
                            <p className="font-medium">
                              {car.make} {car.model} ({car.year})
                            </p>
                          </div>
                          {car.list_price != null && car.list_price > 0 && (
                            <div>
                              <p className="text-muted-foreground text-xs">Preț</p>
                              <p className="font-medium">
                                {new Intl.NumberFormat('ro-RO', {
                                  style: 'currency',
                                  currency: 'EUR',
                                  minimumFractionDigits: 0,
                                }).format(car.list_price)}
                              </p>
                            </div>
                          )}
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

                        {/* Customer info — only show if customer exists */}
                        {!isEditingReservation && customerName && (
                          <div className="rounded-md border p-3 space-y-1">
                            <p className="text-xs text-muted-foreground">Client</p>
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="font-medium">{customerName}</p>
                                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                                  {res.customer?.phone && <span>{res.customer.phone}</span>}
                                  {res.customer?.email && <span>{res.customer.email}</span>}
                                </div>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() =>
                                  window.open(`/customers/${res.customer_id}`, '_blank')
                                }
                              >
                                <ExternalLink className="h-3.5 w-3.5 mr-1" />
                                Deschide
                              </Button>
                            </div>
                          </div>
                        )}

                        {/* Edit mode — reserve type + customer selector */}
                        {isEditingReservation && (
                          <div className="space-y-4">
                            <RadioGroup
                              value={editReserveType}
                              onValueChange={(v) => {
                                setEditReserveType(v as 'general' | 'customer');
                                if (v === 'general') setEditCustomerId(null);
                              }}
                              className="space-y-3"
                            >
                              <Label
                                htmlFor="edit-general"
                                className="flex items-start gap-3 p-3 rounded-md border cursor-pointer hover:bg-muted/50 transition-colors [&:has(:checked)]:border-primary [&:has(:checked)]:bg-primary/5"
                              >
                                <RadioGroupItem
                                  value="general"
                                  id="edit-general"
                                  className="mt-0.5"
                                />
                                <div className="flex-1">
                                  <span className="font-medium text-sm">Rezervare generală</span>
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    Fără client asociat
                                  </p>
                                </div>
                              </Label>
                              <Label
                                htmlFor="edit-customer"
                                className="flex items-start gap-3 p-3 rounded-md border cursor-pointer hover:bg-muted/50 transition-colors [&:has(:checked)]:border-primary [&:has(:checked)]:bg-primary/5"
                              >
                                <RadioGroupItem
                                  value="customer"
                                  id="edit-customer"
                                  className="mt-0.5"
                                />
                                <div className="flex-1">
                                  <span className="font-medium text-sm">
                                    Rezervare pentru client
                                  </span>
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    Asociază un client specific
                                  </p>
                                </div>
                              </Label>
                            </RadioGroup>

                            {editReserveType === 'customer' && (
                              <div className="space-y-2">
                                <Label className="text-xs">Selectează clientul</Label>
                                <Popover
                                  open={editCustomerSearchOpen}
                                  onOpenChange={setEditCustomerSearchOpen}
                                >
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      role="combobox"
                                      className="w-full justify-between font-normal"
                                    >
                                      {editCustomerName || 'Caută client...'}
                                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent
                                    className="w-[--radix-popover-trigger-width] p-0"
                                    align="start"
                                  >
                                    <Command shouldFilter={false}>
                                      <CommandInput
                                        placeholder="Caută după nume, email, telefon..."
                                        value={editCustomerSearch}
                                        onValueChange={setEditCustomerSearch}
                                      />
                                      <CommandList>
                                        <CommandEmpty>Niciun client găsit.</CommandEmpty>
                                        <CommandGroup>
                                          {filteredEditCustomers.map((c) => {
                                            const cName =
                                              c.customer_type === 'business'
                                                ? c.company_name || 'Firmă'
                                                : `${c.first_name || ''} ${c.last_name || ''}`.trim() ||
                                                  'Client';
                                            const hasRes = customersWithReservation.has(c.id);
                                            return (
                                              <CommandItem
                                                key={c.id}
                                                value={c.id}
                                                disabled={hasRes}
                                                onSelect={() => {
                                                  if (hasRes) return;
                                                  setEditCustomerId(c.id);
                                                  setEditCustomerSearchOpen(false);
                                                  setEditCustomerSearch('');
                                                }}
                                                className={hasRes ? 'opacity-50' : ''}
                                              >
                                                <Check
                                                  className={cn(
                                                    'mr-2 h-4 w-4',
                                                    editCustomerId === c.id
                                                      ? 'opacity-100'
                                                      : 'opacity-0'
                                                  )}
                                                />
                                                <div className="flex-1 min-w-0">
                                                  <div className="flex items-center gap-2">
                                                    <span className="font-medium truncate">
                                                      {cName}
                                                    </span>
                                                    {hasRes && (
                                                      <Badge
                                                        variant="outline"
                                                        className="text-[10px] px-1.5 py-0 h-4 border-amber-300 text-amber-600 shrink-0"
                                                      >
                                                        Are rezervare activă
                                                      </Badge>
                                                    )}
                                                  </div>
                                                  <div className="text-xs text-muted-foreground truncate">
                                                    {c.phone}
                                                    {c.email && ` • ${c.email}`}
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
                            )}
                          </div>
                        )}
                      </div>

                      {/* Footer actions */}
                      <div className="flex items-center justify-end gap-2 pt-2">
                        {isActive && !isEditingReservation && (
                          <>
                            {onCancelReservations && (
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={async () => {
                                  if (!window.confirm('Anulezi această rezervare?')) return;
                                  try {
                                    await onCancelReservations([
                                      { car_id: res.car_id, customer_id: res.customer_id || null },
                                    ]);
                                    setViewingReservation(null);
                                  } catch {
                                    toast.error('Eroare la anularea rezervării');
                                  }
                                }}
                              >
                                <X className="h-3.5 w-3.5 mr-1" />
                                Anulează rezervarea
                              </Button>
                            )}
                            {onUpdateReservation && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setIsEditingReservation(true);
                                  setEditReserveType(res.customer_id ? 'customer' : 'general');
                                  setEditCustomerId(res.customer_id || null);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5 mr-1" />
                                Editează
                              </Button>
                            )}
                          </>
                        )}
                        {isEditingReservation && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setIsEditingReservation(false)}
                            >
                              Anulează
                            </Button>
                            <Button
                              size="sm"
                              disabled={
                                isSavingReservation ||
                                (editReserveType === 'customer' && !editCustomerId) ||
                                (editReserveType === 'general' ? null : editCustomerId) ===
                                  (res.customer_id || null)
                              }
                              onClick={async () => {
                                if (!onUpdateReservation) return;
                                const newCustomerId =
                                  editReserveType === 'general' ? null : editCustomerId;
                                setIsSavingReservation(true);
                                try {
                                  await onUpdateReservation(res.id, newCustomerId);
                                  setViewingReservation(null);
                                  setIsEditingReservation(false);
                                } finally {
                                  setIsSavingReservation(false);
                                }
                              }}
                            >
                              {isSavingReservation && (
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

          {/* Tab: Observatii — note list (same as customer notes) */}
          <TabsContent
            value="notes"
            className="flex-1 min-h-0 overflow-hidden flex flex-col mt-4 data-[state=inactive]:hidden"
          >
            <Card className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <CardHeader className="pb-3 shrink-0">
                <CardTitle className="text-base">Observatii</CardTitle>
              </CardHeader>
              <div className="px-4 sm:px-6 space-y-2 shrink-0">
                {/* Add note form — always visible */}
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
                <Separator />
              </div>

              {/* Notes list — scrollable */}
              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pb-4 pt-2">
                {notesLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                ) : carNotes.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Nicio notă pentru această mașină.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {carNotes.map((note) => (
                      <div key={note.id} className="rounded-md border p-3 space-y-2">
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
                          <p className="text-sm whitespace-pre-line">{note.content}</p>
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
              </div>
            </Card>
          </TabsContent>

          {/* Tab: Service — service orders for this car */}
          <TabsContent
            value="service"
            className="flex-1 min-h-0 flex flex-col mt-4 data-[state=inactive]:hidden"
          >
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Active Services */}
              <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <CardHeader className="shrink-0">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Wrench className="h-4 w-4" />
                      Service Active
                    </CardTitle>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingService(null);
                        setIsServiceFormOpen(true);
                      }}
                    >
                      <Plus className="h-4 w-4 sm:mr-1" />
                      <span className="hidden sm:inline">Adaugă service</span>
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  {activeServices.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Nicio comandă de service activă.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {activeServices.map((order) => (
                        <div
                          key={order.id}
                          className="group flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium">#{order.order_number}</span>
                              <ServiceStatusBadge status={order.status} />
                            </div>
                            {order.client_request && (
                              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                {order.client_request}
                              </p>
                            )}
                            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1.5">
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {safeFormatDate(order.reception_date, 'dd MMM yyyy') || '—'}
                              </span>
                              {order.mechanic_text && <span>{order.mechanic_text}</span>}
                              {order.total_amount > 0 && (
                                <span className="font-medium text-foreground">
                                  {formatCurrency(order.total_amount, order.currency)}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-50"
                              title="Finalizează"
                              onClick={() =>
                                updateServiceStatus.mutate({ id: order.id, status: 'completed' })
                              }
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="Detalii"
                              onClick={() => navigate(`/service/${order.id}`)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="Editează"
                              onClick={() => {
                                setEditingService(order);
                                setIsServiceFormOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:text-destructive"
                              title="Șterge"
                              onClick={() => {
                                deleteOrder.mutate(order.id);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Completed / Cancelled Services */}
              <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <CardHeader className="shrink-0">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4" />
                    Service Finalizate
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  {completedServices.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Niciun service finalizat.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {completedServices.map((order) => (
                        <div
                          key={order.id}
                          className="group flex items-center justify-between gap-3 rounded-md border p-3 opacity-75 hover:opacity-100 transition-all"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium">#{order.order_number}</span>
                              <ServiceStatusBadge status={order.status} />
                            </div>
                            {order.client_request && (
                              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                {order.client_request}
                              </p>
                            )}
                            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1.5">
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {safeFormatDate(order.reception_date, 'dd MMM yyyy') || '—'}
                              </span>
                              {order.completed_at && (
                                <span>
                                  Finalizat: {safeFormatDate(order.completed_at, 'dd MMM yyyy')}
                                </span>
                              )}
                              {order.total_amount > 0 && (
                                <span className="font-medium text-foreground">
                                  {formatCurrency(order.total_amount, order.currency)}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="Detalii"
                              onClick={() => navigate(`/service/${order.id}`)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="Editează"
                              onClick={() => {
                                setEditingService(order);
                                setIsServiceFormOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:text-destructive"
                              title="Șterge"
                              onClick={() => {
                                deleteOrder.mutate(order.id);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Tab 7: Activitate (mobile/tablet only, on lg it's in sidebar) */}
          <TabsContent
            value="activity"
            className="flex-1 min-h-0 flex flex-col mt-4 data-[state=inactive]:hidden lg:hidden"
          >
            <Card className="flex flex-col min-h-[350px] max-h-[60vh]">
              <CardHeader className="pb-3 shrink-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <History className="h-4 w-4" />
                  Istoric Activitate
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                <ActivityTimeline entries={activityLog} />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* 4. Right Sidebar (desktop only) */}
      <div className="hidden lg:flex lg:flex-col w-96 shrink-0 gap-4">
        {/* Quick Actions */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Actiuni Rapide</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {onReserve &&
              (() => {
                return (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => onReserve(car)}
                  >
                    <UserPlus className="h-4 w-4 mr-2" />
                    Rezerva
                  </Button>
                );
              })()}
            {onCreateDocument && (
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => onCreateDocument(car)}
              >
                <FileText className="h-4 w-4 mr-2" />
                Generare Document
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => {
                setEditingTask(null);
                setIsTaskFormOpen(true);
              }}
            >
              <ClipboardList className="h-4 w-4 mr-2" />
              Adaugă Task
            </Button>
            {onAddTestDrive && (
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={onAddTestDrive}
              >
                <Key className="h-4 w-4 mr-2" />
                Programează Test Drive
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => navigate(`/compare?carId=${car.id}`)}
            >
              <GitCompareArrows className="h-4 w-4 mr-2" />
              Comparație
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => navigate('/service/new')}
            >
              <Wrench className="h-4 w-4 mr-2" />
              Service
            </Button>
            {car.vin && (
              <Button
                variant="outline"
                size="sm"
                className={`w-full justify-start transition-colors ${vinCopied ? 'text-green-600 border-green-200' : ''}`}
                onClick={handleCopyVIN}
              >
                {vinCopied ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
                {vinCopied ? 'VIN Copiat!' : 'Copiază VIN'}
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Activity Log */}
        <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <CardHeader className="pb-3 shrink-0">
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4" />
              Istoric Activitate
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-auto pb-4">
            <ActivityTimeline entries={activityLog.slice(0, 20)} />
          </CardContent>
        </Card>
      </div>

      {/* Share Dialog */}
      <ShareCarDialog car={car} open={showShareDialog} onOpenChange={setShowShareDialog} />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sterge masina</AlertDialogTitle>
            <AlertDialogDescription>
              Esti sigur ca vrei sa stergi {car.make} {car.model} ({car.year})? Aceasta actiune nu
              poate fi anulata.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuleaza</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                setShowDeleteDialog(false);
                onDelete(car);
              }}
            >
              Sterge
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
        onSubmit={async (data) => {
          try {
            if (editingTask) {
              await updateTask.mutateAsync({
                id: editingTask.id,
                title: data.title,
                description: data.description,
                task_type: data.task_type,
                priority: data.priority,
                status: data.status,
                due_date: data.due_date?.toISOString() || null,
                assigned_to: data.assigned_to[0],
                related_customer_id: data.related_customer_id || null,
                related_car_id: data.related_car_id || null,
                recurrence_type: data.recurrence_type === 'none' ? null : data.recurrence_type,
                recurrence_interval: data.recurrence_interval,
                recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
              });
              toast.success('Task actualizat');
            } else {
              const assignees = data.assigned_to;
              for (const assignee of assignees) {
                await addTask.mutateAsync({
                  title: data.title,
                  description: data.description,
                  task_type: data.task_type,
                  priority: data.priority,
                  status: data.status,
                  due_date: data.due_date?.toISOString() || null,
                  assigned_to: assignee,
                  related_customer_id: data.related_customer_id || null,
                  related_car_id: data.related_car_id || null,
                  recurrence_type: data.recurrence_type === 'none' ? null : data.recurrence_type,
                  recurrence_interval: data.recurrence_interval,
                  recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
                });
              }
              toast.success(
                assignees.length > 1
                  ? `${assignees.length} task-uri au fost create`
                  : 'Task creat cu succes'
              );
            }
            setEditingTask(null);
            setIsTaskFormOpen(false);
          } catch {
            toast.error('Eroare', { description: 'Nu s-a putut salva task-ul.' });
          }
        }}
        isSubmitting={addTask.isPending || updateTask.isPending}
        fixedCarId={car.id}
      />

      {/* Task View Dialog */}
      <TaskViewDialog
        open={!!viewTask}
        onOpenChange={(open) => {
          if (!open) setViewTask(null);
        }}
        task={viewTask}
      />

      {/* Service Form Dialog */}
      <ServiceFormDialog
        open={isServiceFormOpen}
        onOpenChange={(open) => {
          setIsServiceFormOpen(open);
          if (!open) setEditingService(null);
        }}
        order={editingService}
        onSubmit={async (data) => {
          try {
            const { pendingPhotos, ...orderData } = data;
            if (editingService) {
              await updateOrder.mutateAsync({ id: editingService.id, ...orderData });
              toast.success('Comandă service actualizată');
            } else {
              await addOrder.mutateAsync(orderData);
              toast.success('Comandă service adăugată');
            }
            setEditingService(null);
            setIsServiceFormOpen(false);
          } catch {
            toast.error('Eroare la salvarea comenzii de service');
          }
        }}
        isSubmitting={addOrder.isPending || updateOrder.isPending}
        fixedCarId={car.id}
      />
    </div>
  );
}
