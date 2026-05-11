import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';
import { translateDbError } from '@/lib/translateDbError';

export interface CarReservation {
  id: string;
  car_id: string;
  customer_id: string | null;
  reserved_by: string | null;
  reserved_at: string;
  released_at: string | null;
  release_reason: string | null;
  reservation_type: 'temporary' | 'deposit';
  expires_at: string | null;
  deposit_amount: number | null;
  notes: string | null;
  created_at: string;
  car?: {
    id: string;
    make: string;
    model: string;
    year: number | null;
    stock_number: string | null;
    vin: string | null;
    list_price: number | null;
  };
  customer?: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  agent?: { id: string; full_name: string | null } | null;
}

export interface CarReservationByCar {
  id: string;
  car_id: string;
  customer_id: string | null;
  reserved_by: string | null;
  reserved_at: string;
  released_at: string | null;
  release_reason: string | null;
  reservation_type: 'temporary' | 'deposit';
  expires_at: string | null;
  deposit_amount: number | null;
  notes: string | null;
  created_at: string;
  customer?: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  agent?: {
    id: string;
    full_name: string | null;
  } | null;
}

export function useCarReservationsByCar(carId?: string) {
  const query = useQuery({
    queryKey: queryKeys.carReservationsByCar(carId),
    queryFn: async ({ signal }) => {
      if (!carId) return [];
      const { data, error } = await supabase
        .from('car_reservations')
        .select(
          '*, customer:customers(id, first_name, last_name, company_name, customer_type, phone, email), agent:profiles!car_reservations_reserved_by_profiles_fkey(id, full_name)'
        )
        .eq('car_id', carId)
        .abortSignal(signal);
      if (error) throw error;
      return (data || []) as CarReservationByCar[];
    },
    enabled: !!carId,
  });

  const { reservations, activeReservations, pastReservations } = useMemo(() => {
    const sorted = [...(query.data || [])].sort((a, b) => {
      const aDate = new Date(a.released_at || a.reserved_at).getTime();
      const bDate = new Date(b.released_at || b.reserved_at).getTime();
      return bDate - aDate;
    });
    return {
      reservations: sorted,
      activeReservations: sorted.filter((r) => !r.released_at),
      pastReservations: sorted.filter((r) => !!r.released_at),
    };
  }, [query.data]);

  return {
    reservations,
    activeReservations,
    pastReservations,
    isLoading: query.isLoading,
    error: query.error,
    isError: query.isError,
  };
}

const VALID_UNRESERVE_STATUSES = [
  'available',
  'in_transit',
  'sold_pending',
  'in_compliance',
] as const;

