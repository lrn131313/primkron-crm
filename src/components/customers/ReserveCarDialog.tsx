import { AlertTriangle, ArrowLeft, Car, Check, Loader2, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCarReservationMutations } from '@/hooks/useCarReservations';
import { useCarSearch } from '@/hooks/useCars';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import type { Customer } from '@/hooks/useCustomers';

interface ReserveCarDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: Customer | null;
  mode: 'reserve' | 'cancel';
}

export function ReserveCarDialog({ open, onOpenChange, customer, mode }: ReserveCarDialogProps) {
  const { reserveCarRpc, unreserveCarRpc } = useCarReservationMutations();
  const [step, setStep] = useState<'type' | 'car'>('type');
  const [reservationType, setReservationType] = useState<'temporary' | 'deposit'>('temporary');
  const [depositAmount, setDepositAmount] = useState<string>('');
  const [selectedCarId, setSelectedCarId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState('');
  const [showReplaceConfirm, setShowReplaceConfirm] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const isPending = reserveCarRpc.isPending || unreserveCarRpc.isPending;

  useEffect(() => {
    if (open) {
      setStep(mode === 'reserve' ? 'type' : 'car');
      setReservationType('temporary');
      setDepositAmount('');
      setSelectedCarId(null);
      setSearch('');
      setNotes('');
    }
  }, [open, mode, customer?.id]);

  const debouncedSearch = useDebouncedValue(search, 300);
  const onCarStep = (mode === 'cancel' || step === 'car') && open;

  // Reserve mode — selectable cars (available + in_transit + in_compliance)
  const { data: selectableCars = [], isLoading: selectableLoading } = useCarSearch(
    debouncedSearch,
    {
      enabled: onCarStep && mode === 'reserve',
      statuses: ['available', 'in_transit', 'in_compliance'],
    }
  );

  // Reserve mode — reserved cars held by OTHER customers (shown disabled)
  const { data: reservedByOthersRaw = [], isLoading: reservedLoading } = useCarSearch(
    debouncedSearch,
    {
      enabled: onCarStep && mode === 'reserve',
      statuses: ['reserved'],
      withReservedCustomer: true,
    }
  );
  const reservedByOthers = useMemo(
    () => reservedByOthersRaw.filter((car) => car.sold_to !== customer?.id),
    [reservedByOthersRaw, customer?.id]
  );

  // Cancel mode — current customer's own reservations
  const { data: cancelCandidates = [], isLoading: cancelLoading } = useCarSearch(
    debouncedSearch,
    {
      enabled: onCarStep && mode === 'cancel' && !!customer?.id,
      statuses: ['reserved'],
      soldTo: customer?.id,
    }
  );

  // Always need the customer's active reservations for the "replace warning"
  // (independent of search term). Cheap — `enabled` only when reserve mode open.
  const { data: currentlyReserved = [] } = useCarSearch('', {
    enabled: onCarStep && mode === 'reserve' && !!customer?.id,
    statuses: ['reserved'],
    soldTo: customer?.id,
  });

  const availableCars =
    mode === 'reserve' ? [...selectableCars, ...reservedByOthers] : cancelCandidates;
  const isSearching =
    mode === 'reserve' ? selectableLoading || reservedLoading : cancelLoading;

  // Check if replacing an existing reservation is needed
  const tryReserve = () => {
    if (!selectedCarId || !customer) return;
    if (mode === 'reserve' && currentlyReserved.length > 0) {
      setShowReplaceConfirm(true);
      return;
    }
    handleConfirm();
  };

  const handleConfirm = async () => {
    if (!selectedCarId || !customer) return;

    try {
      if (mode === 'reserve') {
        const deposit = reservationType === 'deposit' && isValidDeposit ? parsedDeposit : null;
        await reserveCarRpc.mutateAsync({
          p_car_id: selectedCarId,
          p_customer_id: customer.id,
          p_reservation_type: reservationType,
          p_deposit_amount: deposit,
          p_notes: notes.trim() || null,
        });
        toast.success('Mașina a fost rezervată cu succes!');
      } else {
        await unreserveCarRpc.mutateAsync({
          p_car_id: selectedCarId,
          p_new_status: 'available',
          customer_id: customer?.id,
        });
        toast.success('Rezervarea a fost anulată!');
      }

      setShowReplaceConfirm(false);
      setSelectedCarId(null);
      onOpenChange(false);
    } catch (error: unknown) {
      setShowReplaceConfirm(false);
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

  // Close handler — confirm if user made changes
  const isDirty =
    selectedCarId !== null ||
    notes.trim() !== '' ||
    reservationType !== 'temporary' ||
    (reservationType === 'deposit' && depositAmount !== '');
  const handleClose = () => {
    if (isDirty) {
      setShowCloseConfirm(true);
    } else {
      onOpenChange(false);
    }
  };
  const confirmClose = () => {
    setShowCloseConfirm(false);
    onOpenChange(false);
  };

  const getCustomerName = () => {
    if (!customer) return '';
    if (customer.customer_type === 'business') {
      return customer.company_name || 'Firmă';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Client';
  };

  const parsedDeposit = Number(depositAmount);
  const isValidDeposit = Number.isFinite(parsedDeposit) && parsedDeposit > 0;
  const canProceedFromType =
    reservationType === 'temporary' || (reservationType === 'deposit' && isValidDeposit);

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) handleClose();
        else onOpenChange(v);
      }}
    >
      <DialogContent
        className="max-w-lg max-h-[90vh] flex flex-col"
        backButton={
          mode === 'reserve' && step === 'car' ? (
            <button
              type="button"
              onClick={() => setStep('type')}
              className="rounded-sm opacity-70 transition-opacity hover:opacity-100"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="sr-only">Înapoi</span>
            </button>
          ) : undefined
        }
      >
        <DialogHeader>
          <DialogTitle className="flex items-center justify-center gap-2 text-base">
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
          <div className="space-y-4">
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
                <Label className="text-sm">Sumă avans (RON)</Label>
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

            <div className="space-y-2">
              <Label className="text-sm">Note interne</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Note despre rezervare (opțional)"
                rows={3}
                className="text-sm"
              />
            </div>

            {currentlyReserved.length > 0 && (
              <p className="flex items-center gap-1 text-xs text-amber-600 -mt-2">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                Clientul are deja o rezervare:{' '}
                {currentlyReserved
                  .map((car) => `${car.make} ${car.model} (${car.year})`)
                  .join(', ')}
              </p>
            )}
          </div>
        )}

        {/* Step 2: Car selection */}
        {(mode === 'cancel' || step === 'car') && (
          <>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Caută marcă, model, VIN..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-8 text-sm"
              />
            </div>

            {isSearching && availableCars.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-muted-foreground py-8">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            ) : availableCars.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-muted-foreground py-8">
                {search.trim()
                  ? 'Nicio mașină găsită pentru căutarea ta.'
                  : mode === 'reserve'
                    ? 'Nu există mașini disponibile pentru rezervare.'
                    : 'Acest client nu are mașini rezervate.'}
              </div>
            ) : (
              <div className="max-h-[40vh] overflow-y-auto rounded-md border border-border">
                <div className="divide-y divide-border/40">
                  {availableCars.map((car) => {
                    const isSelected = selectedCarId === car.id;
                    const isReservedByOther =
                      mode === 'reserve' &&
                      car.status === 'reserved' &&
                      car.sold_to !== customer?.id;
                    return (
                      <button
                        type="button"
                        key={car.id}
                        disabled={isReservedByOther}
                        onClick={() => {
                          if (!isReservedByOther) setSelectedCarId(isSelected ? null : car.id);
                        }}
                        className={`flex items-center gap-2 px-2 py-2 w-full text-left transition-all rounded-sm ${isReservedByOther ? 'opacity-40 cursor-not-allowed' : isSelected ? 'bg-muted/60' : 'hover:bg-muted/40 cursor-pointer'}`}
                      >
                        <Check
                          className={`h-4 w-4 shrink-0 ${isSelected ? 'opacity-100' : 'opacity-0'}`}
                        />
                        <div className="flex flex-col min-w-0 flex-1">
                          <span className="text-sm font-medium truncate">
                            {car.make} {car.model} ({car.year})
                          </span>
                          <span className="text-xs text-muted-foreground truncate">
                            {car.vin || car.stock_number}
                          </span>
                        </div>
                        {isReservedByOther && (
                          <div className="ml-auto flex items-center gap-1.5 shrink-0">
                            {car.reserved_customer && (
                              <span className="text-xs text-muted-foreground truncate max-w-[120px]">
                                {car.reserved_customer.company_name ||
                                  `${car.reserved_customer.first_name || ''} ${car.reserved_customer.last_name || ''}`.trim()}
                              </span>
                            )}
                            <span className="text-xs text-orange-600 border border-orange-200 bg-orange-50 dark:bg-orange-950 dark:border-orange-800 rounded px-1.5 py-0">
                              Rezervat
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        <DialogFooter className="pt-1">
          <Button variant="outline" size="sm" className="h-8" onClick={handleClose}>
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
              onClick={tryReserve}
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

      {/* Confirm replace existing reservation */}
      <AlertDialog open={showReplaceConfirm} onOpenChange={setShowReplaceConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Înlocuiești rezervarea existentă?</AlertDialogTitle>
            <AlertDialogDescription>
              {getCustomerName()} are deja o rezervare activă pe{' '}
              <span className="font-medium text-foreground">
                {currentlyReserved.map((c) => `${c.make} ${c.model} (${c.year})`).join(', ')}
              </span>
              . Rezervarea existentă va fi anulată automat.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Renunță</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                handleConfirm();
              }}
            >
              Înlocuiește rezervarea
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm close with unsaved changes */}
      <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Închizi formularul?</AlertDialogTitle>
            <AlertDialogDescription>
              Datele introduse nu au fost salvate și vor fi pierdute.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                confirmClose();
              }}
            >
              Închide fără salvare
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
