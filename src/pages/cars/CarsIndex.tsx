import { useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, LayoutList, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarDetailPage } from '@/components/cars/CarDetailPage';
import { CarFormDialog } from '@/components/cars/CarFormDialog';
import { IncidentServiceOrderDialog } from '@/components/cars/IncidentServiceOrderDialog';
import { CarReserveDialog } from '@/components/cars/CarReserveDialog';
import { SoldCascadeDialog } from '@/components/cars/SoldCascadeDialog';
import { type AlertFilterType, CarsFilters } from '@/components/cars/CarsFilters';
import { CarsGridView } from '@/components/cars/CarsGridView';
import { CarsKpiCards } from '@/components/cars/CarsKpiCards';
import { CarsList } from '@/components/cars/CarsList';
import { ContractFormDialog } from '@/components/contracts/ContractFormDialog';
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
import { useCarReservationMutations } from '@/hooks/useCarReservations';
import { useAuth } from '@/hooks/useAuth';
import {
  type Car,
  type CarsFilters as FiltersType,
  checkIncidentServiceOrder,
  checkSoldContracts,
  revertSoldCascade,
  useCars,
} from '@/hooks/useCars';
import type { ContractType } from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

type ViewMode = 'list' | 'grid';
type PageView = 'list' | 'form' | 'detail';

