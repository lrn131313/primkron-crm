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
import { CarDetailPage } from '@/components/cars/CarDetailPage';
import { CarReserveDialog } from '@/components/cars/CarReserveDialog';
import { IncidentServiceOrderDialog } from '@/components/cars/IncidentServiceOrderDialog';
import { SoldCascadeDialog } from '@/components/cars/SoldCascadeDialog';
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

const CarDetailsPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const queryClient = useQueryClient();
  const { car, isLoading } = useCarById(id);
  const { updateCar, deleteCar, isUpdating, isDeleting } = useCarMutations();
  const { updateReservation, reserveCarRpc, unreserveCarRpc } = useCarReservationMutations();

  // Reserve dialog
  const [isReserveDialogOpen, setIsReserveDialogOpen] = useState(false);
  const [carToReserve, setCarToReserve] = useState<Car | null>(null);

  // Document dialog
  const [isDocumentDialogOpen, setIsDocumentDialogOpen] = useState(false);
  const [documentType, setDocumentType] = useState<ContractType | undefined>(undefined);
  const [documentSalePrice, setDocumentSalePrice] = useState<number | undefined>(undefined);

  // Test drive dialog
  const [isAddTestDriveOpen, setIsAddTestDriveOpen] = useState(false);

  // Delete confirmation
  const [carToDelete, setCarToDelete] = useState<Car | null>(null);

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

  const applyStatusChange = async (carId: string, status: string) => {
    if (car?.status === 'reserved' && status !== 'reserved') {
      await unreserveCarRpc.mutateAsync({
        p_car_id: carId,
        p_new_status: status,
        customer_id: car.sold_to || undefined,
      });
    } else {
      await updateCar({ id: carId, status, ...(status !== 'reserved' ? { sold_to: null } : {}) });
    }
    invalidateActivityLog();
  };

  const handleStatusChange = async (carId: string, status: string) => {
    if (status === 'reserved' && car) {
      setCarToReserve(car);
      setIsReserveDialogOpen(true);
      return;
    }

    // Check if changing FROM sold — needs cascade confirmation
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
      const LABELS: Record<string, string> = {
        available: 'Disponibil',
        reserved: 'Rezervat',
        in_transit: 'Pe drum',
        in_compliance: 'Conformizare',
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
        await supabase
          .from('service_orders')
          .update({ status: 'completed' })
          .eq('id', activeServiceOrderId);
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
    setDocumentType((type as ContractType) || undefined);
    setDocumentSalePrice(car.list_price || undefined);
    setIsDocumentDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!carToDelete) return;
    try {
      await deleteCar(carToDelete.id);
      toast.success('Mașină ștearsă cu succes!');
      navigate('/masini');
    } catch (_err) {
      toast.error('Eroare la ștergerea mașinii');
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
        onDelete={(c) => setCarToDelete(c)}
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

      {isDocumentDialogOpen && (
        <ContractFormDialog
          open={isDocumentDialogOpen}
          onOpenChange={setIsDocumentDialogOpen}
          defaultCarId={car.id}
          defaultDocumentType={documentType}
          defaultSalePrice={documentSalePrice}
        />
      )}

      <TestDriveAddDialog
        open={isAddTestDriveOpen}
        onOpenChange={setIsAddTestDriveOpen}
        carId={car.id}
      />

      <AlertDialog open={!!carToDelete} onOpenChange={(open) => !open && setCarToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge mașina</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să ștergi {carToDelete?.make} {carToDelete?.model} (
              {carToDelete?.year})? Această acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
    </>
  );
};

export default CarDetailsPage;
