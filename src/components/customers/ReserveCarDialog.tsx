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
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCarReservationMutations } from '@/hooks/useCarReservations';
import { useCars } from '@/hooks/useCars';
import type { Customer } from '@/hooks/useCustomers';

interface ReserveCarDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: Customer | null;
  mode: 'reserve' | 'cancel';
}

export function ReserveCarDialog({ open, onOpenChange, customer, mode }: ReserveCarDialogProps) {
  const { cars } = useCars();
  const { reserveCarRpc, unreserveCarRpc } = useCarReservationMutations();
  const [step, setStep] = useState<'type' | 'car'>('type');
  const [reservationType, setReservationType] = useState<'temporary' | 'deposit'>('temporary');
  const [depositAmount, setDepositAmount] = useState<string>('');
  const [selectedCarId, setSelectedCarId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const isPending = reserveCarRpc.isPending || unreserveCarRpc.isPending;

  useEffect(() => {
    if (open) {
      setStep(mode === 'reserve' ? 'type' : 'car');
      setReservationType('temporary');
      setDepositAmount('');
      setSelectedCarId(null);
      setSearch('');
    }
  }, [open, mode, customer?.id]);

  const currentlyReserved = cars.filter(
    (car) => car.status === 'reserved' && car.sold_to === customer?.id
  );

  const baseCars =
    mode === 'reserve'
      ? cars.filter(
          (car) =>
            car.status === 'available' ||
            car.status === 'in_transit' ||
            car.status === 'in_compliance'
        )
      : currentlyReserved;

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
        const rawDeposit = Number(depositAmount);
        const deposit =
          reservationType === 'deposit' && Number.isFinite(rawDeposit) && rawDeposit > 0
            ? rawDeposit
            : null;
        await reserveCarRpc.mutateAsync({
          p_car_id: selectedCarId,
          p_customer_id: customer.id,
          p_reservation_type: reservationType,
          p_deposit_amount: deposit,
        });
        toast.success('Mașina a fost rezervată cu succes!');
      } else {
        await unreserveCarRpc.mutateAsync({
          p_car_id: selectedCarId,
          p_new_status: 'available',
        });
        toast.success('Rezervarea a fost anulată!');
      }

      setSelectedCarId(null);
      onOpenChange(false);
    } catch (error: unknown) {
      const err = error as { code?: string; message?: string; details?: string };
      if (err?.code === '23505') {
        const isCustomerConstraint = err.details?.includes('customer_id');
        toast.error(
          isCustomerConstraint
            ? 'Clientul are deja o rezervare activă. Anulează rezervarea existentă pentru a face una nouă.'
            : 'Mașina are deja o rezervare activă. Anulează rezervarea existentă pentru a face una nouă.'
        );
      } else {
        toast.error(err?.message || 'Eroare la actualizarea mașinii');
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

  const canProceedFromType =
    reservationType === 'temporary' || (reservationType === 'deposit' && Number(depositAmount) > 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Car className="h-5 w-5" />
            {mode === 'reserve' ? 'Rezervă mașină' : 'Anulează rezervare'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'reserve'
              ? step === 'type'
                ? 'Alege tipul de rezervare.'
                : `Selectează o mașină disponibilă pentru ${getCustomerName()}.`
              : `Selectează rezervarea de anulat pentru ${getCustomerName()}.`}
          </DialogDescription>
        </DialogHeader>

        {/* Step 1: Reservation type (only for reserve mode) */}
        {mode === 'reserve' && step === 'type' && (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="text-sm">Tip rezervare</Label>
              <Select
                value={reservationType}
                onValueChange={(v) => setReservationType(v as 'temporary' | 'deposit')}
              >
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="temporary">Temporară (48h)</SelectItem>
                  <SelectItem value="deposit">Cu avans</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {reservationType === 'deposit' && (
              <div className="space-y-2">
                <Label className="text-sm">Sumă avans (EUR)</Label>
                <Input
                  type="number"
                  min={1}
                  step={100}
                  placeholder="ex: 1000"
                  className="h-8 text-sm"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                />
              </div>
            )}

            {currentlyReserved.length > 0 && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
                <p className="font-medium text-amber-800">
                  Clientul are deja{' '}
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
          </div>
        )}

        {/* Step 2: Car selection */}
        {(mode === 'cancel' || step === 'car') && (
          <>
            {baseCars.length > 0 && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Caută marcă, model, VIN..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-8 text-sm"
                />
              </div>
            )}

            {availableCars.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-muted-foreground py-8">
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
          </>
        )}

        <DialogFooter className="pt-3 border-t">
          {mode === 'reserve' && step === 'car' && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 mr-auto"
              onClick={() => setStep('type')}
            >
              Înapoi
            </Button>
          )}
          <Button variant="outline" size="sm" className="h-8" onClick={() => onOpenChange(false)}>
            Anulează
          </Button>
          {mode === 'reserve' && step === 'type' ? (
            <Button
              size="sm"
              className="h-8"
              disabled={!canProceedFromType}
              onClick={() => setStep('car')}
            >
              Continuă
            </Button>
          ) : (
            <Button
              onClick={handleConfirm}
              disabled={!selectedCarId || isPending}
              variant={mode === 'cancel' ? 'destructive' : 'default'}
              size="sm"
              className="h-8"
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mode === 'reserve' ? 'Rezervă' : 'Anulează Rezervare'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
