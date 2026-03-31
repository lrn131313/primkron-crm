import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  ExternalLink,
  Lock,
  Loader2,
  Pencil,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CustomerTypeBadge } from '@/components/customers/CustomerTypeBadge';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useCarReservationsByCar } from '@/hooks/useCarReservations';
import type { Car } from '@/hooks/useCars';
import { useCustomers } from '@/hooks/useCustomers';
import { useWaitlistByCar, useWaitlistMutations } from '@/hooks/useReservationWaitlist';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { cn, safeFormatDate } from '@/lib/utils';

interface CarReservationsTabProps {
  car: Car;
  onCancelReservations?: (items: { car_id: string; customer_id: string | null }[]) => Promise<void>;
  onUpdateReservation?: (reservationId: string, customerId: string | null) => Promise<void>;
  onReserve?: () => void;
}

function normalize(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function CarReservationsTab({
  car,
  onCancelReservations,
  onUpdateReservation,
  onReserve,
}: CarReservationsTabProps) {
  const { profile } = useAuth();
  const { customers } = useCustomers();

  // Car reservations
  const {
    reservations: allCarReservations,
    activeReservations: activeCarReservations,
    pastReservations: pastCarReservations,
    isLoading: reservationsLoading,
  } = useCarReservationsByCar(car.id);

  // Reservation state
  const [selectedCancelResIds, setSelectedCancelResIds] = useState<Set<string>>(new Set());
  const [cancelConfirmResId, setCancelConfirmResId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [viewingReservation, setViewingReservation] = useState<
    (typeof allCarReservations)[0] | null
  >(null);
  const [isEditingReservation, setIsEditingReservation] = useState(false);
  const [editReserveType, setEditReserveType] = useState<'general' | 'customer'>('general');
  const [editCustomerId, setEditCustomerId] = useState<string | null>(null);
  const [editCustomerSearchOpen, setEditCustomerSearchOpen] = useState(false);
  const [editCustomerSearch, setEditCustomerSearch] = useState('');
  const [isSavingReservation, setIsSavingReservation] = useState(false);

  // Waitlist state
  const [showWaitlistCustomerPicker, setShowWaitlistCustomerPicker] = useState(false);
  const [waitlistCustomerSearch, setWaitlistCustomerSearch] = useState('');
  const [waitlistCustomerSearchOpen, setWaitlistCustomerSearchOpen] = useState(false);
  const [waitlistSelectedCustomerId, setWaitlistSelectedCustomerId] = useState<string>('');

  // Customers with active reservations (any car)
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
  });

  // Waitlist
  const { waitlist, isLoading: waitlistLoading } = useWaitlistByCar(car.id);
  const { addToWaitlist, removeFromWaitlist, promoteFromWaitlist } = useWaitlistMutations();

  const filteredWaitlistCustomers = useMemo(() => {
    if (!waitlistCustomerSearch) return customers;
    const term = normalize(waitlistCustomerSearch);
    return customers.filter((customer) => {
      const name =
        customer.customer_type === 'business'
          ? customer.company_name || ''
          : `${customer.first_name || ''} ${customer.last_name || ''}`;
      return (
        normalize(name).includes(term) ||
        normalize(customer.email || '').includes(term) ||
        customer.phone?.includes(waitlistCustomerSearch)
      );
    });
  }, [customers, waitlistCustomerSearch]);

  const filteredEditCustomers = useMemo(() => {
    if (!editCustomerSearch) return customers;
    const term = normalize(editCustomerSearch);
    return customers.filter((c) => {
      const name =
        c.customer_type === 'business'
          ? c.company_name || ''
          : `${c.first_name || ''} ${c.last_name || ''}`;
      return (
        normalize(name).includes(term) ||
        normalize(c.email || '').includes(term) ||
        c.phone?.includes(editCustomerSearch)
      );
    });
  }, [customers, editCustomerSearch]);

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 overflow-auto">
        {/* Active Reservations -- left */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="shrink-0 space-y-2 mb-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-primary" />
                Rezervari Active
              </h3>
              {onReserve && (
                <Button size="sm" variant="outline" onClick={onReserve}>
                  <Plus className="h-4 w-4 sm:mr-1" />
                  <span className="hidden sm:inline">Rezerva masina</span>
                </Button>
              )}
            </div>
            {selectedCancelResIds.size > 0 && onCancelReservations && (
              <Button
                size="sm"
                variant="destructive"
                disabled={isCancelling}
                onClick={async () => {
                  if (!window.confirm(`Anulezi ${selectedCancelResIds.size} rezervari?`)) return;
                  setIsCancelling(true);
                  try {
                    const toCancel = activeCarReservations
                      .filter((r) => selectedCancelResIds.has(r.id))
                      .map((r) => ({ car_id: r.car_id, customer_id: r.customer_id }));
                    await onCancelReservations(toCancel);
                    setSelectedCancelResIds(new Set());
                  } finally {
                    setIsCancelling(false);
                  }
                }}
              >
                {isCancelling && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                Anuleaza {selectedCancelResIds.size}
              </Button>
            )}
          </div>
          <div className="flex-1 overflow-auto">
            {reservationsLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : activeCarReservations.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Nicio rezervare activa
              </p>
            ) : (
              <div className="space-y-3">
                {activeCarReservations.length > 1 && (
                  <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer px-1">
                    <Checkbox
                      checked={selectedCancelResIds.size === activeCarReservations.length}
                      onCheckedChange={(checked) => {
                        setSelectedCancelResIds(
                          checked ? new Set(activeCarReservations.map((r) => r.id)) : new Set()
                        );
                      }}
                    />
                    Selecteaza toate
                  </label>
                )}
                {activeCarReservations.map((res) => {
                  const clientName = res.customer
                    ? res.customer.customer_type === 'business'
                      ? res.customer.company_name || 'Firma'
                      : `${res.customer.first_name || ''} ${res.customer.last_name || ''}`.trim() ||
                        'Client'
                    : null;

                  // Compute time remaining for temporary reservations
                  const expiresAt = res.expires_at ? new Date(res.expires_at) : null;
                  const now = new Date();
                  const hoursLeft = expiresAt
                    ? Math.max(0, Math.round((expiresAt.getTime() - now.getTime()) / 3600000))
                    : null;

                  return (
                    <div
                      key={res.id}
                      className={`flex items-center gap-3 rounded-md border border-border/60 bg-background p-3 transition-colors cursor-pointer ${selectedCancelResIds.has(res.id) ? 'bg-muted/60' : 'hover:bg-muted/50'}`}
                      onClick={() => {
                        setViewingReservation(res);
                        setIsEditingReservation(false);
                        setEditCustomerId(res.customer_id || null);
                      }}
                    >
                      <Checkbox
                        checked={selectedCancelResIds.has(res.id)}
                        onCheckedChange={() => {
                          setSelectedCancelResIds((prev) => {
                            const next = new Set(prev);
                            next.has(res.id) ? next.delete(res.id) : next.add(res.id);
                            return next;
                          });
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium">
                            {clientName ? `Rezervare: ${clientName}` : 'Rezervare generala'}
                          </span>
                          {res.reservation_type === 'temporary' && hoursLeft !== null && (
                            <Badge
                              variant="outline"
                              className={cn(
                                'text-[10px] px-1.5 py-0 h-4 shrink-0',
                                hoursLeft <= 6
                                  ? 'border-red-300 text-red-600'
                                  : hoursLeft <= 24
                                    ? 'border-amber-300 text-amber-600'
                                    : 'border-blue-300 text-blue-600'
                              )}
                            >
                              {hoursLeft === 0 ? 'Expira curand' : `Expira in ${hoursLeft}h`}
                            </Badge>
                          )}
                          {res.reservation_type === 'deposit' && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 h-4 border-green-300 text-green-600 shrink-0"
                            >
                              Cu avans
                              {res.deposit_amount
                                ? ` (${new Intl.NumberFormat('ro-RO').format(res.deposit_amount)} RON)`
                                : ''}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                          {res.reserved_at && (
                            <span>Rezervat: {safeFormatDate(res.reserved_at, 'dd MMM yyyy')}</span>
                          )}
                        </div>
                      </div>
                      {onUpdateReservation && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-muted-foreground"
                          title="Editeaza rezervarea"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewingReservation(res);
                            setIsEditingReservation(true);
                            setEditReserveType(res.customer_id ? 'customer' : 'general');
                            setEditCustomerId(res.customer_id || null);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {onCancelReservations && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                          title="Anuleaza rezervarea"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCancelConfirmResId(res.id);
                          }}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Past Reservations -- right */}
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 flex-1 flex flex-col min-h-0 overflow-hidden">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-4 shrink-0">
            <Lock className="h-4 w-4 text-primary" />
            Istoric Rezervari
          </h3>
          <div className="flex-1 overflow-auto">
            {reservationsLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : pastCarReservations.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Nicio rezervare anterioara
              </p>
            ) : (
              <div className="space-y-3">
                {pastCarReservations.map((res) => {
                  const clientName = res.customer
                    ? res.customer.customer_type === 'business'
                      ? res.customer.company_name || 'Firma'
                      : `${res.customer.first_name || ''} ${res.customer.last_name || ''}`.trim() ||
                        'Client'
                    : null;

                  const releaseLabel =
                    res.release_reason === 'expired'
                      ? 'Expirata'
                      : res.release_reason === 'sold'
                        ? 'Vandut'
                        : res.release_reason === 'replaced'
                          ? 'Inlocuita'
                          : 'Anulata';

                  return (
                    <div
                      key={res.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-background p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                      onClick={() => {
                        setViewingReservation(res);
                        setIsEditingReservation(false);
                        setEditCustomerId(res.customer_id || null);
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium">
                            {clientName ? `Rezervare: ${clientName}` : 'Rezervare generala'}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[10px] px-1.5 py-0 h-4 shrink-0',
                              res.release_reason === 'expired'
                                ? 'border-red-300 text-red-600'
                                : res.release_reason === 'sold'
                                  ? 'border-green-300 text-green-600'
                                  : 'border-muted-foreground/30 text-muted-foreground'
                            )}
                          >
                            {releaseLabel}
                          </Badge>
                          {res.reservation_type === 'deposit' && res.deposit_amount && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 h-4 border-green-300 text-green-600 shrink-0"
                            >
                              Avans: {new Intl.NumberFormat('ro-RO').format(res.deposit_amount)} RON
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                          {res.reserved_at && (
                            <span>Rezervat: {safeFormatDate(res.reserved_at, 'dd MMM yyyy')}</span>
                          )}
                          {res.released_at && (
                            <span>Eliberat: {safeFormatDate(res.released_at, 'dd MMM yyyy')}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Waitlist Section */}
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 mt-4">
        <div className="flex items-center justify-between mb-4 shrink-0">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            Lista de asteptare
            {waitlist.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {waitlist.length}
              </Badge>
            )}
          </h3>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setShowWaitlistCustomerPicker(true);
              setWaitlistSelectedCustomerId('');
              setWaitlistCustomerSearch('');
            }}
          >
            <Plus className="h-4 w-4 sm:mr-1" />
            <span className="hidden sm:inline">Adauga pe lista</span>
          </Button>
        </div>
        <div>
          {waitlistLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : waitlist.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Nimeni pe lista de asteptare.
            </p>
          ) : (
            <div className="space-y-3">
              {waitlist.map((entry) => {
                const clientName = entry.customer
                  ? entry.customer.customer_type === 'business'
                    ? entry.customer.company_name || 'Firma'
                    : `${entry.customer.first_name || ''} ${entry.customer.last_name || ''}`.trim() ||
                      'Client'
                  : 'Client';
                return (
                  <div
                    key={entry.id}
                    className="flex items-center gap-3 rounded-md border border-border/60 bg-background p-3 hover:bg-muted/50 transition-colors"
                  >
                    <Badge
                      variant="outline"
                      className="shrink-0 h-7 w-7 flex items-center justify-center rounded-full text-xs font-bold"
                    >
                      #{entry.position}
                    </Badge>
                    <div className="min-w-0 flex-1">
                      <span className="text-sm font-medium">{clientName}</span>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Adaugat: {safeFormatDate(entry.created_at, 'dd MMM yyyy')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={activeCarReservations.length > 0 || promoteFromWaitlist.isPending}
                        title={
                          activeCarReservations.length > 0
                            ? 'Exista deja o rezervare activa'
                            : 'Promoveaza la rezervare'
                        }
                        onClick={() => {
                          if (activeCarReservations.length > 0) {
                            toast.error(
                              'Exista deja o rezervare activa. Anuleaza rezervarea existenta pentru a promova din waitlist.'
                            );
                            return;
                          }
                          promoteFromWaitlist.mutate({
                            waitlistEntryId: entry.id,
                            car_id: entry.car_id,
                            customer_id: entry.customer_id,
                            reserved_by: profile?.id,
                          });
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 sm:mr-1" />
                        <span className="hidden sm:inline">Promoveaza</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        title="Elimina din lista"
                        onClick={() => removeFromWaitlist.mutate(entry.id)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Waitlist Customer Picker Dialog */}
      <Dialog
        open={showWaitlistCustomerPicker}
        onOpenChange={(open) => {
          setShowWaitlistCustomerPicker(open);
          if (!open) {
            setWaitlistSelectedCustomerId('');
            setWaitlistCustomerSearch('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Adauga pe lista de asteptare</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Label>Selecteaza clientul</Label>
            <Popover open={waitlistCustomerSearchOpen} onOpenChange={setWaitlistCustomerSearchOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={waitlistCustomerSearchOpen}
                  className="w-full justify-between font-normal"
                >
                  {waitlistSelectedCustomerId
                    ? (() => {
                        const c = customers.find((cu) => cu.id === waitlistSelectedCustomerId);
                        if (!c) return 'Client selectat';
                        return c.customer_type === 'business'
                          ? c.company_name || 'Firma'
                          : `${c.first_name || ''} ${c.last_name || ''}`.trim() || 'Client';
                      })()
                    : 'Cauta client...'}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <Command shouldFilter={false}>
                  <CommandInput
                    placeholder="Cauta dupa nume, email, telefon..."
                    value={waitlistCustomerSearch}
                    onValueChange={setWaitlistCustomerSearch}
                  />
                  <CommandList>
                    <CommandEmpty>Nu s-a gasit niciun client.</CommandEmpty>
                    <CommandGroup>
                      {filteredWaitlistCustomers.map((customer) => {
                        const alreadyOnWaitlist = waitlist.some(
                          (w) => w.customer_id === customer.id
                        );
                        const hasActiveReservation = customersWithReservation.has(customer.id);
                        const isExcluded = alreadyOnWaitlist || hasActiveReservation;
                        const displayName =
                          customer.customer_type === 'business'
                            ? customer.company_name || 'Firma'
                            : `${customer.first_name || ''} ${customer.last_name || ''}`.trim() ||
                              'Client';
                        return (
                          <CommandItem
                            key={customer.id}
                            value={customer.id}
                            disabled={isExcluded}
                            onSelect={() => {
                              if (isExcluded) return;
                              setWaitlistSelectedCustomerId(customer.id);
                              setWaitlistCustomerSearchOpen(false);
                              setWaitlistCustomerSearch('');
                            }}
                            className={isExcluded ? 'opacity-50' : ''}
                          >
                            <Check
                              className={cn(
                                'mr-2 h-4 w-4',
                                waitlistSelectedCustomerId === customer.id
                                  ? 'opacity-100'
                                  : 'opacity-0'
                              )}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-medium truncate">{displayName}</span>
                                {isExcluded && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 h-4 border-amber-300 text-amber-600 shrink-0"
                                  >
                                    {hasActiveReservation ? 'Are rezervare' : 'Deja pe lista'}
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground truncate">
                                {customer.phone}
                                {customer.email && ` \u2022 ${customer.email}`}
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
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setShowWaitlistCustomerPicker(false)}>
              Anuleaza
            </Button>
            <Button
              disabled={!waitlistSelectedCustomerId || addToWaitlist.isPending}
              onClick={() => {
                if (!waitlistSelectedCustomerId) return;
                addToWaitlist.mutate(
                  {
                    car_id: car.id,
                    customer_id: waitlistSelectedCustomerId,
                  },
                  {
                    onSuccess: () => {
                      setShowWaitlistCustomerPicker(false);
                      setWaitlistSelectedCustomerId('');
                    },
                  }
                );
              }}
            >
              {addToWaitlist.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Adauga pe lista
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm cancel single reservation */}
      <AlertDialog
        open={!!cancelConfirmResId}
        onOpenChange={(open) => !open && setCancelConfirmResId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Anuleaza rezervarea</AlertDialogTitle>
            <AlertDialogDescription>
              Esti sigur ca doresti sa anulezi aceasta rezervare?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Nu</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (e) => {
                e.preventDefault();
                if (!cancelConfirmResId || !onCancelReservations) return;
                setIsCancelling(true);
                try {
                  const res = activeCarReservations.find((r) => r.id === cancelConfirmResId);
                  if (res)
                    await onCancelReservations([
                      { car_id: res.car_id, customer_id: res.customer_id },
                    ]);
                } finally {
                  setIsCancelling(false);
                  setCancelConfirmResId(null);
                }
              }}
            >
              Da, anuleaza
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reservation detail/edit dialog */}
      <Dialog
        open={!!viewingReservation}
        onOpenChange={(open) => {
          if (!open) {
            setViewingReservation(null);
            setIsEditingReservation(false);
          }
        }}
      >
        <DialogContent className="max-w-md">
          {viewingReservation &&
            (() => {
              const res = viewingReservation;
              const isActive = !res.released_at;
              const customerName = res.customer
                ? res.customer.customer_type === 'business'
                  ? res.customer.company_name || 'Firma'
                  : `${res.customer.first_name || ''} ${res.customer.last_name || ''}`.trim() ||
                    'Client'
                : null;
              const selectedEditCustomer = customers.find((c) => c.id === editCustomerId);
              const editCustomerName = selectedEditCustomer
                ? selectedEditCustomer.customer_type === 'business'
                  ? selectedEditCustomer.company_name || 'Firma'
                  : `${selectedEditCustomer.first_name || ''} ${selectedEditCustomer.last_name || ''}`.trim() ||
                    'Client'
                : null;

              return (
                <>
                  <DialogHeader>
                    <DialogTitle className="flex items-center justify-center gap-2">
                      <CalendarClock className="h-5 w-5" />
                      Detalii Rezervare
                    </DialogTitle>
                  </DialogHeader>

                  <div className="space-y-4">
                    {/* Status */}
                    <div className="flex items-center gap-2">
                      <div
                        className={`h-2.5 w-2.5 rounded-full ${isActive ? 'bg-amber-500' : res.release_reason === 'sold' ? 'bg-green-500' : 'bg-gray-400'}`}
                      />
                      <span className="text-sm font-medium">
                        {isActive
                          ? 'Activa'
                          : res.release_reason === 'sold'
                            ? 'Vandut'
                            : res.release_reason === 'replaced'
                              ? 'Inlocuit'
                              : 'Anulata'}
                      </span>
                    </div>

                    <Separator />

                    {/* Details grid */}
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs">Masina</p>
                        <p className="font-medium">
                          {car.make} {car.model} ({car.year})
                        </p>
                      </div>
                      {car.list_price != null && car.list_price > 0 && (
                        <div>
                          <p className="text-muted-foreground text-xs">Pret</p>
                          <p className="font-medium">
                            {new Intl.NumberFormat('ro-RO', {
                              style: 'currency',
                              currency: 'EUR',
                              minimumFractionDigits: 0,
                            }).format(car.list_price)}
                          </p>
                        </div>
                      )}
                      <div>
                        <p className="text-muted-foreground text-xs">Tip rezervare</p>
                        <p className="font-medium">{res.customer_id ? 'Per client' : 'Generala'}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Data rezervare</p>
                        <p className="font-medium">
                          {safeFormatDate(res.reserved_at, 'dd MMM yyyy, HH:mm')}
                        </p>
                      </div>
                      {res.released_at && (
                        <>
                          <div>
                            <p className="text-muted-foreground text-xs">Data eliberare</p>
                            <p className="font-medium">
                              {safeFormatDate(res.released_at, 'dd MMM yyyy, HH:mm')}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground text-xs">Motiv</p>
                            <p className="font-medium">
                              {res.release_reason === 'sold'
                                ? 'Vandut'
                                : res.release_reason === 'replaced'
                                  ? 'Inlocuit'
                                  : 'Anulat'}
                            </p>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Customer info -- only show if customer exists */}
                    {!isEditingReservation && customerName && (
                      <div className="rounded-md border p-3 space-y-1">
                        <p className="text-xs text-muted-foreground">Client</p>
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-medium">{customerName}</p>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                              {res.customer?.phone && <span>{res.customer.phone}</span>}
                              {res.customer?.email && <span>{res.customer.email}</span>}
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => window.open(`/customers/${res.customer_id}`, '_blank')}
                          >
                            <ExternalLink className="h-3.5 w-3.5 mr-1" />
                            Deschide
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Edit mode -- reserve type + customer selector */}
                    {isEditingReservation && (
                      <div className="space-y-4">
                        <RadioGroup
                          value={editReserveType}
                          onValueChange={(v) => {
                            setEditReserveType(v as 'general' | 'customer');
                            if (v === 'general') setEditCustomerId(null);
                          }}
                          className="space-y-3"
                        >
                          <Label
                            htmlFor="edit-general"
                            className="flex items-start gap-3 p-3 rounded-md border cursor-pointer hover:bg-muted/50 transition-colors [&:has(:checked)]:border-primary [&:has(:checked)]:bg-primary/5"
                          >
                            <RadioGroupItem value="general" id="edit-general" className="mt-0.5" />
                            <div className="flex-1">
                              <span className="font-medium text-sm">Rezervare generala</span>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                Fara client asociat
                              </p>
                            </div>
                          </Label>
                          <Label
                            htmlFor="edit-customer"
                            className="flex items-start gap-3 p-3 rounded-md border cursor-pointer hover:bg-muted/50 transition-colors [&:has(:checked)]:border-primary [&:has(:checked)]:bg-primary/5"
                          >
                            <RadioGroupItem
                              value="customer"
                              id="edit-customer"
                              className="mt-0.5"
                            />
                            <div className="flex-1">
                              <span className="font-medium text-sm">Rezervare pentru client</span>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                Asociaza un client specific
                              </p>
                            </div>
                          </Label>
                        </RadioGroup>

                        {editReserveType === 'customer' && (
                          <div className="space-y-2">
                            <Label className="text-xs">Selecteaza clientul</Label>
                            <Popover
                              open={editCustomerSearchOpen}
                              onOpenChange={setEditCustomerSearchOpen}
                            >
                              <PopoverTrigger asChild>
                                <Button
                                  variant="outline"
                                  role="combobox"
                                  className="w-full justify-between font-normal"
                                >
                                  {editCustomerName || 'Cauta client...'}
                                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent
                                className="w-[--radix-popover-trigger-width] p-0"
                                align="start"
                              >
                                <Command shouldFilter={false}>
                                  <CommandInput
                                    placeholder="Cauta dupa nume, email, telefon..."
                                    value={editCustomerSearch}
                                    onValueChange={setEditCustomerSearch}
                                  />
                                  <CommandList>
                                    <CommandEmpty>Niciun client gasit.</CommandEmpty>
                                    <CommandGroup>
                                      {filteredEditCustomers.map((c) => {
                                        const cName =
                                          c.customer_type === 'business'
                                            ? c.company_name || 'Firma'
                                            : `${c.first_name || ''} ${c.last_name || ''}`.trim() ||
                                              'Client';
                                        const hasRes = customersWithReservation.has(c.id);
                                        return (
                                          <CommandItem
                                            key={c.id}
                                            value={c.id}
                                            disabled={hasRes}
                                            onSelect={() => {
                                              if (hasRes) return;
                                              setEditCustomerId(c.id);
                                              setEditCustomerSearchOpen(false);
                                              setEditCustomerSearch('');
                                            }}
                                            className={hasRes ? 'opacity-50' : ''}
                                          >
                                            <Check
                                              className={cn(
                                                'mr-2 h-4 w-4',
                                                editCustomerId === c.id
                                                  ? 'opacity-100'
                                                  : 'opacity-0'
                                              )}
                                            />
                                            <div className="flex-1 min-w-0">
                                              <div className="flex items-center gap-2">
                                                <span className="font-medium truncate">
                                                  {cName}
                                                </span>
                                                {hasRes && (
                                                  <Badge
                                                    variant="outline"
                                                    className="text-[10px] px-1.5 py-0 h-4 border-amber-300 text-amber-600 shrink-0"
                                                  >
                                                    Are rezervare activa
                                                  </Badge>
                                                )}
                                              </div>
                                              <div className="text-xs text-muted-foreground truncate">
                                                {c.phone}
                                                {c.email && ` \u2022 ${c.email}`}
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
                      </div>
                    )}
                  </div>

                  {/* Footer actions */}
                  <div className="flex items-center justify-end gap-2 pt-2">
                    {isActive && !isEditingReservation && (
                      <>
                        {onCancelReservations && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={async () => {
                              if (!window.confirm('Anulezi aceasta rezervare?')) return;
                              try {
                                await onCancelReservations([
                                  { car_id: res.car_id, customer_id: res.customer_id || null },
                                ]);
                                setViewingReservation(null);
                              } catch {
                                toast.error('Eroare la anularea rezervarii');
                              }
                            }}
                          >
                            <X className="h-3.5 w-3.5 mr-1" />
                            Anuleaza rezervarea
                          </Button>
                        )}
                        {onUpdateReservation && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setIsEditingReservation(true);
                              setEditReserveType(res.customer_id ? 'customer' : 'general');
                              setEditCustomerId(res.customer_id || null);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5 mr-1" />
                            Editeaza
                          </Button>
                        )}
                      </>
                    )}
                    {isEditingReservation && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsEditingReservation(false)}
                        >
                          Anuleaza
                        </Button>
                        <Button
                          size="sm"
                          disabled={
                            isSavingReservation ||
                            (editReserveType === 'customer' && !editCustomerId) ||
                            (editReserveType === 'general' ? null : editCustomerId) ===
                              (res.customer_id || null)
                          }
                          onClick={async () => {
                            if (!onUpdateReservation) return;
                            const newCustomerId =
                              editReserveType === 'general' ? null : editCustomerId;
                            setIsSavingReservation(true);
                            try {
                              await onUpdateReservation(res.id, newCustomerId);
                              setViewingReservation(null);
                              setIsEditingReservation(false);
                            } finally {
                              setIsSavingReservation(false);
                            }
                          }}
                        >
                          {isSavingReservation && (
                            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                          )}
                          Salveaza
                        </Button>
                      </>
                    )}
                  </div>
                </>
              );
            })()}
        </DialogContent>
      </Dialog>
    </>
  );
}
