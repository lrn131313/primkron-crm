import { useQuery } from '@tanstack/react-query';
import {
  ClipboardList,
  DollarSign,
  FileText,
  History,
  Info,
  Car as CarIcon,
  ListChecks,
  Lock,
  MessageSquare,
  Receipt,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import {
  DetailPageLayout,
  useDetailPageTabs,
  type SidebarSection,
} from '@/components/detail-pages';
import type { Car } from '@/hooks/useCars';
import { useCarNotes } from '@/hooks/useCarNotes';
import { useCarReservationsByCar } from '@/hooks/useCarReservations';
import { useServiceOrders } from '@/hooks/useServiceOrders';
import { useTestDrivesByCar } from '@/hooks/useTestDrives';
import { normalizeTaskStatus, useTasks } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { CarActivityTab } from './detail/CarActivityTab';
import { CarDetailHeader } from './detail/CarDetailHeader';
import { CarDetailKPIs } from './detail/CarDetailKPIs';
import { CarInfoTab } from './detail/CarInfoTab';
import { CarDocumentsTab } from './detail/CarDocumentsTab';
import { CarEquipmentDetailTab } from './detail/CarEquipmentDetailTab';
import { CarFinancialsTab } from './detail/CarFinancialsTab';
import { CarInvoicesTab } from './detail/CarInvoicesTab';
import { CarNotesTab } from './detail/CarNotesTab';
import { CarSalesTab } from './detail/CarSalesTab';
import { CarReservationsTab } from './detail/CarReservationsTab';
import { CarServiceTab } from './detail/CarServiceTab';
import { CarTasksTab } from './detail/CarTasksTab';
import { CarTestDrivesTab } from './detail/CarTestDrivesTab';
import { ShareCarDialog } from './ShareCarDialog';

// ── Props ───────────────────────────────────────────────────────────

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

// ── Valid tabs ─────────────────────────────────────────────────────

const VALID_TABS = [
  'info',
  'echipament',
  'note',
  'activitate',
  'financiar',
  'vanzari',
  'documente',
  'facturi',
  'sarcini',
  'test-drive',
  'rezervari',
  'service',
];

// ── Component ───────────────────────────────────────────────────────

export function CarDetailPage({
  car,
  onBack: _onBack,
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

  // ── State (orchestrator only) ───────────────────────────────────
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);

  // ── Shared tab navigation (replaces manual hash nav) ──
  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });

  // ── Sidebar badge counts ────────────────────────────────────────
  const { notes: carNotes } = useCarNotes(car.id);
  const { data: carTestDrives = [] } = useTestDrivesByCar(car.id);
  const { activeReservations: carActiveReservations } = useCarReservationsByCar(car.id);
  const { tasks: carTasks = [] } = useTasks({
    carId: car.id,
    status: ['pending', 'completed', 'cancelled'],
    showCompleted: true,
  });
  const { orders: serviceOrders = [] } = useServiceOrders({ carId: car.id });

  const derivedStats = useMemo(() => {
    const openTasksForCar = carTasks.filter(
      (task) => normalizeTaskStatus(task.status) === 'pending'
    ).length;
    const overdueTasksForCar = carTasks.filter((task) => {
      if (normalizeTaskStatus(task.status) !== 'pending' || !task.due_date) return false;
      return new Date(task.due_date) < new Date();
    }).length;
    const completedTasksForCar = carTasks.filter((task) => task.status === 'completed').length;
    const activeTestDrives = carTestDrives.filter(
      (td) => td.status === 'scheduled' || td.status === 'in_progress'
    ).length;
    const completedTestDrives = carTestDrives.filter((td) => td.status === 'completed').length;
    const interestedCompletedTestDrives = carTestDrives.filter(
      (td) => td.status === 'completed' && td.test_drive_interested === true
    ).length;
    const cancelledTestDrives = carTestDrives.filter(
      (td) => td.status === 'cancelled' || td.status === 'no_show'
    ).length;
    const testDriveInterestRate =
      completedTestDrives > 0 ? (interestedCompletedTestDrives / completedTestDrives) * 100 : null;
    const activeServiceOrders = serviceOrders.filter(
      (so) => so.status !== 'completed' && so.status !== 'cancelled'
    ).length;
    const completedServiceOrders = serviceOrders.filter((so) => so.status === 'completed').length;
    const totalServiceCost = serviceOrders
      .filter((so) => so.status !== 'cancelled')
      .reduce((sum, so) => sum + Number(so.total_amount || 0), 0);
    const expiringReservationsToday = carActiveReservations.filter((reservation) => {
      if (reservation.reservation_type !== 'temporary' || !reservation.expires_at) return false;
      const diff = new Date(reservation.expires_at).getTime() - Date.now();
      return diff > 0 && diff < 86400000;
    }).length;
    const depositReservations = carActiveReservations.filter(
      (reservation) => reservation.reservation_type === 'deposit'
    );
    const totalDepositValue = depositReservations.reduce(
      (sum, reservation) => sum + Number(reservation.deposit_amount || 0),
      0
    );

    return {
      openTasksForCar,
      overdueTasksForCar,
      completedTasksForCar,
      activeTestDrives,
      completedTestDrives,
      cancelledTestDrives,
      testDriveInterestRate,
      activeServiceOrders,
      completedServiceOrders,
      totalServiceCost,
      expiringReservationsToday,
      depositReservations,
      totalDepositValue,
    };
  }, [carTasks, carTestDrives, serviceOrders, carActiveReservations]);

  const {
    openTasksForCar,
    overdueTasksForCar,
    completedTasksForCar,
    activeTestDrives,
    completedTestDrives,
    cancelledTestDrives,
    testDriveInterestRate,
    activeServiceOrders,
    completedServiceOrders,
    totalServiceCost,
    expiringReservationsToday,
    depositReservations,
    totalDepositValue,
  } = derivedStats;

  const sidebarSections: SidebarSection[] = useMemo(
    () => [
      {
        key: 'general',
        label: 'General',
        items: [
          { id: 'info', label: 'Info', Icon: Info },
          { id: 'echipament', label: 'Dotări', Icon: ListChecks },
          { id: 'note', label: 'Note', Icon: MessageSquare, count: carNotes?.length || undefined },
          { id: 'activitate', label: 'Activitate', Icon: History },
        ],
      },
      {
        key: 'financiar',
        label: 'Financiar',
        items: [
          { id: 'financiar', label: 'Financiar', Icon: DollarSign },
          { id: 'vanzari', label: 'Vânzări', Icon: TrendingUp },
          { id: 'documente', label: 'Documente', Icon: FileText },
          { id: 'facturi', label: 'Facturi', Icon: Receipt },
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
            count: openTasksForCar || undefined,
          },
          {
            id: 'test-drive',
            label: 'Test Drive',
            Icon: CarIcon,
            count: activeTestDrives || undefined,
          },
          {
            id: 'rezervari',
            label: 'Rezervări',
            Icon: Lock,
            count: carActiveReservations.length || undefined,
          },
          {
            id: 'service',
            label: 'Service',
            Icon: Wrench,
            count: activeServiceOrders || undefined,
          },
        ],
      },
    ],
    [
      carNotes?.length,
      openTasksForCar,
      activeTestDrives,
      carActiveReservations.length,
      activeServiceOrders,
    ]
  );

  // ── Header data queries ─────────────────────────────────────────
  const { data: carSale } = useQuery({
    queryKey: ['car-sale', car.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales')
        .select(
          'id, status, customer:customers!customer_id(first_name, last_name, company_name, customer_type)'
        )
        .eq('car_id', car.id)
        .is('deleted_at', null)
        .not('status', 'eq', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!car.id,
  });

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

  // ── Tabs (memoized to avoid re-renders of DetailPageLayout) ────
  const tabs = useMemo(
    () => [
      {
        id: 'info',
        content: (
          <CarInfoTab car={car} carSale={carSale} activePipelineDeals={activePipelineDeals} />
        ),
      },
      { id: 'echipament', content: <CarEquipmentDetailTab car={car} onUpdateCar={onUpdateCar} /> },
      { id: 'note', content: <CarNotesTab carId={car.id} /> },
      { id: 'activitate', content: <CarActivityTab carId={car.id} /> },
      { id: 'financiar', content: <CarFinancialsTab car={car} onUpdateCar={onUpdateCar} /> },
      { id: 'vanzari', content: <CarSalesTab carId={car.id} /> },
      { id: 'documente', content: <CarDocumentsTab car={car} /> },
      { id: 'facturi', content: <CarInvoicesTab carId={car.id} /> },
      {
        id: 'rezervari',
        content: (
          <CarReservationsTab
            car={car}
            onCancelReservations={onCancelReservations}
            onUpdateReservation={onUpdateReservation}
            onReserve={car.status !== 'sold' && onReserve ? () => onReserve(car) : undefined}
          />
        ),
      },
      {
        id: 'test-drive',
        content: (
          <CarTestDrivesTab
            carId={car.id}
            onAddTestDrive={car.status !== 'sold' ? onAddTestDrive : undefined}
          />
        ),
      },
      { id: 'sarcini', content: <CarTasksTab carId={car.id} /> },
      { id: 'service', content: <CarServiceTab carId={car.id} /> },
    ],
    [
      car,
      carSale,
      activePipelineDeals,
      onUpdateCar,
      onCancelReservations,
      onUpdateReservation,
      onReserve,
      onAddTestDrive,
    ]
  );

  // ── Render ──────────────────────────────────────────────────────
  return (
    <>
      <DetailPageLayout
        isLoading={false}
        entityExists={true}
        notFoundRedirect="/masini"
        notFoundMessage="Mașina nu a fost găsită."
        header={
          <CarDetailHeader
            car={car}
            onStatusChange={onStatusChange}
            onReserve={onReserve ? () => onReserve(car) : undefined}
            onCreateDocument={onCreateDocument ? () => onCreateDocument(car) : undefined}
            onAddTestDrive={onAddTestDrive}
            onAddTask={() => changeTab('sarcini')}
            onShare={() => setShowShareDialog(true)}
            onEdit={() => onEdit(car)}
            onDelete={() => setShowDeleteDialog(true)}
            onCompare={() => navigate(`/comparare?carId=${car.id}`)}
            isUpdating={isUpdating}
            carSale={carSale}
            activePipelineDeals={activePipelineDeals}
          />
        }
        sidebarSections={sidebarSections}
        sidebarStorageKey="car-detail-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={{}}
        kpiSlot={
          <CarDetailKPIs
            activeTab={activeTab}
            car={car}
            changeTab={changeTab}
            activeResCount={carActiveReservations.length}
            expiringTodayCount={expiringReservationsToday}
            depositResCount={depositReservations.length}
            totalDepositValue={totalDepositValue}
            scheduledTdCount={activeTestDrives}
            completedTdCount={completedTestDrives}
            interestRate={testDriveInterestRate}
            cancelledTdCount={cancelledTestDrives}
            openTasksCount={openTasksForCar}
            overdueTasksCount={overdueTasksForCar}
            completedTasksCount={completedTasksForCar}
            activeServiceCount={activeServiceOrders}
            completedServiceCount={completedServiceOrders}
            totalServiceCost={totalServiceCost}
          />
        }
        tabs={tabs}
      />

      {/* ── Dialogs ── */}
      <ShareCarDialog car={car} open={showShareDialog} onOpenChange={setShowShareDialog} />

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
    </>
  );
}
