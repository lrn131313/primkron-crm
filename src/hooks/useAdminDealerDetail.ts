import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface AdminDealerDetail {
  dealership: {
    id: string;
    company_name: string;
    cui: string;
    email: string;
    phone: string | null;
    address: string | null;
    city: string | null;
    county: string | null;
    country: string;
    iban: string | null;
    bank_name: string | null;
    vat_payer: boolean;
    is_active: boolean;
    status: string;
    email_status: string;
    created_at: string;
  };
  owner_profile: {
    id: string;
    full_name: string;
    email: string;
    phone: string | null;
    last_login: string | null;
  } | null;
  subscription: {
    status: string;
    plan_code: string | null;
    current_period_end: string | null;
    trial_ends_at: string | null;
  } | null;
  counts: {
    users: number;
    cars: number;
    customers: number;
    sales: number;
  };
  recent_activity: Array<{
    id: string;
    action_type: string;
    description: string | null;
    created_at: string;
    user_name: string | null;
  }>;
}

export function useAdminDealerDetail(dealerId: string | undefined) {
  return useQuery({
    queryKey: ['admin-dealer-detail', dealerId],
    queryFn: async () => {
      if (!dealerId) throw new Error('no dealer id');
      const { data, error } = await supabase.rpc('admin_dealer_detail', { p_dealer_id: dealerId });
      if (error) throw error;
      return data as unknown as AdminDealerDetail;
    },
    enabled: !!dealerId,
    staleTime: 30_000,
  });
}