const CAR_STATUS_OPTIONS = [
  { value: 'available', label: 'Disponibil' },
  { value: 'reserved', label: 'Rezervat' },
  { value: 'sold', label: 'Vândut' },
  { value: 'in_transit', label: 'Pe drum' },
  { value: 'in_compliance', label: 'Conformizare' },
];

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
  const [carToEdit, setCarToEdit] = useState<Car | null>(null);
  const [selectedCar, setSelectedCar] = useState<Car | null>(null);

  // Document creation state
  const [isDocumentDialogOpen, setIsDocumentDialogOpen] = useState(false);
  const [documentCarId, setDocumentCarId] = useState<string | undefined>(undefined);
  const [documentType, setDocumentType] = useState<ContractType | undefined>(undefined);
  const [documentSalePrice, setDocumentSalePrice] = useState<number | undefined>(undefined);

  // Reserve dialog state
  const [isReserveDialogOpen, setIsReserveDialogOpen] = useState(false);
  const [carToReserve, setCarToReserve] = useState<Car | null>(null);
  const [selectedCarIds, setSelectedCarIds] = useState<Set<string>>(new Set());
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [alertFilters, setAlertFilters] = useState<AlertFilterType[]>([]);

  // Incident service order dialog state
  const [incidentDialogOpen, setIncidentDialogOpen] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState<{
    carId: string;
    newStatus: string;
    wasReserved: boolean;
  } | null>(null);
  const [activeServiceOrderId, setActiveServiceOrderId] = useState<string | null>(null);

  // Sold cascade dialog state
  const [soldDialogOpen, setSoldDialogOpen] = useState(false);
  const [soldContractCount, setSoldContractCount] = useState(0);

  const [searchParams, setSearchParams] = useSearchParams();
  const {
    cars: allCars,
    isLoading,
    error,
    deleteCar,
    isDeleting,
    addCar,
    updateCar,
    isAdding,
    isUpdating,
  } = useCars(filters);

  // Client-side ITP/RCA alert filtering
  const cars = useMemo(() => {
    if (alertFilters.length === 0) return allCars;
    const now = new Date();
    const in30 = new Date();
    in30.setDate(in30.getDate() + 30);

    return allCars.filter((car) => {
      return alertFilters.some((filter) => {
        const itpDate = car.itp_expiry_date ? new Date(car.itp_expiry_date) : null;
        const rcaDate = car.rca_expiry_date ? new Date(car.rca_expiry_date) : null;

        switch (filter) {
          case 'itp_expired':
            return itpDate && itpDate < now;
          case 'itp_30':
            return itpDate && itpDate >= now && itpDate <= in30;
          case 'rca_expired':
            return rcaDate && rcaDate < now;
          case 'rca_30':
            return rcaDate && rcaDate >= now && rcaDate <= in30;
          default:
            return false;
        }
      });
    });
  }, [allCars, alertFilters]);
  const { reserveCarRpc, unreserveCarRpc } = useCarReservationMutations();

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
    navigate(`/cars/${car.id}`);
  };

  const applyStatusChange = async (carId: string, status: string) => {
    const car = cars.find((c) => c.id === carId);
    if (car?.status === 'reserved' && status !== 'reserved') {
      await unreserveCarRpc.mutateAsync({
        p_car_id: carId,
        p_new_status: status,
        customer_id: car.sold_to || undefined,
      });
    } else {
      await updateCar({
        id: carId,
        status,
        ...(status !== 'reserved' ? { sold_to: null } : {}),
      });
    }
    toast.success('Status actualizat');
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

    // Check if changing FROM sold — needs cascade confirmation
    const car = cars.find((c) => c.id === carId);
    if (car?.status === 'sold' && status !== 'sold') {
      try {
        const contractCount = await checkSoldContracts(carId, profile?.dealership_id || '');
        setSoldContractCount(contractCount);
        setPendingStatusChange({ carId, newStatus: status, wasReserved: false });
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
          setPendingStatusChange({
            carId,
            newStatus: status,
            wasReserved: car.status === 'reserved',
          });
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
      // Optionally finalize the service order
      if (finalizeServiceOrder && activeServiceOrderId) {
        await supabase
          .from('service_orders')
          .update({ status: 'completed' })
          .eq('id', activeServiceOrderId);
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
    navigate(`/cars/${car.id}/edit`);
  };

  const handleCreateDocument = (car: Car, type?: string) => {
    setDocumentCarId(car.id);
    setDocumentType(type as ContractType | undefined);
    setDocumentSalePrice(car.list_price || undefined);
    setIsDocumentDialogOpen(true);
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

  const handleDelete = async () => {
    if (!carToDelete) return;

    try {
      await deleteCar(carToDelete.id);
      toast.success('Mașină ștearsă cu succes!');
      setCarToDelete(null);
      // If we deleted the selected car, go back to list
      if (selectedCar?.id === carToDelete.id) {
        setPageView('list');
        setSelectedCar(null);
      }
    } catch {
      toast.error('Eroare la ștergerea mașinii');
    }
  };

  const handleAddCar = () => {
    navigate('/cars/new');
  };

  const handleBackToList = () => {
    setPageView('list');
    setCarToEdit(null);
    setSelectedCar(null);
  };

  const handleFormSubmit = async (data: any): Promise<string | null> => {
    try {
      const featuresArray = Array.isArray(data.features)
        ? data.features
        : data.features
          ? data.features
              .split(',')
              .map((f: string) => f.trim())
              .filter(Boolean)
          : null;

      const carData = {
        ...data,
        features: featuresArray,
        horsepower: data.horsepower ?? null,
        mileage: data.mileage ?? null,
        seats: data.seats ?? null,
        price_eur: data.price_eur ?? null,
        exchange_rate: data.exchange_rate ?? null,
        price_ron: data.price_ron ?? null,
        msrp: data.msrp ?? null,
        invoice_date: data.invoice_date || null,
        trim: data.trim || null,
        body_type: data.body_type || null,
        engine: data.engine || null,
        transmission: data.transmission || null,
        drivetrain: data.drivetrain || null,
        fuel_type: data.fuel_type || null,
        fuel_economy: data.fuel_economy || null,
        color_exterior: data.color_exterior || null,
        color_interior: data.color_interior || null,
        country_of_origin: data.country_of_origin || null,
        supplier: data.supplier || null,
        invoice_number: data.invoice_number || null,
        location_spot: data.location_spot || null,
        itp_expiry_date: data.itp_expiry_date || null,
        rca_expiry_date: data.rca_expiry_date || null,
        notes: data.notes || null,
      };

      delete carData.total_cost;

      if (carToEdit) {
        await updateCar({ id: carToEdit.id, ...carData });
        toast.success('Mașină actualizată cu succes!');
        // NOTE: page view change is handled by CarFormDialog after image upload completes
        return carToEdit.id;
      } else {
        const newCar = await addCar(carData);
        toast.success('Mașină adăugată cu succes!');
        // NOTE: page view change is handled by CarFormDialog after image upload completes
        return newCar.id;
      }
    } catch (error: any) {
      let errorMessage = carToEdit
        ? 'Nu s-a putut actualiza mașina.'
        : 'Nu s-a putut adăuga mașina.';

      if (error?.code === '23505' || error?.message?.includes('duplicate key')) {
        if (error?.message?.includes('idx_cars_unique_vin') || error?.message?.includes('vin')) {
          errorMessage = 'Acest VIN există deja în inventar. Te rugăm să verifici.';
        } else if (
          error?.message?.includes('idx_cars_unique_stock') ||
          error?.message?.includes('stock_number')
        ) {
          errorMessage = 'Acest număr de stoc există deja. Te rugăm să folosești un alt număr.';
        } else {
          errorMessage = 'Această mașină există deja în inventar.';
        }
      }

      toast.error(errorMessage);
      return null;
    }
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
      'Preț EUR',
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
        c.price_eur,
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
    a.download = `inventar_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast.success(`${dataToExport.length} mașini exportate`);
  }, [cars, selectedCarIds]);

  // === Batch Delete ===
  const handleBatchDelete = async () => {
    const ids = Array.from(selectedCarIds);
    setIsBatchDeleting(true);
    let deleted = 0;
    for (const id of ids) {
      try {
        await deleteCar(id);
        deleted++;
      } catch {
        /* continue */
      }
    }
    setIsBatchDeleting(false);
    setShowBatchDeleteConfirm(false);
    setSelectedCarIds(new Set());
    toast.success(`${deleted} mașini șterse`);
  };

  // === Batch Status Change ===
  const handleBatchStatusChange = async (status: string) => {
    if (status === 'reserved') {
      toast.error('Rezervarea se face individual, nu în masă');
      return;
    }
    const ids = Array.from(selectedCarIds);
    let updated = 0;
    for (const id of ids) {
      try {
        // If un-reserving, use RPC to release reservations + update car in one call
        const car = cars.find((c) => c.id === id);
        if (car?.status === 'reserved' && status !== 'reserved') {
          await unreserveCarRpc.mutateAsync({
            p_car_id: id,
            p_new_status: status,
          });
        } else {
          await updateCar({
            id,
            status,
          });
        }
        updated++;
      } catch {
        /* continue */
      }
    }
    toast.success(
      `${updated} mașini actualizate la „${CAR_STATUS_OPTIONS.find((s) => s.value === status)?.label || status}"`
    );
  };

  if (error)
    return (
      <ErrorCard
        message="Nu s-au putut încărca mașinile."
        onRetry={() => window.location.reload()}
      />
    );

  // Full-page form view
  if (pageView === 'form') {
    return (
      <div className="space-y-4 md:space-y-6">
        <CarFormDialog
          open={true}
          onOpenChange={(open) => {
            if (!open) handleBackToList();
          }}
          car={carToEdit}
          onSubmit={handleFormSubmit}
          isSubmitting={isAdding || isUpdating}
          mode="page"
        />
      </div>
    );
  }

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
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Inventar</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează inventarul de mașini al dealership-ului.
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
          <Button className="w-full sm:w-auto" onClick={handleAddCar}>
            <Plus className="h-4 w-4 mr-2" />
            Adaugă mașină
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <CarsKpiCards cars={cars} />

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
        />
      ) : (
        <CarsGridView
          cars={cars}
          isLoading={isLoading}
          onViewDetails={handleViewDetails}
          onEdit={handleEdit}
          onDelete={setCarToDelete}
          onStatusChange={(car, status) => handleStatusChange(car.id, status)}
          onCreateDocument={handleCreateDocument}
          onReserve={handleReserve}
          onAdd={handleAddCar}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!carToDelete} onOpenChange={() => setCarToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să ștergi mașina{' '}
              <strong>
                {carToDelete?.make} {carToDelete?.model} ({carToDelete?.year})
              </strong>
              ? Această acțiune este ireversibilă.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Document Creation Dialog */}
      <ContractFormDialog
        open={isDocumentDialogOpen}
        onOpenChange={(open) => {
          setIsDocumentDialogOpen(open);
          if (!open) {
            setDocumentCarId(undefined);
            setDocumentType(undefined);
            setDocumentSalePrice(undefined);
          }
        }}
        defaultCarId={documentCarId}
        defaultDocumentType={documentType}
        defaultSalePrice={documentSalePrice}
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
    </div>
  );
};

export default CarsIndex;
