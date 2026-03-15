import { Car, Loader2, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  const [selectedCarIds, setSelectedCarIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');

  // Reset selection when dialog opens
  useEffect(() => {
    if (open) {
      setSelectedCarIds(new Set());
      setSearch('');
    }
  }, [open]);

  const toggleCar = (id: string) => {
    setSelectedCarIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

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
    if (selectedCarIds.size === 0 || !customer) return;

    try {
      const ids = Array.from(selectedCarIds);
      for (const carId of ids) {
        if (mode === 'reserve') {
          await updateCar({
            id: carId,
            status: 'reserved',
            sold_to: customer.id,
          });
          await createReservation.mutateAsync({
            car_id: carId,
            customer_id: customer.id,
            reserved_by: profile?.id,
          });
        } else {
          await updateCar({
            id: carId,
            status: 'available',
            sold_to: null,
          });
          await releaseReservation.mutateAsync({
            car_id: carId,
            customer_id: customer.id,
            reason: 'cancelled',
          });
        }
      }

      if (mode === 'reserve') {
        toast.success(
          ids.length === 1
            ? 'Mașina a fost rezervată cu succes!'
            : `${ids.length} mașini au fost rezervate cu succes!`
        );
      } else {
        toast.success(
          ids.length === 1
            ? 'Rezervarea a fost anulată!'
            : `${ids.length} rezervări au fost anulate!`
        );
      }

      setSelectedCarIds(new Set());
      onOpenChange(false);
    } catch (error: any) {
      toast.error(error.message || 'Eroare la actualizarea mașinii');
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
            {mode === 'reserve' ? 'Rezervă Mașini' : 'Anulează Rezervări'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'reserve'
              ? `Selectează mașinile disponibile pentru a le rezerva pentru ${getCustomerName()}.`
              : `Selectează rezervările de anulat pentru ${getCustomerName()}.`}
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
              {availableCars.map((car) => (
                <Label
                  key={car.id}
                  htmlFor={`car-${car.id}`}
                  className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${selectedCarIds.has(car.id) ? 'bg-muted/60' : 'hover:bg-muted/50'}`}
                >
                  <Checkbox
                    id={`car-${car.id}`}
                    checked={selectedCarIds.has(car.id)}
                    onCheckedChange={() => toggleCar(car.id)}
                    className="mt-1"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">
                        {car.make} {car.model}
                      </span>
                      <Badge variant="secondary" className="text-xs">
                        {car.year}
                      </Badge>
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
                </Label>
              ))}
            </div>
          </ScrollArea>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Anulează
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={selectedCarIds.size === 0 || isUpdating}
            variant={mode === 'cancel' ? 'destructive' : 'default'}
          >
            {isUpdating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === 'reserve'
              ? selectedCarIds.size > 1
                ? `Rezervă ${selectedCarIds.size} mașini`
                : 'Rezervă'
              : selectedCarIds.size > 1
                ? `Anulează ${selectedCarIds.size} rezervări`
                : 'Anulează Rezervare'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
