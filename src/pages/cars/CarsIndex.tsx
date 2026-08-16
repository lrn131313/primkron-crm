import { useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, LayoutList, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarBuyerDialog } from '@/components/cars/CarBuyerDialog';
import { CarDetailPage } from '@/components/cars/CarDetailPage';
import { CarLockedBySaleDialog } from '@/components/cars/CarLockedBySaleDialog';
import { CarReserveDialog } from '@/components/cars/CarReserveDialog';
import { type AlertFilterType, CarsFilters } from '@/components/cars/CarsFilters';
import { CarsGridView } from '@/components/cars/CarsGridView';
import { CarsKpiCards } from '@/components/cars/CarsKpiCards';
import { CarsList } from '@/components/cars/CarsList';
import { DeleteCarDialog } from '@/components/cars/DeleteCarDialog';
import { IncidentServiceOrderDialog } from '@/components/cars/IncidentServiceOrderDialog';
import { SoldCascadeDialog } from '@/components/cars/SoldCascadeDialog';
import { SoldPendingBlockDialog } from '@/components/cars/SoldPendingBlockDialog';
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
import { ErrorCard } from '@/components/ui/error-card';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useAuth } from '@/hooks/useAuth';
import { useCarBatchOps } from '@/hooks/useCarBatchOps';
import { useCarMutations } from '@/hooks/useCarMutations';
import { useCarReservationMutations } from '@/hooks/useCarReservations';
import {
  areFiltreMasiniActive,
  type Car,
  checkIncidentServiceOrder,
  checkSoldContracts,
  type CarsFilters as FiltersType,
  revertSoldCascade,
  useCarsPaginated,
} from '@/hooks/useCars';
import type { ContractType } from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';
import { ziuaDeAzi } from '@/lib/documenteMasinii/expirare';
import { queryKeys } from '@/lib/queryKeys';

type ViewMode = 'list' | 'grid';
type PageView = 'list' | 'detail';

const CAR_STATUS_OPTIONS = [
  { value: 'available', label: 'Disponibil' },
  { value: 'reserved', label: 'Rezervat' },
  { value: 'sold_pending', label: 'Vânzare în curs' },
  { value: 'sold', label: 'Vândut' },
  { value: 'in_transit', label: 'Pe drum' },
  { value: 'in_compliance', label: 'Conformizare' },
];

const SALE_STATUS_LABELS: Record<string, string> = {
  negociere: 'Negociere',
  oferta: 'Ofertă',
  castigat: 'Câștigat',
  contract_semnat: 'Contract semnat',
  pregatire_livrare: 'Pregătire livrare',
  livrat: 'Livrat',
  pierdut: 'Pierdut',
};