export function useCarReservationMutations() {
  const queryClient = useQueryClient();
  const { profile, dealershipId } = useAuth();

  const updateReservation = useMutation({
    mutationFn: async (input: { id: string; customer_id?: string | null; car_id?: string }) => {
      const { error } = await supabase.rpc('update_reservation_customer', {
        p_reservation_id: input.id,
        p_customer_id: input.customer_id ?? null,
        p_car_id: input.car_id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Rezervare actualizată');
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCarPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLogPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
      queryClient.invalidateQueries({ queryKey: ['car'] });
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message));
    },
  });

  const reserveCarRpc = useMutation({
    mutationFn: async (input: {
      p_car_id: string;
      p_customer_id: string | null;
      p_reservation_type?: 'temporary' | 'deposit';
      p_deposit_amount?: number | null;
      p_notes?: string | null;
    }) => {
      const { data, error } = await supabase.rpc('reserve_car', {
        p_car_id: input.p_car_id,
        p_customer_id: input.p_customer_id,
        p_reservation_type: input.p_reservation_type || 'temporary',
        p_deposit_amount: input.p_deposit_amount ?? null,
        p_notes: input.p_notes ?? null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, variables) => {
      toast.success('Rezervare creată cu succes');
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCarPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLogPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
      queryClient.invalidateQueries({ queryKey: ['car'] });
      queryClient.invalidateQueries({ queryKey: ['reserved-cars-lookup'] });
      // Log activity for customer timeline
      if (variables.p_customer_id && profile) {
        logActivity({
          actionType: 'reservation_created',
          entityType: 'reservations',
          description: `Rezervare ${variables.p_reservation_type === 'deposit' ? 'cu avans' : 'temporară'} creată`,
          customerId: variables.p_customer_id,
          carId: variables.p_car_id,
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(variables.p_customer_id),
        });
      }
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message));
    },
  });

  const unreserveCarRpc = useMutation({
    mutationFn: async (input: { p_car_id: string; p_new_status: string; customer_id?: string }) => {
      if (!(VALID_UNRESERVE_STATUSES as readonly string[]).includes(input.p_new_status)) {
        throw new Error(`Invalid status: ${input.p_new_status}`);
      }
      const { data, error } = await supabase.rpc('unreserve_car', {
        p_car_id: input.p_car_id,
        p_new_status: input.p_new_status,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, variables) => {
      toast.success('Rezervare anulată');
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCarPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLogPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
      queryClient.invalidateQueries({ queryKey: ['car'] });
      queryClient.invalidateQueries({ queryKey: ['reserved-cars-lookup'] });

      if (variables.customer_id && profile) {
        logActivity({
          actionType: 'reservation_released',
          entityType: 'reservations',
          description: 'Rezervare anulată',
          customerId: variables.customer_id,
          carId: variables.p_car_id,
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(variables.customer_id),
        });
      }
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message));
    },
  });

  const editReservationDetails = useMutation({
    mutationFn: async (input: {
      id: string;
      reservation_type: string;
      deposit_amount: number | null;
      expires_at: string | null;
      notes: string | null;
    }) => {
      if (!dealershipId) throw new Error('No dealership');
      // CARS-RES-1: defense-in-depth tenant filter on update. We use
      // `.filter('dealership_id', 'eq', ...)` instead of chaining a second
      // `.eq()` because the generated PostgREST type chain for car_reservations
      // exceeds TS instantiation depth with two `.eq()` calls (TS2589).
      // Behavior at runtime is identical — both translate to a WHERE clause.
      const { error } = await supabase
        .from('car_reservations')
        .update({
          reservation_type: input.reservation_type,
          deposit_amount: input.deposit_amount,
          expires_at: input.expires_at,
          notes: input.notes,
        })
        .eq('id', input.id)
        .filter('dealership_id', 'eq', dealershipId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Rezervare actualizată');
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCarPrefix });
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message));
    },
  });

  return { updateReservation, reserveCarRpc, unreserveCarRpc, editReservationDetails };
}

export function useCarReservations(customerId?: string) {
  const query = useQuery({
    queryKey: queryKeys.carReservationsByCustomer(customerId),
    queryFn: async ({ signal }) => {
      if (!customerId) return [];
      const { data, error } = await supabase
        .from('car_reservations')
        .select(
          '*, car:cars(id, make, model, year, stock_number, vin, list_price), agent:profiles!car_reservations_reserved_by_profiles_fkey(id, full_name)'
        )
        .eq('customer_id', customerId)
        .abortSignal(signal)
        .order('reserved_at', { ascending: false });
      if (error) throw error;
      return (data || []) as CarReservation[];
    },
    enabled: !!customerId,
  });

  const { reservations, activeReservations, pastReservations } = useMemo(() => {
    const sorted = [...(query.data || [])].sort((a, b) => {
      const aDate = new Date(a.released_at || a.reserved_at).getTime();
      const bDate = new Date(b.released_at || b.reserved_at).getTime();
      return bDate - aDate;
    });
    return {
      reservations: sorted,
      activeReservations: sorted.filter((r) => !r.released_at),
      pastReservations: sorted.filter((r) => !!r.released_at),
    };
  }, [query.data]);

  return {
    reservations,
    activeReservations,
    pastReservations,
    isLoading: query.isLoading,
    error: query.error,
    isError: query.isError,
  };
}
