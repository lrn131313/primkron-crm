// CarDetailsPage — route entry for `/masini/:id`. Fetches the car, manages
// the dialog + status-change FSM, then delegates rendering to the shared
// `CarDetailPage` shell. The shell lives in `src/components/cars/` because
// it is ALSO reused by `CarsIndex` for the inline detail mode triggered by
// ITP/RCA alert deep-links (`?carId=<id>`). Do not merge the shell into
// this file — doing so would force duplication in CarsIndex.
//
// Naming matches `CustomerDetailsPage` convention: this file is the route
// orchestrator, `CarDetailPage` is the presentation shell.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarBuyerDialog } from '@/components/cars/CarBuyerDialog';
import { CarDetailPage } from '@/components/cars/CarDetailPage';
import { CarLockedBySaleDialog } from '@/components/cars/CarLockedBySaleDialog';
import { CarReserveDialog } from '@/components/cars/CarReserveDialog';
import { IncidentServiceOrderDialog } from '@/components/cars/IncidentServiceOrderDialog';
import { SoldCascadeDialog } from '@/components/cars/SoldCascadeDialog';
import { SoldPendingBlockDialog } from '@/components/cars/SoldPendingBlockDialog';
import { ErrorCard } from '@/components/ui/error-card';
import { Skeleton } from '@/components/ui/skeleton';
import { TestDriveAddDialog } from '@/features/test-drives/components/TestDriveAddDialog';
import { useAuth } from '@/hooks/useAuth';
import { useCarMutations } from '@/hooks/useCarMutations';
import { useCarReservationMutations } from '@/hooks/useCarReservations';
import {
  type Car,
  checkIncidentServiceOrder,
  checkSoldContracts,
  revertSoldCascade,
  useCarById,
} from '@/hooks/useCars';
import type { ContractType } from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

const SALE_STATUS_LABELS: Record<string, string> = {
  negociere: 'Negociere',
  oferta: 'Ofertă',
  castigat: 'Câștigat',
  contract_semnat: 'Contract semnat',
  pregatire_livrare: 'Pregătire livrare',
  livrat: 'Livrat',
  pierdut: 'Pierdut',
};

const CarDetailsPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const queryClient = useQueryClient();
  const { car, isLoading } = useCarById(id);
  const { updateCar, deleteCar, isUpdating } = useCarMutations();
  const { updateReservation, reserveCarRpc, unreserveCarRpc } = useCarReservationMutations();

  // Reserve dialog
  const [isReserveDialogOpen, setIsReserveDialogOpen] = useState(false);
  const [carToReserve, setCarToReserve] = useState<Car | null>(null);
  // Poarta dinaintea lui „Vândut": o vânzare fără cumpărător nu e o vânzare.
  const [carToSell, setCarToSell] = useState<Car | null>(null);

  // Document dialog
  // Document creation navigates to /documente/nou (Slice 5)

  // Test drive dialog
  const [isAddTestDriveOpen, setIsAddTestDriveOpen] = useState(false);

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

  // Sold-pending block dialog state (sold_pending → sold guard — server
  // trigger `cars_block_direct_sold_transition` is authoritative).
  const [soldPendingBlockOpen, setSoldPendingBlockOpen] = useState(false);
  const [soldPendingBuyerName, setSoldPendingBuyerName] = useState<string | null>(null);
  const [soldPendingSaleId, setSoldPendingSaleId] = useState<string | null>(null);

  // Hard-block dialog state — fired when the user tries to change car
  // status while a non-pierdut sale exists on the car. The car's status
  // in {sold, sold_pending} is FSM-driven by that sale, so a direct flip
  // would desync.
  const [lockedDialogOpen, setLockedDialogOpen] = useState(false);
  const [lockedSaleInfo, setLockedSaleInfo] = useState<{
    saleId: string;
    saleStatus: string;
    customerName: string | null;
  } | null>(null);

  /**
   * @param soldTo cumpărătorul, obligatoriu când statusul devine „Vândut".
   *
   * 🟥 Vechea formă trimitea `sold_to: null` pentru orice status diferit de
   * „Rezervat" — deci ștergea cumpărătorul fix când îl marca vândut. Golirea o
   * face acum baza (`vanzarea_sta_lipita_de_status`), o dată, pentru toate
   * drumurile.
   *
   * @returns `false` când s-a oprit ca să întrebe cine cumpără — atunci nu se
   * dă mesaj de succes, fiindcă încă nu s-a schimbat nimic.
   */
  const applyStatusChange = async (
    carId: string,
    status: string,
    soldTo?: string
  ): Promise<boolean> => {
    if (status === 'sold' && !soldTo && car) {
      setCarToSell(car);
      return false;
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
      await updateCar({ id: carId, status, ...(soldTo ? { sold_to: soldTo } : {}) });
    }
    invalidateActivityLog();
    return true;
  };

  const handleStatusChange = async (carId: string, status: string) => {
    if (status === 'reserved' && car) {
      setCarToReserve(car);
      setIsReserveDialogOpen(true);
      return;
    }

    // Hard-block: when the car is in an FSM-owned state (sold or
    // sold_pending) and there's an active sale on it, the sale FSM drives
    // car.status — a direct manual flip from the inventory dropdown would
    // desync the two records (car flips to negociere/available but the
    // sale row stays at Livrat / Pregătire livrare). The only legitimate
    // path is to change the sale's status, which cascades back through
    // `fn_sync_car_status_on_sale`. We do this check BEFORE the legacy
    // sold-cascade flow so the cleanup dialog only fires for orphan rows.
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
        setLockedSaleInfo({
          saleId: activeSale.id as string,
          saleStatus: activeSale.status as string,
          customerName,
        });
        setLockedDialogOpen(true);
        return;
      }
      // If no active sale (orphaned sold/sold_pending row), fall through
      // to the legacy SoldCascadeDialog flow so the user can still
      // recover.
    }

    // Block sold_pending → sold (handled by the sales FSM, not the inventory
    // dropdown). Server trigger `cars_block_direct_sold_transition` is the
    // safety net behind this UI gate.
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
      setSoldPendingBlockOpen(true);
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
      // `false` = s-a deschis dialogul „cine cumpără"; mesajul de succes vine
      // abia după ce omul alege clientul, nu acum.
      if (!(await applyStatusChange(carId, status))) return;
      const LABELS: Record<string, string> = {
        available: 'Disponibil',
        reserved: 'Rezervat',
        in_transit: 'Pe drum',
        in_compliance: 'Conformizare',
        sold_pending: 'Vânzare în curs',
        sold: 'Vândut',
      };
      toast.success('Status actualizat', { description: LABELS[status] || status });
    } catch (_err) {
      toast.error('Eroare la actualizarea statusului');
    }
  };

  const handleIncidentDialogConfirm = async (finalizeServiceOrder: boolean) => {
    setIncidentDialogOpen(false);
    if (!pendingStatusChange) return;

    try {
      if (finalizeServiceOrder && activeServiceOrderId) {
        // Direct UPDATE on service_orders.status is blocked by the
        // `service_orders_status_via_rpc_only` trigger
        // (migration 20260514220000). Route through change_service_status.
        const { error } = await (
          supabase.rpc as unknown as (
            name: 'change_service_status',
            args: { p_id: string; p_status: string }
          ) => Promise<{ error: Error | null }>
        )('change_service_status', { p_id: activeServiceOrderId, p_status: 'completed' });
        if (error) throw error;
      }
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

  const handleReserve = (car: Car) => {
    setCarToReserve(car);
    setIsReserveDialogOpen(true);
  };

  const invalidateActivityLog = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLogPrefix });
    queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCarPrefix });
  };

  const handleConfirmReserve = async (params: {
    carId: string;
    customerId: string | null;
    reservationType: 'temporary' | 'deposit';
    depositAmount: number | null;
  }) => {
    try {
      await reserveCarRpc.mutateAsync({
        p_car_id: params.carId,
        p_customer_id: params.customerId,
        p_reservation_type: params.reservationType,
        p_deposit_amount: params.depositAmount,
      });
      invalidateActivityLog();
      setIsReserveDialogOpen(false);
      setCarToReserve(null);
    } catch (err: any) {
      if (err?.code === '23505') {
        toast.error(
          'Mașina are deja o rezervare activă. Anulează rezervarea existentă pentru a face una nouă.'
        );
      } else {
        toast.error('Eroare la rezervarea mașinii');
      }
    }
  };

  const handleCreateDocument = (car: Car, type?: string) => {
    const params = new URLSearchParams({ carId: car.id });
    if (type) params.set('type', type);
    if (car.list_price) params.set('salePrice', String(car.list_price));
    navigate(`/documente/nou?${params.toString()}`);
  };

  // Confirmation lives inside CarDetailPage's <DeleteCarDialog>. By the
  // time `onDelete(car)` fires, the user has already seen the cascade
  // preview + clicked "Șterge definitiv". We just execute the delete.
  const handleDelete = async (carToDelete: Car) => {
    try {
      await deleteCar(carToDelete.id);
      toast.success('Mașină ștearsă cu succes!');
      navigate('/masini');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Eroare la ștergerea mașinii';
      toast.error(message);
    }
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

  if (!car) {
    return <ErrorCard message="Mașina nu a fost găsită." onRetry={() => navigate('/masini')} />;
  }

  return (
    <>
      <CarDetailPage
        car={car}
        onBack={() => navigate('/masini')}
        onEdit={() => navigate(`/masini/${car.id}/editare`)}
        onDelete={handleDelete}
        onStatusChange={handleStatusChange}
        onUpdateCar={async (data) => {
          const { id, ...rest } = data as { id: string; [k: string]: unknown };
          await updateCar({ id, ...rest });
        }}
        onReserve={handleReserve}
        onCancelReservations={async (items) => {
          for (const item of items) {
            await unreserveCarRpc.mutateAsync({
              p_car_id: item.car_id,
              p_new_status: 'available',
              customer_id: item.customer_id || undefined,
            });
          }
          invalidateActivityLog();
          toast.success(
            items.length === 1 ? 'Rezervare anulată!' : `${items.length} rezervări anulate!`
          );
        }}
        onUpdateReservation={async (resId, customerId) => {
          await updateReservation.mutateAsync({
            id: resId,
            customer_id: customerId,
            car_id: car.id,
          });
          invalidateActivityLog();
          toast.success('Rezervare actualizată!');
        }}
        onCreateDocument={handleCreateDocument}
        onAddTestDrive={() => setIsAddTestDriveOpen(true)}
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
        isLoading={isUpdating || reserveCarRpc.isPending}
      />

      <CarBuyerDialog
        open={carToSell !== null}
        onOpenChange={(open) => {
          if (!open) setCarToSell(null);
        }}
        car={carToSell}
        onConfirm={async ({ carId, customerId }) => {
          try {
            await applyStatusChange(carId, 'sold', customerId);
            toast.success('Status actualizat', { description: 'Vândut' });
          } catch {
            toast.error('Eroare la actualizarea statusului');
          }
        }}
        isLoading={isUpdating}
      />

      <TestDriveAddDialog
        open={isAddTestDriveOpen}
        onOpenChange={setIsAddTestDriveOpen}
        carId={car.id}
      />

      <SoldCascadeDialog
        open={soldDialogOpen}
        onOpenChange={setSoldDialogOpen}
        newStatus={pendingStatusChange?.newStatus || ''}
        contractCount={soldContractCount}
        onConfirm={handleSoldCascadeConfirm}
      />

      <IncidentServiceOrderDialog
        open={incidentDialogOpen}
        onConfirm={handleIncidentDialogConfirm}
        onCancel={handleIncidentDialogCancel}
      />

      <CarLockedBySaleDialog
        open={lockedDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setLockedDialogOpen(false);
            setLockedSaleInfo(null);
          }
        }}
        carLabel={car ? `${car.make} ${car.model}${car.year ? ` (${car.year})` : ''}` : undefined}
        customerName={lockedSaleInfo?.customerName ?? null}
        saleStatusLabel={
          lockedSaleInfo
            ? SALE_STATUS_LABELS[lockedSaleInfo.saleStatus] || lockedSaleInfo.saleStatus
            : undefined
        }
        onGoToSale={() => {
          const saleId = lockedSaleInfo?.saleId ?? null;
          setLockedDialogOpen(false);
          setLockedSaleInfo(null);
          if (saleId) navigate(`/vanzari/${saleId}`);
          else if (car) navigate(`/masini/${car.id}#vanzari`);
        }}
      />

      <SoldPendingBlockDialog
        open={soldPendingBlockOpen}
        onOpenChange={(open) => {
          if (!open) {
            setSoldPendingBlockOpen(false);
            setSoldPendingBuyerName(null);
            setSoldPendingSaleId(null);
          }
        }}
        carLabel={car ? `${car.make} ${car.model}${car.year ? ` (${car.year})` : ''}` : undefined}
        customerName={soldPendingBuyerName}
        onGoToSale={() => {
          const saleId = soldPendingSaleId;
          setSoldPendingBlockOpen(false);
          setSoldPendingBuyerName(null);
          setSoldPendingSaleId(null);
          // Take user straight to the sale where Livrat can be flipped.
          if (saleId) navigate(`/vanzari/${saleId}`);
          else if (car) navigate(`/masini/${car.id}#vanzari`);
        }}
      />
    </>
  );
};

export default CarDetailsPage;
