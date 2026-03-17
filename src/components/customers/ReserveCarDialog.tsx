import { Car, Check, Loader2, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuth } from '@/hooks/useAuth';
import { useCarReservations } from '@/hooks/useCarReservations';
import { useCars } from '@/hooks/useCars';
import type { Customer } from '@/hooks/useCustomers';

interface ReserveCarDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: Customer | null;
  mode: 'reserve' | 'cancel';
}

export function ReserveCarDialog({ open, onOpenChange, customer, mode }: ReserveCarDialogProps) {
  const { cars, updateCar, isUpdating } = useCars();
  const { createReservation, releaseReservation } = useCarReservations(customer?.id);
  const { profile } = useAuth();
  const [selectedCarId, setSelectedCarId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Reset selection when dialog opens
  useEffect(() => {
    if (open) {
      setSelectedCarId(null);
      setSearch('');
    }
  }, [open]);

  const currentlyReserved = cars.filter(
    (car) => car.status === 'reserved' && car.sold_to === customer?.id
  );

  const baseCars =
    mode === 'reserve' ? cars.filter((car) => car.status === 'available') : currentlyReserved;

  const availableCars = search.trim()
    ? baseCars.filter((car) => {
        const normalize = (s: string) =>
          s
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
        const q = normalize(search);
        return normalize(
          `${car.make} ${car.model} ${car.year} ${car.stock_number} ${car.vin || ''}`
        ).includes(q);
      })
    : baseCars;

  const handleConfirm = async () => {
    if (!selectedCarId || !customer) return;

    try {
      if (mode === 'reserve') {
        await createReservation.mutateAsync({
          car_id: selectedCarId,
          customer_id: customer.id,
          reserved_by: profile?.id,
        });
        await updateCar({
          id: selectedCarId,
          status: 'reserved',
          sold_to: customer.id,
        });
        toast.success('Mașina a fost rezervată cu succes!');
      } else {
        await updateCar({
          id: selectedCarId,
          status: 'available',
          sold_to: null,
        });
        await releaseReservation.mutateAsync({
          car_id: selectedCarId,
          customer_id: customer.id,
          reason: 'cancelled',
        });
        toast.success('Rezervarea a fost anulată!');
      }

      setSelectedCarId(null);
      onOpenChange(false);
    } catch (error: any) {
      if (error?.code === '23505') {
        toast.error(
          'Mașina are deja o rezervare activă. Anulează rezervarea existentă pentru a face una nouă.'
        );
      } else {
        toast.error(error.message || 'Eroare la actualizarea mașinii');
      }
    }
  };

  const getCustomerName = () => {
    if (!customer) return '';
    if (customer.customer_type === 'business') {
      return customer.company_name || 'Firmă';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Client';
  };

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('ro-RO', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
    }).format(price);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[70vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Car className="h-5 w-5" />
            {mode === 'reserve' ? 'Rezervă Mașină' : 'Anulează Rezervare'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'reserve'
              ? `Selectează o mașină disponibilă pentru a o rezerva pentru ${getCustomerName()}.`
              : `Selectează rezervarea de anulat pentru ${getCustomerName()}.`}
          </DialogDescription>
        </DialogHeader>

        {mode === 'reserve' && currentlyReserved.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
            <p className="font-medium text-amber-800">
              Acest client are deja{' '}
              {currentlyReserved.length === 1
                ? 'o mașină rezervată'
                : `${currentlyReserved.length} mașini rezervate`}
              :
            </p>
            <ul className="mt-1 space-y-0.5 text-amber-700">
              {currentlyReserved.map((car) => (
                <li key={car.id}>
                  • {car.make} {car.model} ({car.year}) — #{car.stock_number}
                </li>
              ))}
            </ul>
          </div>
        )}

        {baseCars.length > 0 && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Caută marcă, model, VIN..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        )}

        {availableCars.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            {search.trim()
              ? 'Nicio mașină găsită pentru căutarea ta.'
              : mode === 'reserve'
                ? 'Nu există mașini disponibile pentru rezervare.'
                : 'Acest client nu are mașini rezervate.'}
          </div>
        ) : (
          <ScrollArea className="flex-1 pr-4">
            <div className="space-y-2">
              {availableCars.map((car) => {
                const isSelected = selectedCarId === car.id;
                const isReservedByCustomer =
                  mode === 'reserve' && car.status === 'reserved' && car.sold_to === customer?.id;
                return (
                  <button
                    type="button"
                    key={car.id}
                    onClick={() => setSelectedCarId(isSelected ? null : car.id)}
                    className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors w-full text-left ${isSelected ? 'bg-muted/60 border-primary' : 'hover:bg-muted/50'}`}
                  >
                    <div
                      className={`mt-1 h-4 w-4 shrink-0 rounded-full border flex items-center justify-center ${isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40'}`}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium">
                          {car.make} {car.model}
                        </span>
                        <Badge variant="secondary" className="text-xs">
                          {car.year}
                        </Badge>
                        {isReservedByCustomer && (
                          <Badge
                            variant="outline"
                            className="text-xs text-amber-600 border-amber-300"
                          >
                            Deja rezervată
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                        <span>#{car.stock_number}</span>
                        {car.vin && (
                          <>
                            <span>•</span>
                            <span className="truncate">{car.vin}</span>
                          </>
                        )}
                      </div>
                      {car.list_price > 0 && (
                        <p className="text-sm font-medium text-primary mt-1">
                          {formatPrice(car.list_price)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Anulează
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!selectedCarId || isUpdating}
            variant={mode === 'cancel' ? 'destructive' : 'default'}
          >
            {isUpdating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === 'reserve' ? 'Rezervă' : 'Anulează Rezervare'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
