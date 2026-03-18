import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface CarReservation {
  id: string;
  car_id: string;
  customer_id: string | null;
  reserved_by: string | null;
  reserved_at: string;
  released_at: string | null;
  release_reason: string | null;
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
}

export interface CarReservationByCar {
  id: string;
  car_id: string;
  customer_id: string | null;
  reserved_by: string | null;
  reserved_at: string;
  released_at: string | null;
  release_reason: string | null;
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
}

export function useCarReservationsByCar(carId?: string) {
  const query = useQuery({
    queryKey: queryKeys.carReservationsByCar(carId),
    queryFn: async () => {
      if (!carId) return [];
      const { data, error } = await supabase
        .from('car_reservations')
        .select(
          '*, customer:customers(id, first_name, last_name, company_name, customer_type, phone, email)'
        )
        .eq('car_id', carId)
        .order('reserved_at', { ascending: false });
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

  return { reservations, activeReservations, pastReservations, isLoading: query.isLoading };
}

export function useCarReservations(customerId?: string) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: queryKeys.carReservationsByCustomer(customerId),
    queryFn: async () => {
      if (!customerId) return [];
      const { data, error } = await supabase
        .from('car_reservations')
        .select('*, car:cars(id, make, model, year, stock_number, vin, list_price)')
        .eq('customer_id', customerId)
        .order('reserved_at', { ascending: false });
      if (error) throw error;
      return (data || []) as CarReservation[];
    },
    enabled: !!customerId,
  });

  const createReservation = useMutation({
    mutationFn: async (input: {
      car_id: string;
      customer_id?: string | null;
      reserved_by?: string;
    }) => {
      const { data, error } = await supabase
        .from('car_reservations')
        .insert({
          car_id: input.car_id,
          customer_id: input.customer_id || null,
          reserved_by: input.reserved_by || null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCar() });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog() });
    },
    onError: (error: Error) => {
      toast.error(`Eroare: ${error.message}`);
    },
  });

  const releaseReservation = useMutation({
    mutationFn: async (input: {
      car_id: string;
      customer_id?: string | null;
      reason: 'sold' | 'cancelled' | 'replaced';
    }) => {
      let query = supabase
        .from('car_reservations')
        .update({
          released_at: new Date().toISOString(),
          release_reason: input.reason,
        })
        .eq('car_id', input.car_id)
        .is('released_at', null);
      // Only filter by customer if explicitly provided
      if (input.customer_id !== undefined) {
        if (input.customer_id) {
          query = query.eq('customer_id', input.customer_id);
        } else {
          query = query.is('customer_id', null);
        }
      }
      // When customer_id is omitted, release ALL active reservations for this car
      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCar() });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog() });
    },
    onError: (error: Error) => {
      toast.error(`Eroare: ${error.message}`);
    },
  });

  const updateReservation = useMutation({
    mutationFn: async (input: { id: string; customer_id?: string | null }) => {
      const { error } = await supabase
        .from('car_reservations')
        .update({ customer_id: input.customer_id ?? null })
        .eq('id', input.id)
        .is('released_at', null);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCar() });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog() });
    },
    onError: (error: Error) => {
      toast.error(`Eroare: ${error.message}`);
    },
  });

  const reserveCarRpc = useMutation({
    mutationFn: async (input: {
      p_car_id: string;
      p_customer_id: string | null;
      p_reserved_by?: string;
    }) => {
      const { data, error } = await supabase.rpc('reserve_car', {
        p_car_id: input.p_car_id,
        p_customer_id: input.p_customer_id,
        p_reserved_by: input.p_reserved_by || null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCar() });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog() });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
    },
    onError: (error: Error) => {
      toast.error(`Eroare: ${error.message}`);
    },
  });

  const unreserveCarRpc = useMutation({
    mutationFn: async (input: { p_car_id: string; p_new_status: string }) => {
      const { data, error } = await supabase.rpc('unreserve_car', {
        p_car_id: input.p_car_id,
        p_new_status: input.p_new_status,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCar() });
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog() });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
    },
    onError: (error: Error) => {
      toast.error(`Eroare: ${error.message}`);
    },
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
    createReservation,
    releaseReservation,
    updateReservation,
    reserveCarRpc,
    unreserveCarRpc,
  };
}
