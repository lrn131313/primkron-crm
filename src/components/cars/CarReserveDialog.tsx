import { useQuery } from '@tanstack/react-query';
import { addHours, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  Banknote,
  Check,
  ChevronsUpDown,
  Clock,
  Loader2,
  User,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useAuth } from '@/hooks/useAuth';
import type { Car } from '@/hooks/useCars';
import { type Customer, useCustomers } from '@/hooks/useCustomers';
import { useWaitlistByCar, useWaitlistMutations } from '@/hooks/useReservationWaitlist';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { cn } from '@/lib/utils';

export interface ReserveParams {
  carId: string;
  customerId: string | null;
  reservationType: 'temporary' | 'deposit';
  depositAmount: number | null;
}

interface CarReserveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  car: Car | null;
  onReserve: (params: ReserveParams) => Promise<void>;
  isLoading?: boolean;
}

type ReserveType = 'general' | 'customer';
type ReservationKind = 'temporary' | 'deposit';

export function CarReserveDialog({
  open,
  onOpenChange,
  car,
  onReserve,
  isLoading = false,
}: CarReserveDialogProps) {
  const { profile } = useAuth();
  const [reserveType, setReserveType] = useState<ReserveType>('general');
  const [reservationKind, setReservationKind] = useState<ReservationKind>('temporary');
  const [depositAmount, setDepositAmount] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearchOpen, setCustomerSearchOpen] = useState(false);
  const [search, setSearch] = useState('');

  const { customers } = useCustomers();
  const { addToWaitlist } = useWaitlistMutations();

  const isAlreadyReserved = car?.status === 'reserved';
  const { waitlist: waitlistEntries } = useWaitlistByCar(
    isAlreadyReserved && car ? car.id : undefined
  );
  const waitlistCount = waitlistEntries.length;

  // Customer IDs to exclude from waitlist picker: active reservation holder + already on waitlist
  const excludedCustomerIds = useMemo(() => {
    const ids = new Set<string>();
    if (car?.sold_to) ids.add(car.sold_to);
    for (const entry of waitlistEntries) {
      if (entry.customer_id) ids.add(entry.customer_id);
    }
    return ids;
  }, [car?.sold_to, waitlistEntries]);

  // Fetch customer IDs that already have an active reservation
  const { data: customersWithReservation = new Set<string>() } = useQuery({
    queryKey: [...queryKeys.carReservations, 'active-customer-ids'],
    queryFn: async () => {
      const { data } = await supabase
        .from('car_reservations')
        .select('customer_id')
        .is('released_at', null)
        .not('customer_id', 'is', null);
      const ids = new Set<string>();
      for (const row of data || []) {
        if (row.customer_id) ids.add(row.customer_id);
      }
      return ids;
    },
    enabled: open,
  });

  // Filter customers based on search (diacritic-insensitive)
  const filteredCustomers = useMemo(() => {
    if (!search) return customers;
    const normalize = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const term = normalize(search);
    return customers.filter((customer) => {
      const name =
        customer.customer_type === 'business'
          ? customer.company_name || ''
          : `${customer.first_name || ''} ${customer.last_name || ''}`;
      return (
        normalize(name).includes(term) ||
        normalize(customer.email || '').includes(term) ||
        customer.phone?.includes(search)
      );
    });
  }, [customers, search]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const getCustomerDisplayName = (customer: Customer) => {
    if (customer.customer_type === 'business') {
      return customer.company_name || 'Firmă';
    }
    return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Client';
  };

  const handleConfirm = async () => {
    if (!car) return;

    try {
      const customerId = reserveType === 'customer' ? selectedCustomerId || null : null;
      const parsedDeposit =
        reservationKind === 'deposit' && depositAmount
          ? Number.parseFloat(depositAmount)
          : null;

      await onReserve({
        carId: car.id,
        customerId,
        reservationType: reservationKind,
        depositAmount: parsedDeposit,
      });

      if (reserveType === 'customer' && selectedCustomer) {
        toast.success(`Mașină rezervată pentru ${getCustomerDisplayName(selectedCustomer)}`);
      } else {
        toast.success('Mașină rezervată cu succes!');
      }

      // Reset state
      setReserveType('general');
      setReservationKind('temporary');
      setDepositAmount('');
      setSelectedCustomerId('');
      setSearch('');
      onOpenChange(false);
    } catch (_error) {
      toast.error('Eroare la rezervarea mașinii');
    }
  };

  const handleAddToWaitlist = () => {
    if (!car || !selectedCustomerId) return;
    addToWaitlist.mutate(
      {
        car_id: car.id,
        customer_id: selectedCustomerId,
      },
      {
        onSuccess: () => {
          setReserveType('general');
          setReservationKind('temporary');
          setDepositAmount('');
          setSelectedCustomerId('');
          setSearch('');
          onOpenChange(false);
        },
      }
    );
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      // Reset state when closing
      setReserveType('general');
      setReservationKind('temporary');
      setDepositAmount('');
      setSelectedCustomerId('');
      setSearch('');
    }
    onOpenChange(open);
  };

  const selectedCustomerHasReservation =
    reserveType === 'customer' &&
    selectedCustomerId &&
    customersWithReservation.has(selectedCustomerId);

  const depositValid =
    reservationKind !== 'deposit' ||
    (depositAmount !== '' && Number.parseFloat(depositAmount) > 0);

  const canConfirm =
    !isAlreadyReserved &&
    (reserveType === 'general' || (reserveType === 'customer' && selectedCustomerId)) &&
    !selectedCustomerHasReservation &&
    depositValid;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isAlreadyReserved ? 'Mașină deja rezervată' : 'Rezervă Mașină'}
          </DialogTitle>
          <DialogDescription>
            {car && `${car.make} ${car.model} (${car.year}) - #${car.stock_number}`}
          </DialogDescription>
        </DialogHeader>

        {isAlreadyReserved ? (
          <>
            <div className="space-y-4 py-4">
              <div className="flex items-start gap-3 p-3 rounded-md border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/50">
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium">Mașina este deja rezervată.</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {waitlistCount > 0
                      ? `${waitlistCount} ${waitlistCount === 1 ? 'persoană' : 'persoane'} pe lista de așteptare.`
                      : 'Nimeni pe lista de așteptare momentan.'}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Poți adăuga un client pe lista de așteptare. Acesta va fi notificat când mașina
                    devine disponibilă.
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <Label>Selectează clientul pentru lista de așteptare</Label>
                <Popover open={customerSearchOpen} onOpenChange={setCustomerSearchOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={customerSearchOpen}
                      className="w-full justify-between font-normal"
                    >
                      {selectedCustomer
                        ? getCustomerDisplayName(selectedCustomer)
                        : 'Caută client...'}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command shouldFilter={false}>
                      <CommandInput
                        placeholder="Caută după nume, email, telefon..."
                        value={search}
                        onValueChange={setSearch}
                      />
                      <CommandList>
                        <CommandEmpty>Nu s-a găsit niciun client.</CommandEmpty>
                        <CommandGroup>
                          {filteredCustomers
                            .filter((c) => !excludedCustomerIds.has(c.id))
                            .map((customer) => {
                              return (
                                <CommandItem
                                  key={customer.id}
                                  value={customer.id}
                                  onSelect={() => {
                                    setSelectedCustomerId(customer.id);
                                    setCustomerSearchOpen(false);
                                    setSearch('');
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      'mr-2 h-4 w-4',
                                      selectedCustomerId === customer.id
                                        ? 'opacity-100'
                                        : 'opacity-0'
                                    )}
                                  />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-medium truncate">
                                        {getCustomerDisplayName(customer)}
                                      </span>
                                    </div>
                                    <div className="text-xs text-muted-foreground truncate">
                                      {customer.phone}
                                      {customer.email && ` • ${customer.email}`}
                                    </div>
                                  </div>
                                </CommandItem>
                              );
                            })}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                Anulează
              </Button>
              <Button
                onClick={handleAddToWaitlist}
                disabled={!selectedCustomerId || addToWaitlist.isPending}
              >
                {addToWaitlist.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Adaugă pe lista de așteptare
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="space-y-4 py-4">
              <RadioGroup
                value={reserveType}
                onValueChange={(value) => setReserveType(value as ReserveType)}
                className="space-y-3"
              >
                <Label
                  htmlFor="general"
                  className="flex items-start gap-3 p-3 rounded-md border cursor-pointer hover:bg-muted/50 transition-colors [&:has(:checked)]:border-primary [&:has(:checked)]:bg-primary/5"
                >
                  <RadioGroupItem value="general" id="general" className="mt-0.5" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">Rezervare generală</span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      Marchează mașina ca rezervată fără a specifica un client
                    </p>
                  </div>
                </Label>

                <Label
                  htmlFor="customer"
                  className="flex items-start gap-3 p-3 rounded-md border cursor-pointer hover:bg-muted/50 transition-colors [&:has(:checked)]:border-primary [&:has(:checked)]:bg-primary/5"
                >
                  <RadioGroupItem value="customer" id="customer" className="mt-0.5" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">Rezervare pentru client</span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      Rezervă mașina pentru un client specific din baza de date
                    </p>
                  </div>
                </Label>
              </RadioGroup>

              {/* Customer selector - shown only when "customer" is selected */}
              {reserveType === 'customer' && (
                <div className="space-y-2 pt-2">
                  <Label>Selectează clientul</Label>
                  <Popover open={customerSearchOpen} onOpenChange={setCustomerSearchOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={customerSearchOpen}
                        className="w-full justify-between font-normal"
                      >
                        {selectedCustomer
                          ? getCustomerDisplayName(selectedCustomer)
                          : 'Caută client...'}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                      <Command shouldFilter={false}>
                        <CommandInput
                          placeholder="Caută după nume, email, telefon..."
                          value={search}
                          onValueChange={setSearch}
                        />
                        <CommandList>
                          <CommandEmpty>Nu s-a găsit niciun client.</CommandEmpty>
                          <CommandGroup>
                            {filteredCustomers
                              .filter((c) => !excludedCustomerIds.has(c.id))
                              .map((customer) => {
                                const hasActiveRes = customersWithReservation.has(customer.id);
                                return (
                                  <CommandItem
                                    key={customer.id}
                                    value={customer.id}
                                    disabled={hasActiveRes}
                                    onSelect={() => {
                                      if (hasActiveRes) return;
                                      setSelectedCustomerId(customer.id);
                                      setCustomerSearchOpen(false);
                                      setSearch('');
                                    }}
                                    className={hasActiveRes ? 'opacity-50' : ''}
                                  >
                                    <Check
                                      className={cn(
                                        'mr-2 h-4 w-4',
                                        selectedCustomerId === customer.id
                                          ? 'opacity-100'
                                          : 'opacity-0'
                                      )}
                                    />
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="font-medium truncate">
                                          {getCustomerDisplayName(customer)}
                                        </span>
                                        {hasActiveRes && (
                                          <Badge
                                            variant="outline"
                                            className="text-[10px] px-1.5 py-0 h-4 border-amber-300 text-amber-600 shrink-0"
                                          >
                                            Are rezervare activă
                                          </Badge>
                                        )}
                                      </div>
                                      <div className="text-xs text-muted-foreground truncate">
                                        {customer.phone}
                                        {customer.email && ` • ${customer.email}`}
                                      </div>
                                    </div>
                                  </CommandItem>
                                );
                              })}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>
              )}

              {/* Reservation kind: temporary (48h) vs deposit */}
              <div className="space-y-2 pt-2">
                <Label className="text-sm font-medium">Tip rezervare</Label>
                <RadioGroup
                  value={reservationKind}
                  onValueChange={(value) => setReservationKind(value as ReservationKind)}
                  className="space-y-2"
                >
                  <Label
                    htmlFor="kind-temporary"
                    className="flex items-start gap-3 p-3 rounded-md border cursor-pointer hover:bg-muted/50 transition-colors [&:has(:checked)]:border-primary [&:has(:checked)]:bg-primary/5"
                  >
                    <RadioGroupItem value="temporary" id="kind-temporary" className="mt-0.5" />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">Temporară (48h)</span>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">
                        Expiră automat după 48 de ore
                      </p>
                    </div>
                  </Label>

                  <Label
                    htmlFor="kind-deposit"
                    className="flex items-start gap-3 p-3 rounded-md border cursor-pointer hover:bg-muted/50 transition-colors [&:has(:checked)]:border-primary [&:has(:checked)]:bg-primary/5"
                  >
                    <RadioGroupItem value="deposit" id="kind-deposit" className="mt-0.5" />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Banknote className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">Cu avans</span>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">
                        Rezervare permanentă cu avans depus
                      </p>
                    </div>
                  </Label>
                </RadioGroup>
              </div>

              {/* Deposit amount input */}
              {reservationKind === 'deposit' && (
                <div className="space-y-2">
                  <Label htmlFor="deposit-amount">Suma avans (RON)</Label>
                  <Input
                    id="deposit-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="ex: 500"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                  />
                </div>
              )}

              {/* Expiration info */}
              {reservationKind === 'temporary' && (
                <div className="flex items-start gap-2 p-3 rounded-md border border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/50">
                  <Clock className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <p className="text-sm text-blue-700 dark:text-blue-300">
                    Rezervarea va expira automat pe{' '}
                    <strong>
                      {format(addHours(new Date(), 48), 'dd MMM yyyy, HH:mm', { locale: ro })}
                    </strong>
                  </p>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                Anulează
              </Button>
              <Button onClick={handleConfirm} disabled={!canConfirm || isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Rezervă
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
