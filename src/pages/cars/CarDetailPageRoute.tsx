import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarDetailPage } from '@/components/cars/CarDetailPage';
import { CarReserveDialog } from '@/components/cars/CarReserveDialog';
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
import { useAuth } from '@/hooks/useAuth';
import { useCarReservations } from '@/hooks/useCarReservations';
import { type Car, useCars } from '@/hooks/useCars';
import type { ContractType } from '@/hooks/useContracts';

const CarDetailPageRoute = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const queryClient = useQueryClient();
  const { cars, isLoading, updateCar, deleteCar, isUpdating, isDeleting } = useCars({});
  const { createReservation, releaseReservation, updateReservation } = useCarReservations();

  const car = cars.find((c) => c.id === id) || null;

  // Reserve dialog
  const [isReserveDialogOpen, setIsReserveDialogOpen] = useState(false);
  const [carToReserve, setCarToReserve] = useState<Car | null>(null);

  // Document dialog
  const [isDocumentDialogOpen, setIsDocumentDialogOpen] = useState(false);
  const [documentType, setDocumentType] = useState<ContractType | undefined>(undefined);
  const [documentSalePrice, setDocumentSalePrice] = useState<number | undefined>(undefined);

  // Delete confirmation
  const [carToDelete, setCarToDelete] = useState<Car | null>(null);

  const handleStatusChange = async (carId: string, status: string) => {
    if (status === 'reserved' && car) {
      setCarToReserve(car);
      setIsReserveDialogOpen(true);
      return;
    }
    try {
      // If un-reserving, release the active reservation record too
      if (car?.status === 'reserved' && status !== 'reserved' && car.sold_to) {
        await releaseReservation.mutateAsync({
          car_id: carId,
          customer_id: car.sold_to,
          reason: 'cancelled',
        });
      }
      await updateCar({ id: carId, status, ...(status !== 'reserved' ? { sold_to: null } : {}) });
    } catch (_err) {
      toast.error('Eroare la actualizarea statusului');
    }
  };

  const handleReserve = (car: Car) => {
    setCarToReserve(car);
    setIsReserveDialogOpen(true);
  };

  const invalidateActivityLog = () => {
    queryClient.invalidateQueries({ queryKey: ['car-activity-log'] });
    queryClient.invalidateQueries({ queryKey: ['car-reservations-by-car'] });
  };

  const handleConfirmReserve = async (carId: string, customerId?: string) => {
    try {
      await createReservation.mutateAsync({
        car_id: carId,
        customer_id: customerId || null,
        reserved_by: profile?.id,
      });
      await updateCar({ id: carId, status: 'reserved', sold_to: customerId || null });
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
      navigate('/cars');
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
    return <ErrorCard message="Mașina nu a fost găsită." onRetry={() => navigate('/cars')} />;
  }

  return (
    <>
      <CarDetailPage
        car={car}
        onBack={() => navigate('/cars')}
        onEdit={() => navigate(`/cars/${car.id}/edit`)}
        onDelete={(c) => setCarToDelete(c)}
        onStatusChange={handleStatusChange}
        onUpdateCar={async (data) => {
          const { id, ...rest } = data as { id: string; [k: string]: unknown };
          await updateCar({ id, ...rest });
        }}
        onReserve={handleReserve}
        onCancelReservations={async (items) => {
          for (const item of items) {
            await releaseReservation.mutateAsync({
              car_id: item.car_id,
              customer_id: item.customer_id,
              reason: 'cancelled',
            });
            await updateCar({ id: item.car_id, status: 'available', sold_to: null });
          }
          invalidateActivityLog();
          toast.success(
            items.length === 1 ? 'Rezervare anulată!' : `${items.length} rezervări anulate!`
          );
        }}
        onUpdateReservation={async (resId, customerId) => {
          await updateReservation.mutateAsync({ id: resId, customer_id: customerId });
          if (customerId) {
            await updateCar({ id: car.id, sold_to: customerId });
          } else {
            await updateCar({ id: car.id, sold_to: null });
          }
          invalidateActivityLog();
          toast.success('Rezervare actualizată!');
        }}
        onCreateDocument={handleCreateDocument}
        onAddTestDrive={() => navigate(`/test-drives/new?car_id=${car.id}`)}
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

      {isDocumentDialogOpen && (
        <ContractFormDialog
          open={isDocumentDialogOpen}
          onOpenChange={setIsDocumentDialogOpen}
          defaultCarId={car.id}
          defaultType={documentType}
          defaultSalePrice={documentSalePrice}
        />
      )}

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
    </>
  );
};

export default CarDetailPageRoute;
