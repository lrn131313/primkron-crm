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
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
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
import { Tabs, TabsContent } from '@/components/ui/tabs';
import type { Car } from '@/hooks/useCars';
import { supabase } from '@/integrations/supabase/client';
import { CarActivityTab } from './detail/CarActivityTab';
import { CarDetailHeader } from './detail/CarDetailHeader';
import { CarDetailKPIs } from './detail/CarDetailKPIs';
import { CarInfoTab } from './detail/CarInfoTab';
import {
  CarDetailDesktopSidebar,
  CarDetailMobileNav,
  type SidebarSection,
} from './detail/CarDetailSidebar';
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

// ── Valid tabs & sidebar config ─────────────────────────────────────

const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    key: 'general',
    label: 'General',
    items: [
      { id: 'info', label: 'Info', Icon: Info },
      { id: 'equipment', label: 'Dotări', Icon: ListChecks },
      { id: 'notes', label: 'Note', Icon: MessageSquare },
      { id: 'activity', label: 'Activitate', Icon: History },
    ],
  },
  {
    key: 'financiar',
    label: 'Financiar',
    items: [
      { id: 'financials', label: 'Financiar', Icon: DollarSign },
      { id: 'sales', label: 'Vânzări', Icon: TrendingUp },
      { id: 'documents', label: 'Documente', Icon: FileText },
      { id: 'invoices', label: 'Facturi', Icon: Receipt },
    ],
  },
  {
    key: 'interactiuni',
    label: 'Interacțiuni',
    items: [
      { id: 'tasks', label: 'Sarcini', Icon: ClipboardList },
      { id: 'testdrives', label: 'Test Drive', Icon: CarIcon },
      { id: 'reservations', label: 'Rezervări', Icon: Lock },
      { id: 'service', label: 'Service', Icon: Wrench },
    ],
  },
];

const VALID_TABS = SIDEBAR_SECTIONS.flatMap((s) => s.items.map((i) => i.id));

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
  const location = useLocation();

  // ── State (orchestrator only) ───────────────────────────────────
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);

  // ── Remove main padding (L-frame pattern, same as CustomerDetailsPage) ──
  const mainStyleRef = useRef<{
    top: string;
    right: string;
    bottom: string;
    left: string;
    scrollbarGutter: string;
  } | null>(null);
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

  // ── Tab navigation via hash ─────────────────────────────────────
  const hashTab = location.hash.replace('#', '');
  const activeTab = VALID_TABS.includes(hashTab) ? hashTab : 'info';
  const changeTab = (val: string) => navigate(`#${val}`, { replace: true });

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

  // ── Tab content class ───────────────────────────────────────────
  const tabCls = 'flex-1 min-h-0 data-[state=inactive]:hidden px-4 pb-4 mt-0';

  // ── Render ──────────────────────────────────────────────────────
  return (
    <div className="flex-1 flex flex-col">
      {/* ── Sticky Header ── */}
      <CarDetailHeader
        car={car}
        onStatusChange={onStatusChange}
        onReserve={onReserve ? () => onReserve(car) : undefined}
        onCreateDocument={onCreateDocument ? () => onCreateDocument(car) : undefined}
        onAddTestDrive={onAddTestDrive}
        onAddTask={() => changeTab('tasks')}
        onShare={() => setShowShareDialog(true)}
        onEdit={() => onEdit(car)}
        onDelete={() => setShowDeleteDialog(true)}
        onCompare={() => navigate(`/compare?carId=${car.id}`)}
        isUpdating={isUpdating}
        carSale={carSale}
        activePipelineDeals={activePipelineDeals}
      />

      {/* ── Body: sidebar + content ── */}
      <div className="flex flex-1 min-h-0 overflow-x-clip">
        {/* Desktop sidebar */}
        <CarDetailDesktopSidebar
          sections={SIDEBAR_SECTIONS}
          activeTab={activeTab}
          onTabChange={changeTab}
        />

        {/* Main content */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Mobile drawer trigger */}
          <CarDetailMobileNav
            sections={SIDEBAR_SECTIONS}
            activeTab={activeTab}
            onTabChange={changeTab}
          />

          {/* Scrollable content */}
          <div
            className="flex-1 min-h-0 overflow-y-auto flex flex-col"
            style={{ scrollbarGutter: 'stable' }}
          >
            {/* KPI Cards — contextual based on active tab */}
            <CarDetailKPIs activeTab={activeTab} car={car} changeTab={changeTab} />
            <Tabs
              value={activeTab}
              onValueChange={changeTab}
              className="flex-1 min-h-0 flex flex-col"
            >
              <TabsContent value="info" className={tabCls}>
                <CarInfoTab car={car} carSale={carSale} activePipelineDeals={activePipelineDeals} />
              </TabsContent>

              <TabsContent value="equipment" className={tabCls}>
                <CarEquipmentDetailTab car={car} onUpdateCar={onUpdateCar} />
              </TabsContent>

              <TabsContent value="notes" className={tabCls}>
                <CarNotesTab carId={car.id} />
              </TabsContent>

              <TabsContent value="activity" className={tabCls}>
                <CarActivityTab carId={car.id} />
              </TabsContent>

              <TabsContent value="financials" className={tabCls}>
                <CarFinancialsTab car={car} onUpdateCar={onUpdateCar} />
              </TabsContent>

              <TabsContent value="sales" className={tabCls}>
                <CarSalesTab carId={car.id} />
              </TabsContent>

              <TabsContent value="documents" className={tabCls}>
                <CarDocumentsTab car={car} />
              </TabsContent>

              <TabsContent value="invoices" className={tabCls}>
                <CarInvoicesTab carId={car.id} />
              </TabsContent>

              <TabsContent value="reservations" className={tabCls}>
                <CarReservationsTab
                  car={car}
                  onCancelReservations={onCancelReservations}
                  onUpdateReservation={onUpdateReservation}
                  onReserve={car.status !== 'sold' && onReserve ? () => onReserve(car) : undefined}
                />
              </TabsContent>

              <TabsContent value="testdrives" className={tabCls}>
                <CarTestDrivesTab
                  carId={car.id}
                  onAddTestDrive={car.status !== 'sold' ? onAddTestDrive : undefined}
                />
              </TabsContent>

              <TabsContent value="tasks" className={tabCls}>
                <CarTasksTab carId={car.id} />
              </TabsContent>

              <TabsContent value="service" className={tabCls}>
                <CarServiceTab carId={car.id} />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>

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
    </div>
  );
}