const CarsIndex = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem('cars-view-mode');
    return saved === 'grid' ? 'grid' : 'list';
  });
  const handleViewModeChange = (v: string) => {
    if (v) {
      setViewMode(v as ViewMode);
      localStorage.setItem('cars-view-mode', v);
    }
  };
  const [pageView, setPageView] = useState<PageView>('list');
  const [filters, setFilters] = useState<FiltersType>({});
  const [carToDelete, setCarToDelete] = useState<Car | null>(null);
  const [selectedCar, setSelectedCar] = useState<Car | null>(null);

  // Document creation state
  // Document creation navigates to /documente/nou (Slice 5)

  // Reserve dialog state
  const [isReserveDialogOpen, setIsReserveDialogOpen] = useState(false);
  const [carToReserve, setCarToReserve] = useState<Car | null>(null);
  // Buyer dialog state — „Vândut" nu se poate fără să spui cine cumpără.
  const [carToSell, setCarToSell] = useState<Car | null>(null);
  const [selectedCarIds, setSelectedCarIds] = useState<Set<string>>(new Set());
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [alertFilters, setAlertFilters] = useState<AlertFilterType[]>([]);

  // Incident service order dialog state
  const [incidentDialogOpen, setIncidentDialogOpen] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState<{
    carId: string;
    newStatus: string;
  } | null>(null);
  const [activeServiceOrderId, setActiveServiceOrderId] = useState<string | null>(null);

  // Sold cascade dialog state
  const [soldDialogOpen, setSoldDialogOpen] = useState(false);
  const [soldContractCount, setSoldContractCount] = useState(0);

  // Sold-pending block dialog state (sold_pending → sold guard, see migration
  // 20260512120000 + SoldPendingBlockDialog).
  const [soldPendingBlockCar, setSoldPendingBlockCar] = useState<Car | null>(null);
  const [soldPendingBuyerName, setSoldPendingBuyerName] = useState<string | null>(null);
  const [soldPendingSaleId, setSoldPendingSaleId] = useState<string | null>(null);

  // Hard-block dialog state — same shape as CarDetailsPage. Fired when
  // the user tries to flip a car owned by an active sale.
  const [lockedDialogOpen, setLockedDialogOpen] = useState(false);
  const [lockedCar, setLockedCar] = useState<Car | null>(null);
  const [lockedSaleInfo, setLockedSaleInfo] = useState<{
    saleId: string;
    saleStatus: string;
    customerName: string | null;
  } | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const {
    data: allCars,
    isLoading,
    hasMore,
    loadMore,
    isFetchingNextPage,
    error,
    totalCount,
  } = useCarsPaginated({ ...filters, alerts: alertFilters });
  const { updateCar, deleteCar, isUpdating, isDeleting } = useCarMutations();

  /* 🟥 Aici nu se mai taie NIMIC. Amândouă filtrele care stăteau în locul ăsta
     — actele expirate şi „În stoc de" — au plecat pe server, prin coloanele
     calculate `itp_stare`, `rca_stare` şi `vechime_grupa`.

     Cât timp erau aici, vedeau doar maşinile deja aduse de la server (25 din
     48): bifai „ITP expirat" şi scria „nicio maşină", deşi erau trei. */
  const cars = allCars;
  const { reserveCarRpc, unreserveCarRpc } = useCarReservationMutations();
  const { batchDelete, batchStatusChange, isBatchDeleting } = useCarBatchOps(cars);

  // Open car detail from URL param (e.g. from ITP/RCA alert click)
  useEffect(() => {
    const carIdParam = searchParams.get('carId');
    if (carIdParam && cars.length > 0 && pageView !== 'detail') {
      const found = cars.find((c) => c.id === carIdParam);
      if (found) {
        setSelectedCar(found);
        setPageView('detail');
      }
      setSearchParams(
        (prev) => {
          prev.delete('carId');
          return prev;
        },
        { replace: true }
      );
    }
  }, [searchParams, cars, pageView, setSearchParams]);

  const handleViewDetails = (car: Car) => {
    navigate(`/masini/${car.id}`);
  };

  /**
   * @param soldTo cumpărătorul, obligatoriu când statusul devine „Vândut".
   *
   * 🟥 Vechea formă trimitea `sold_to: null` pentru orice status diferit de
   * „Rezervat" — deci ștergea cumpărătorul fix când îl marca vândut. 22 de
   * mașini vândute nimănui. Golirea o face acum baza (declanșatorul
   * `vanzarea_sta_lipita_de_status`), o dată, pentru toate drumurile.
   */
  const applyStatusChange = async (carId: string, status: string, soldTo?: string) => {
    const car = cars.find((c) => c.id === carId);

    // Poarta cumpărătorului: din „Vândut" ies factură, contract și garanție,
    // iar toate trei au nevoie de un nume. Baza refuză oricum intrarea fără
    // el; dialogul e ca să nu ajungi la refuz.
    if (status === 'sold' && !soldTo && car) {
      setCarToSell(car);
      return;
    }

    if (car?.status === 'reserved' && status !== 'reserved') {
      // `unreserve_car` nu acceptă „sold" („selling is a separate flow"), așa
      // că rezervarea se eliberează întâi, apoi se marchează vânzarea.
      await unreserveCarRpc.mutateAsync({
        p_car_id: carId,
        p_new_status: status === 'sold' ? 'available' : status,
        customer_id: car.sold_to || undefined,
      });
      if (status === 'sold' && soldTo) {
        await updateCar({ id: carId, status, sold_to: soldTo });
      }
    } else {
      await updateCar({
        id: carId,
        status,
        ...(soldTo ? { sold_to: soldTo } : {}),
      });
    }
    const label = CAR_STATUS_OPTIONS.find((s) => s.value === status)?.label || status;
    toast.success('Status actualizat', { description: label });
    if (selectedCar?.id === carId) {
      setSelectedCar({ ...selectedCar, status });
    }
  };

  const handleStatusChange = async (carId: string, status: string) => {
    // If changing to "reserved", open the reserve dialog instead
    if (status === 'reserved') {
      const car = cars.find((c) => c.id === carId);
      if (car) {
        setCarToReserve(car);
        setIsReserveDialogOpen(true);
      }
      return;
    }

    const car = cars.find((c) => c.id === carId);

    // Hard-block: car.status in {sold, sold_pending} is FSM-driven by an
    // active sale — a manual flip would desync. See CarDetailsPage for
    // the matching guard. Falls through to the legacy sold-cascade flow
    // only when no active sale owns the car (orphan recovery).
    if (car && (car.status === 'sold' || car.status === 'sold_pending') && status !== car.status) {
      const { data: activeSale } = await supabase
        .from('sales')
        .select(
          'id, status, customer:customers!customer_id(first_name, last_name, company_name, customer_type)'
        )
        .eq('car_id', carId)
        .is('deleted_at', null)
        .neq('status', 'pierdut')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (activeSale) {
        const cust = activeSale.customer as {
          first_name: string | null;
          last_name: string | null;
          company_name: string | null;
          customer_type: string | null;
        } | null;
        const customerName =
          cust?.customer_type === 'business'
            ? cust.company_name
            : [cust?.first_name, cust?.last_name].filter(Boolean).join(' ').trim() || null;
        setLockedCar(car);
        setLockedSaleInfo({
          saleId: activeSale.id as string,
          saleStatus: activeSale.status as string,
          customerName,
        });
        setLockedDialogOpen(true);
        return;
      }
    }

    // Block sold_pending → sold: this transition belongs to the sales FSM,
    // not the inventory dropdown. Show a soft-warning dialog instead. The
    // server trigger `cars_block_direct_sold_transition` (migration
    // 20260512120000) is the safety net behind this UI.
    if (car?.status === 'sold_pending' && status === 'sold') {
      try {
        const { data: sale } = await supabase
          .from('sales')
          .select(
            'id, customer:customers!customer_id(first_name, last_name, company_name, customer_type)'
          )
          .eq('car_id', carId)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        const cust = sale?.customer;
        const name =
          cust?.customer_type === 'business'
            ? cust.company_name
            : [cust?.first_name, cust?.last_name].filter(Boolean).join(' ') || null;
        setSoldPendingBuyerName(name);
        setSoldPendingSaleId(sale?.id ?? null);
      } catch {
        setSoldPendingBuyerName(null);
        setSoldPendingSaleId(null);
      }
      setSoldPendingBlockCar(car);
      return;
    }

    // Check if changing FROM sold — needs cascade confirmation. Reached
    // only when no active sale owns the car (orphan recovery path).
    if (car?.status === 'sold' && status !== 'sold') {
      try {
        const contractCount = await checkSoldContracts(carId, profile?.dealership_id || '');
        setSoldContractCount(contractCount);
        setPendingStatusChange({ carId, newStatus: status });
        setSoldDialogOpen(true);
        return;
      } catch {
        // If check fails, proceed anyway
      }
    }

    // Check if changing FROM in_compliance — might have an active incident service order
    if (car?.status === 'in_compliance' && status !== 'in_compliance') {
      try {
        const serviceOrderId = await checkIncidentServiceOrder(carId);
        if (serviceOrderId) {
          setActiveServiceOrderId(serviceOrderId);
          setPendingStatusChange({ carId, newStatus: status });
          setIncidentDialogOpen(true);
          return;
        }
      } catch {
        // If check fails, proceed with status change anyway
      }
    }

    try {
      await applyStatusChange(carId, status);
    } catch {
      toast.error('Eroare la actualizarea statusului');
    }
  };

  const handleIncidentDialogConfirm = async (finalizeServiceOrder: boolean) => {
    setIncidentDialogOpen(false);
    if (!pendingStatusChange) return;

    try {
      // Optionally finalize the service order. Direct UPDATE on
      // service_orders.status is blocked by `service_orders_status_via_rpc_only`
      // trigger (migration 20260514220000) — route via change_service_status.
      if (finalizeServiceOrder && activeServiceOrderId) {
        const { error } = await (
          supabase.rpc as unknown as (
            name: 'change_service_status',
            args: { p_id: string; p_status: string }
          ) => Promise<{ error: Error | null }>
        )('change_service_status', { p_id: activeServiceOrderId, p_status: 'completed' });
        if (error) throw error;
      }

      // Apply the car status change
      await applyStatusChange(pendingStatusChange.carId, pendingStatusChange.newStatus);
    } catch {
      toast.error('Eroare la actualizarea statusului');
    } finally {
      setPendingStatusChange(null);
      setActiveServiceOrderId(null);
    }
  };

  const handleIncidentDialogCancel = () => {
    setIncidentDialogOpen(false);
    setPendingStatusChange(null);
    setActiveServiceOrderId(null);
  };

  const handleSoldCascadeConfirm = async () => {
    setSoldDialogOpen(false);
    if (!pendingStatusChange) return;
    try {
      await revertSoldCascade(pendingStatusChange.carId, profile?.dealership_id || '');
      await applyStatusChange(pendingStatusChange.carId, pendingStatusChange.newStatus);
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
    } catch {
      toast.error('Eroare la actualizarea statusului');
    }
    setPendingStatusChange(null);
  };

  const handleEdit = (car: Car) => {
    navigate(`/masini/${car.id}/editare`);
  };

  const handleCreateDocument = (car: Car, type?: string) => {
    const params = new URLSearchParams({ carId: car.id });
    if (type) params.set('type', type);
    if (car.list_price) params.set('salePrice', String(car.list_price));
    navigate(`/documente/nou?${params.toString()}`);
  };

  const handleReserve = (car: Car) => {
    setCarToReserve(car);
    setIsReserveDialogOpen(true);
  };

  const handleConfirmReserve = async (params: {
    carId: string;
    customerId: string | null;
    reservationType: 'temporary' | 'deposit';
    depositAmount: number | null;
  }) => {
    await reserveCarRpc.mutateAsync({
      p_car_id: params.carId,
      p_customer_id: params.customerId,
      p_reservation_type: params.reservationType,
      p_deposit_amount: params.depositAmount,
    });
  };

  const handleDelete = async (carId: string) => {
    try {
      await deleteCar(carId);
      toast.success('Mașină ștearsă definitiv.');
      setCarToDelete(null);
      // If we deleted the selected car, go back to list
      if (selectedCar?.id === carId) {
        setPageView('list');
        setSelectedCar(null);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Eroare la ștergerea mașinii';
      toast.error(msg);
    }
  };

  const handleAddCar = () => {
    navigate('/masini/nou');
  };

  const handleBackToList = () => {
    setPageView('list');
    setSelectedCar(null);
  };

  // === Export CSV ===
  const handleExport = useCallback(() => {
    const dataToExport =
      selectedCarIds.size > 0 ? cars.filter((c) => selectedCarIds.has(c.id)) : cars;

    if (dataToExport.length === 0) {
      toast.error('Nu sunt mașini de exportat');
      return;
    }

    const statusLabel = (s: string | null) =>
      CAR_STATUS_OPTIONS.find((st) => st.value === s)?.label || s || '';

    const headers = [
      'Stoc #',
      'Marcă',
      'Model',
      'An',
      'VIN',
      'Condiție',
      'Status',
      'Preț RON',
      'MSRP',
      'KM',
      'Combustibil',
      'Transmisie',
      'Tracțiune',
      'Motor',
      'CP',
      'Culoare Ext.',
      'Culoare Int.',
      'Caroserie',
      'Locuri',
      'ITP Expirare',
      'RCA Expirare',
      'Furnizor',
      'Nr. Factură',
      'Data Factură',
      'Locație',
      'Țara Origine',
      'Adăugat la',
    ];

    const sanitizeCsvValue = (val: string) => {
      // Prevent formula injection in Excel/Sheets
      if (/^[=+\-@\t\r]/.test(val)) return `'${val}`;
      return val;
    };

    const escCsv = (v: string | null | undefined | boolean | number) => {
      if (v == null) return '';
      const s = sanitizeCsvValue(String(v));
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const rows = dataToExport.map((c) =>
      [
        c.stock_number,
        c.make,
        c.model,
        c.year,
        c.vin,
        c.vehicle_condition,
        statusLabel(c.status),
        c.price_ron,
        c.msrp,
        c.mileage,
        c.fuel_type,
        c.transmission,
        c.drivetrain,
        c.engine,
        c.horsepower,
        c.color_exterior,
        c.color_interior,
        c.body_type,
        c.seats,
        c.itp_expiry_date,
        c.rca_expiry_date,
        c.supplier,
        c.invoice_number,
        c.invoice_date,
        c.location_spot,
        c.country_of_origin,
        c.created_at,
      ]
        .map(escCsv)
        .join(',')
    );

    const bom = '\uFEFF';
    const csv = `${bom + headers.map(escCsv).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    // Ziua din România. Cu `toISOString()`, un export făcut la 00:30 primea în
    // nume ziua de IERI — Greenwich e încă acolo.
    a.download = `stoc_${ziuaDeAzi()}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast.success(`${dataToExport.length} mașini exportate`);
  }, [cars, selectedCarIds]);

  // === Batch Delete ===
  const handleBatchDelete = async () => {
    await batchDelete(selectedCarIds);
    setShowBatchDeleteConfirm(false);
    setSelectedCarIds(new Set());
  };

  // === Batch Status Change ===
  const handleBatchStatusChange = async (status: string) => {
    await batchStatusChange(selectedCarIds, status);
  };

  if (error)
    return (
      <ErrorCard
        message="Nu s-au putut încărca mașinile."
        onRetry={() => window.location.reload()}
      />
    );

  // Ecranul are două randări (listă / fișă pe tot ecranul), iar dialogul
  // trebuie să existe în amândouă. Scris o dată, pus în două locuri.
  const dialogCumparator = (
    <CarBuyerDialog
      open={carToSell !== null}
      onOpenChange={(open) => {
        if (!open) setCarToSell(null);
      }}
      car={carToSell}
      onConfirm={async ({ carId, customerId }) => {
        try {
          await applyStatusChange(carId, 'sold', customerId);
        } catch {
          toast.error('Eroare la actualizarea statusului');
        }
      }}
      isLoading={isUpdating}
    />
  );

  // Full-page detail view
  if (pageView === 'detail' && selectedCar) {
    // Find the latest version of selectedCar from the cars list
    const latestCar = cars.find((c) => c.id === selectedCar.id) || selectedCar;
    return (
      <>
        <CarDetailPage
          car={latestCar}
          onBack={handleBackToList}
          onEdit={handleEdit}
          onDelete={(car) => setCarToDelete(car)}
          onStatusChange={handleStatusChange}
          onUpdateCar={updateCar}
          onReserve={handleReserve}
          onCreateDocument={handleCreateDocument}
          isUpdating={isUpdating}
        />
        <CarReserveDialog
          open={isReserveDialogOpen}
          onOpenChange={(open) => {
            setIsReserveDialogOpen(open);
            if (!open) setCarToReserve(null);
          }}
          car={carToReserve}
          onReserve={handleConfirmReserve}
          isLoading={isUpdating}
        />
        {dialogCumparator}
        <IncidentServiceOrderDialog
          open={incidentDialogOpen}
          onConfirm={handleIncidentDialogConfirm}
          onCancel={handleIncidentDialogCancel}
        />
      </>
    );
  }

  // List view (default)
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Stoc</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează stocul de mașini al dealership-ului.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ToggleGroup
            type="single"
            value={viewMode}
            onValueChange={handleViewModeChange}
            className="border rounded-md"
          >
            <ToggleGroupItem
              value="list"
              aria-label="Vizualizare listă"
              className="h-9 w-9 p-0 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              <LayoutList className="h-4 w-4" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="grid"
              aria-label="Vizualizare grilă"
              className="h-9 w-9 p-0 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              <LayoutGrid className="h-4 w-4" />
            </ToggleGroupItem>
          </ToggleGroup>
          <Button size="sm" className="flex-1 sm:flex-initial" onClick={handleAddCar}>
            <Plus className="h-4 w-4 mr-2" />
            Adaugă mașină
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <CarsKpiCards />

      {/* Filters */}
      <CarsFilters
        filters={filters}
        onFiltersChange={setFilters}
        onExport={handleExport}
        selectedCount={selectedCarIds.size}
        onBatchExport={handleExport}
        onBatchStatusChange={handleBatchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onClearSelection={() => setSelectedCarIds(new Set())}
        alertFilters={alertFilters}
        onAlertFiltersChange={setAlertFilters}
      />

      {/* Cars List / Grid */}
      {viewMode === 'list' ? (
        <CarsList
          serverTotal={totalCount}
          areFiltreActive={areFiltreMasiniActive(filters) || alertFilters.length > 0}
          cars={cars}
          isLoading={isLoading}
          onViewDetails={handleViewDetails}
          onEdit={handleEdit}
          onDelete={setCarToDelete}
          onStatusChange={(car, status) => handleStatusChange(car.id, status)}
          onCreateDocument={handleCreateDocument}
          onReserve={handleReserve}
          onAdd={handleAddCar}
          selectedIds={selectedCarIds}
          onSelectionChange={setSelectedCarIds}
          onBatchStatusChange={handleBatchStatusChange}
          onBatchDelete={() => setShowBatchDeleteConfirm(true)}
          onBatchExport={handleExport}
          hasMore={hasMore}
          onLoadMore={loadMore}
          isFetchingNextPage={isFetchingNextPage}
        />
      ) : (
        <CarsGridView
          serverTotal={totalCount}
          areFiltreActive={areFiltreMasiniActive(filters) || alertFilters.length > 0}
          cars={cars}
          isLoading={isLoading}
          onViewDetails={handleViewDetails}
          onEdit={handleEdit}
          onDelete={setCarToDelete}
          onStatusChange={(car, status) => handleStatusChange(car.id, status)}
          onCreateDocument={handleCreateDocument}
          onReserve={handleReserve}
          onAdd={handleAddCar}
          hasMore={hasMore}
          onLoadMore={loadMore}
          isFetchingNextPage={isFetchingNextPage}
        />
      )}

      {/* Delete Confirmation Dialog — cascade preview (CARS-DEL-CONV-1) */}
      <DeleteCarDialog
        carId={carToDelete?.id ?? null}
        carLabel={
          carToDelete
            ? `${carToDelete.make} ${carToDelete.model}${carToDelete.year ? ` (${carToDelete.year})` : ''}`
            : undefined
        }
        onClose={() => setCarToDelete(null)}
        onConfirm={handleDelete}
        isDeleting={isDeleting}
      />

      {/* Reserve Car Dialog */}
      <CarReserveDialog
        open={isReserveDialogOpen}
        onOpenChange={(open) => {
          setIsReserveDialogOpen(open);
          if (!open) {
            setCarToReserve(null);
          }
        }}
        car={carToReserve}
        onReserve={handleConfirmReserve}
        isLoading={isUpdating}
      />

      {/* Cine cumpără mașina — poarta dinaintea lui „Vândut" */}
      {dialogCumparator}

      {/* Batch Delete Confirmation */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere în masă</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți <strong>{selectedCarIds.size} mașini</strong>? Această
              acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleBatchDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isBatchDeleting}
            >
              {isBatchDeleting ? 'Se șterg...' : `Șterge ${selectedCarIds.size} mașini`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Sold Cascade Confirmation */}
      <SoldCascadeDialog
        open={soldDialogOpen}
        onOpenChange={setSoldDialogOpen}
        newStatus={pendingStatusChange?.newStatus || ''}
        contractCount={soldContractCount}
        onConfirm={handleSoldCascadeConfirm}
      />

      {/* Incident Service Order Confirmation */}
      <IncidentServiceOrderDialog
        open={incidentDialogOpen}
        onConfirm={handleIncidentDialogConfirm}
        onCancel={handleIncidentDialogCancel}
      />

      {/* Hard-block: car owned by an active sale — status is FSM-driven. */}
      <CarLockedBySaleDialog
        open={lockedDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setLockedDialogOpen(false);
            setLockedCar(null);
            setLockedSaleInfo(null);
          }
        }}
        carLabel={
          lockedCar
            ? `${lockedCar.make} ${lockedCar.model}${lockedCar.year ? ` (${lockedCar.year})` : ''}`
            : undefined
        }
        customerName={lockedSaleInfo?.customerName ?? null}
        saleStatusLabel={
          lockedSaleInfo
            ? SALE_STATUS_LABELS[lockedSaleInfo.saleStatus] || lockedSaleInfo.saleStatus
            : undefined
        }
        onGoToSale={() => {
          const saleId = lockedSaleInfo?.saleId ?? null;
          const carId = lockedCar?.id;
          setLockedDialogOpen(false);
          setLockedCar(null);
          setLockedSaleInfo(null);
          if (saleId) navigate(`/vanzari/${saleId}`);
          else if (carId) navigate(`/masini/${carId}#vanzari`);
        }}
      />

      <SoldPendingBlockDialog
        open={!!soldPendingBlockCar}
        onOpenChange={(open) => {
          if (!open) {
            setSoldPendingBlockCar(null);
            setSoldPendingBuyerName(null);
            setSoldPendingSaleId(null);
          }
        }}
        carLabel={
          soldPendingBlockCar
            ? `${soldPendingBlockCar.make} ${soldPendingBlockCar.model}${
                soldPendingBlockCar.year ? ` (${soldPendingBlockCar.year})` : ''
              }`
            : undefined
        }
        customerName={soldPendingBuyerName}
        onGoToSale={() => {
          const saleId = soldPendingSaleId;
          const carId = soldPendingBlockCar?.id;
          setSoldPendingBlockCar(null);
          setSoldPendingBuyerName(null);
          setSoldPendingSaleId(null);
          // Prefer the sale detail page (where Livrat can actually be set);
          // fall back to the car detail Vânzări tab if we couldn't resolve a
          // sale id (shouldn't happen but be defensive).
          if (saleId) navigate(`/vanzari/${saleId}`);
          else if (carId) navigate(`/masini/${carId}#vanzari`);
        }}
      />
    </div>
  );
};

export default CarsIndex;
