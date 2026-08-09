import {
  Car as CarIcon,
  ClipboardList,
  DollarSign,
  FileText,
  History,
  Info,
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
  DetailPageLayout,
  type SidebarSection,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { useCurrency } from '@/contexts/CurrencyContext';
import { useTestDrivesByCar } from '@/features/test-drives/hooks/useTestDrives';
import { useAllowedFeatures } from '@/hooks/useAllowedFeatures';
import { useCarDetailsStats } from '@/hooks/useCarDetailsStats';
import { useCarNotes } from '@/hooks/useCarNotes';
import { useCarPipelineDeals } from '@/hooks/useCarPipelineDeals';
import { useCarReservationsByCar } from '@/hooks/useCarReservations';
import { useCarSale } from '@/hooks/useCarSale';
import type { Car } from '@/hooks/useCars';
import { useServiceOrders } from '@/hooks/useServiceOrders';
import { useTasks } from '@/hooks/useTasks';
import { DeleteCarDialog } from './DeleteCarDialog';
import { CarActivityTab } from './detail/CarActivityTab';
import { CarDetailHeader } from './detail/CarDetailHeader';
import { CarDetailKPIs } from './detail/CarDetailKPIs';
import { CarDocumentsTab } from './detail/CarDocumentsTab';
import { CarEquipmentDetailTab } from './detail/CarEquipmentDetailTab';
import { CarFinancialsTab } from './detail/CarFinancialsTab';
import { CarInfoTab } from './detail/CarInfoTab';
import { CarInvoicesTab } from './detail/CarInvoicesTab';
import { CarNotesTab } from './detail/CarNotesTab';
import { CarReservationsTab } from './detail/CarReservationsTab';
import { CarSalesTab } from './detail/CarSalesTab';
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
  'note',
  'activitate',
  'echipament',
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

  // Plan tier gating
  const { allowed: allowedFeatures } = useAllowedFeatures();

  // ── Sidebar badge counts ────────────────────────────────────────
  const { notes: carNotes } = useCarNotes(car.id);
  const { data: carTestDrives = [] } = useTestDrivesByCar(car.id);
  const { activeReservations: carActiveReservations } = useCarReservationsByCar(car.id);
  const { tasks: carTasks = [] } = useTasks({
    carId: car.id,
  });
  const { orders: serviceOrders = [] } = useServiceOrders({ carId: car.id });
  // Rezervă pentru comenzile de service în euro care n-au curs propriu.
  const { exchangeRate } = useCurrency();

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
  } = useCarDetailsStats({
    carTasks,
    carTestDrives,
    serviceOrders,
    carActiveReservations,
    exchangeRate,
  });

  const sidebarSections: SidebarSection[] = useMemo(
    () => [
      {
        key: 'general',
        label: 'General',
        items: [
          { id: 'info', label: 'Info', Icon: Info },
          { id: 'note', label: 'Note', Icon: MessageSquare, count: carNotes?.length || undefined },
          { id: 'activitate', label: 'Activitate', Icon: History },
          { id: 'echipament', label: 'Dotări', Icon: ListChecks },
        ],
      },
      {
        key: 'financiar',
        label: 'Financiar',
        items: [
          { id: 'financiar', label: 'Financiar', Icon: DollarSign },
          {
            id: 'vanzari',
            label: 'Vânzări',
            Icon: TrendingUp,
            locked: !allowedFeatures.has('module.sales'),
          },
          {
            id: 'documente',
            label: 'Documente',
            Icon: FileText,
            locked: !allowedFeatures.has('module.documents'),
          },
          {
            id: 'facturi',
            label: 'Facturi',
            Icon: Receipt,
            locked: !allowedFeatures.has('module.invoices'),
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
            count: openTasksForCar || undefined,
            locked: !allowedFeatures.has('module.tasks'),
          },
          {
            id: 'test-drive',
            label: 'Test Drive',
            Icon: CarIcon,
            count: activeTestDrives || undefined,
            locked: !allowedFeatures.has('module.test_drive'),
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
            locked: !allowedFeatures.has('module.service'),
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
      allowedFeatures,
    ]
  );

  // ── Header data queries ─────────────────────────────────────────
  const { data: carSale } = useCarSale(car.id);
  const { data: activePipelineDeals = [] } = useCarPipelineDeals(car.id);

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
      {
        id: 'activitate',
        content: <CarActivityTab carId={car.id} enabled={activeTab === 'activitate'} />,
      },
      { id: 'financiar', content: <CarFinancialsTab car={car} onUpdateCar={onUpdateCar} /> },
      {
        id: 'vanzari',
        feature: 'module.sales' as const,
        content: <CarSalesTab carId={car.id} enabled={activeTab === 'vanzari'} />,
      },
      {
        id: 'documente',
        feature: 'module.documents' as const,
        content: <CarDocumentsTab car={car} enabled={activeTab === 'documente'} />,
      },
      {
        id: 'facturi',
        feature: 'module.invoices' as const,
        content: <CarInvoicesTab carId={car.id} enabled={activeTab === 'facturi'} />,
      },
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
        feature: 'module.test_drive' as const,
        content: (
          <CarTestDrivesTab
            carId={car.id}
            onAddTestDrive={car.status !== 'sold' ? onAddTestDrive : undefined}
          />
        ),
      },
      {
        id: 'sarcini',
        feature: 'module.tasks' as const,
        content: <CarTasksTab carId={car.id} />,
      },
      {
        id: 'service',
        feature: 'module.service' as const,
        content: <CarServiceTab carId={car.id} />,
      },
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
      activeTab,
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

      <DeleteCarDialog
        carId={showDeleteDialog ? car.id : null}
        carLabel={`${car.make} ${car.model}${car.year ? ` (${car.year})` : ''}`}
        onClose={() => setShowDeleteDialog(false)}
        onConfirm={() => {
          setShowDeleteDialog(false);
          onDelete(car);
        }}
        isDeleting={!!isUpdating}
      />
    </>
  );
}
