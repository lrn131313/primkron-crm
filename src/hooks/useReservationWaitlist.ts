import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface WaitlistEntry {
  id: string;
  car_id: string;
  customer_id: string;
  dealership_id: string;
  requested_by: string | null;
  position: number;
  status: 'waiting' | 'notified' | 'converted' | 'expired' | 'cancelled';
  notes: string | null;
  created_at: string;
  notified_at: string | null;
  expires_at: string | null;
}

export interface WaitlistEntryWithCustomer extends WaitlistEntry {
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string | null;
    phone: string | null;
    email: string | null;
  } | null;
}

export interface WaitlistEntryWithCar extends WaitlistEntry {
  car: {
    id: string;
    make: string;
    model: string;
    year: number | null;
    stock_number: string | null;
    vin: string | null;
    list_price: number | null;
  } | null;
}

export function useWaitlistByCar(carId?: string) {
  const query = useQuery({
    queryKey: queryKeys.carWaitlistByCar(carId),
    queryFn: async () => {
      if (!carId) return [];
      const { data, error } = await supabase
        .from('car_reservation_waitlist')
        .select(
          '*, customer:customers(id, first_name, last_name, company_name, customer_type, phone, email)'
        )
        .eq('car_id', carId)
        .eq('status', 'waiting')
        .order('position', { ascending: true });
      if (error) throw error;
      return (data || []) as WaitlistEntryWithCustomer[];
    },
    enabled: !!carId,
  });

  return {
    waitlist: query.data || [],
    isLoading: query.isLoading,
  };
}

export function useWaitlistByCustomer(customerId?: string) {
  const query = useQuery({
    queryKey: queryKeys.carWaitlistByCustomer(customerId),
    queryFn: async () => {
      if (!customerId) return [];
      const { data, error } = await supabase
        .from('car_reservation_waitlist')
        .select('*, car:cars(id, make, model, year, stock_number, vin, list_price)')
        .eq('customer_id', customerId)
        .eq('status', 'waiting')
        .order('position', { ascending: true });
      if (error) throw error;
      return (data || []) as WaitlistEntryWithCar[];
    },
    enabled: !!customerId,
  });

  return {
    waitlist: query.data || [],
    isLoading: query.isLoading,
  };
}

export function useWaitlistMutations() {
  const queryClient = useQueryClient();

  const invalidateWaitlist = () => {
    queryClient.invalidateQueries({ queryKey: ['car-waitlist-by-car'] });
    queryClient.invalidateQueries({ queryKey: ['car-waitlist-by-customer'] });
  };

  const addToWaitlist = useMutation({
    mutationFn: async (input: {
      car_id: string;
      customer_id: string;
      dealership_id: string;
      requested_by?: string;
      notes?: string;
    }) => {
      // Determine next position
      const { count } = await supabase
        .from('car_reservation_waitlist')
        .select('id', { count: 'exact', head: true })
        .eq('car_id', input.car_id)
        .eq('status', 'waiting');

      const position = (count || 0) + 1;

      const { data, error } = await supabase
        .from('car_reservation_waitlist')
        .insert({
          car_id: input.car_id,
          customer_id: input.customer_id,
          dealership_id: input.dealership_id,
          requested_by: input.requested_by || null,
          position,
          notes: input.notes || null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidateWaitlist();
      toast.success('Client adăugat pe lista de așteptare');
    },
    onError: (error: Error) => {
      if (error.message?.includes('idx_waitlist_unique_active')) {
        toast.error('Clientul este deja pe lista de așteptare pentru această mașină');
      } else {
        toast.error(`Eroare: ${error.message}`);
      }
    },
  });

  const removeFromWaitlist = useMutation({
    mutationFn: async (entryId: string) => {
      const { error } = await supabase
        .from('car_reservation_waitlist')
        .update({ status: 'cancelled' })
        .eq('id', entryId);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidateWaitlist();
      toast.success('Înregistrare eliminată din lista de așteptare');
    },
    onError: (error: Error) => {
      toast.error(`Eroare: ${error.message}`);
    },
  });

  const promoteFromWaitlist = useMutation({
    mutationFn: async (input: {
      waitlistEntryId: string;
      car_id: string;
      customer_id: string;
      reserved_by?: string;
    }) => {
      // Create reservation
      const { error: resError } = await supabase.from('car_reservations').insert({
        car_id: input.car_id,
        customer_id: input.customer_id,
        reserved_by: input.reserved_by || null,
      });
      if (resError) throw resError;

      // Update car status to reserved
      const { error: carError } = await supabase
        .from('cars')
        .update({ status: 'reserved', sold_to: input.customer_id })
        .eq('id', input.car_id);
      if (carError) throw carError;

      // Mark waitlist entry as converted
      const { error: wlError } = await supabase
        .from('car_reservation_waitlist')
        .update({ status: 'converted' })
        .eq('id', input.waitlistEntryId);
      if (wlError) throw wlError;
    },
    onSuccess: () => {
      invalidateWaitlist();
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: ['car-reservations-by-car'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
      toast.success('Client promovat din lista de așteptare — rezervare creată');
    },
    onError: (error: Error) => {
      toast.error(`Eroare la promovare: ${error.message}`);
    },
  });

  return { addToWaitlist, removeFromWaitlist, promoteFromWaitlist };
}

export function useWaitlistCount(carId?: string) {
  const query = useQuery({
    queryKey: [...queryKeys.carWaitlistByCar(carId), 'count'],
    queryFn: async () => {
      if (!carId) return 0;
      const { count, error } = await supabase
        .from('car_reservation_waitlist')
        .select('id', { count: 'exact', head: true })
        .eq('car_id', carId)
        .eq('status', 'waiting');
      if (error) throw error;
      return count || 0;
    },
    enabled: !!carId,
  });

  return query.data || 0;
}
