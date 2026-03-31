import { AlertTriangle, ArrowLeft, Car, Check, Loader2, Search, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import type { Car as CarType } from '@/hooks/useCars';
import { useCustomers } from '@/hooks/useCustomers';

interface CarReserveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  car: CarType | null;
  onReserve: (params: {
    carId: string;
    customerId: string | null;
    reservationType: 'temporary' | 'deposit';
    depositAmount: number | null;
  }) => Promise<void>;
  isLoading?: boolean;
}

export function CarReserveDialog({
  open,
  onOpenChange,
  car,
  onReserve,
  isLoading: externalLoading,
}: CarReserveDialogProps) {
  const { customers } = useCustomers();
  const [step, setStep] = useState<'type' | 'customer'>('type');
  const [reservationType, setReservationType] = useState<'temporary' | 'deposit'>('temporary');
  const [depositAmount, setDepositAmount] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState('');
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [showReplaceConfirm, setShowReplaceConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isPending = isSubmitting || externalLoading;

  useEffect(() => {
    if (open) {
      setStep('type');
      setReservationType('temporary');
      setDepositAmount('');
      setSelectedCustomerId(null);
      setSearch('');
      setNotes('');
    }
  }, [open]);

  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const filteredCustomers = search.trim()
    ? customers.filter((c) => {
        const q = normalize(search);
        const name =
          c.customer_type === 'business'
            ? c.company_name || ''
            : `${c.first_name || ''} ${c.last_name || ''}`;
        return (
          normalize(name).includes(q) ||
          normalize(c.email || '').includes(q) ||
          c.phone?.includes(search)
        );
      })
    : customers;

  const isCarAlreadyReserved = car?.status === 'reserved';

  const tryReserve = () => {
    if (!car) return;
    if (isCarAlreadyReserved) {
      setShowReplaceConfirm(true);
      return;
    }
    handleConfirm();
  };

  const handleConfirm = async () => {
    if (!car) return;
    setIsSubmitting(true);
    try {
      const deposit = reservationType === 'deposit' && isValidDeposit ? parsedDeposit : null;
      await onReserve({
        carId: car.id,
        customerId: selectedCustomerId,
        reservationType,
        depositAmount: deposit,
      });
      setShowReplaceConfirm(false);
      onOpenChange(false);
    } catch {
      setShowReplaceConfirm(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Close handler — confirm if user made changes
  const isDirty =
    selectedCustomerId !== null ||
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

  const getCarLabel = () => {
    if (!car) return '';
    return `${car.make} ${car.model} (${car.year}) - #${car.stock_number}`;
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
          step === 'customer' ? (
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
            Rezervă mașină
          </DialogTitle>
          <DialogDescription>
            {step === 'type'
              ? 'Alege tipul de rezervare.'
              : `Selectează un client pentru ${getCarLabel()}.`}
          </DialogDescription>
        </DialogHeader>

        {/* Step 1: Reservation type */}
        {step === 'type' && (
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

            {isCarAlreadyReserved && (
              <p className="flex items-center gap-1 text-xs text-amber-600 -mt-2">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                Mașina are deja o rezervare activă. Rezervarea existentă va fi înlocuită.
              </p>
            )}
          </div>
        )}

        {/* Step 2: Customer selection */}
        {step === 'customer' && (
          <>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Caută client..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-8 text-sm"
              />
            </div>

            {filteredCustomers.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-muted-foreground py-8">
                {search.trim()
                  ? 'Niciun client găsit pentru căutarea ta.'
                  : 'Nu există clienți în baza de date.'}
              </div>
            ) : (
              <div className="max-h-[40vh] overflow-y-auto">
                <div className="divide-y divide-border/40">
                  {/* Option: General reservation (no customer) */}
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCustomerId(
                        selectedCustomerId === null && step === 'customer' ? '__none__' : null
                      )
                    }
                    className={`flex items-center gap-2 px-2 py-2 w-full text-left transition-all rounded-sm ${selectedCustomerId === null ? 'bg-muted/60' : 'hover:bg-muted/40 cursor-pointer'}`}
                  >
                    <Check
                      className={`h-4 w-4 shrink-0 ${selectedCustomerId === null ? 'opacity-100' : 'opacity-0'}`}
                    />
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="text-sm font-medium">Rezervare generală</span>
                      <span className="text-xs text-muted-foreground">Fără client specific</span>
                    </div>
                  </button>
                  {filteredCustomers.map((c) => {
                    const isSelected = selectedCustomerId === c.id;
                    const name =
                      c.customer_type === 'business'
                        ? c.company_name || '—'
                        : `${c.first_name || ''} ${c.last_name || ''}`.trim() || '—';
                    return (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => setSelectedCustomerId(isSelected ? null : c.id)}
                        className={`flex items-center gap-2 px-2 py-2 w-full text-left transition-all rounded-sm ${isSelected ? 'bg-muted/60' : 'hover:bg-muted/40 cursor-pointer'}`}
                      >
                        <Check
                          className={`h-4 w-4 shrink-0 ${isSelected ? 'opacity-100' : 'opacity-0'}`}
                        />
                        <div className="flex flex-col min-w-0 flex-1">
                          <span className="text-sm font-medium truncate">{name}</span>
                          <span className="text-xs text-muted-foreground truncate">
                            {c.phone || c.email || '—'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        <DialogFooter className="pt-3 border-t">
          <Button variant="outline" size="sm" className="h-8" onClick={handleClose}>
            Anulează
          </Button>
          {step === 'type' ? (
            <Button
              size="sm"
              className="h-8"
              disabled={!canProceedFromType}
              onClick={() => setStep('customer')}
            >
              Continuă
            </Button>
          ) : (
            <Button onClick={tryReserve} disabled={isPending} size="sm" className="h-8">
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Rezervă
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
              <span className="font-medium text-foreground">
                {car?.make} {car?.model} ({car?.year})
              </span>{' '}
              are deja o rezervare activă. Rezervarea existentă va fi anulată automat.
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
