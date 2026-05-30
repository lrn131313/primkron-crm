import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface AdminDealerDetail {
  dealership: {
    id: string;
    company_name: string;
    cui: string;
    reg_commerce: string | null;
    email: string;
    phone: string | null;
    address: string | null;
    city: string | null;
    county: string | null;
    country: string;
    postal_code: string | null;
    iban: string | null;
    bank_name: string | null;
    bank_branch: string | null;
    vat_payer: boolean;
    is_active: boolean;
    status: string;
    email_status: string;
    logo_url: string | null;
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
    stripe_customer_id?: string | null;
    stripe_subscription_id?: string | null;
    cancelled_at?: string | null;
    cancel_reason?: string | null;
    activated_at?: string | null;
    current_period_start?: string | null;
    created_at?: string | null;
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
  // ▼ Slice E2 envelope ─────────────────────────────────────────────
  team_members: Array<{
    id: string;
    full_name: string | null;
    email: string | null;
    phone: string | null;
    avatar_url: string | null;
    position: string | null;
    is_active: boolean;
    last_login: string | null;
    created_at: string;
    role: string | null;
  }>;
  module_stats: {
    leads: number;
    test_drives: number;
    contracts: number;
    invoices: number;
    tasks: number;
    service_orders: number;
    notifications: number;
    features_enabled: number;
  };
  storage_usage: {
    /** Total bytes across all of this dealer's storage objects. */
    bytes_used: number;
    /** Per-bucket usage keyed by real storage bucket_id (D1 envelope v2).
     *  The RPC still returns legacy per-app-table count keys (car_images, …) but
     *  the UI no longer reads them — drop from the envelope in a later cleanup. */
    buckets: { bucket: string; count: number; bytes: number }[];
  };
  integrations: {
    anaf: {
      connected: boolean;
      last_sync: string | null;
      last_sync_count: number | null;
      test_mode: boolean | null;
      token_expires_at: string | null;
      token_type: string | null;
    } | null;
    stripe: {
      connected: boolean;
      customer_id: string | null;
      subscription_id: string | null;
    } | null;
    email: {
      status: string | null;
      reason: string | null;
      changed_at: string | null;
    };
  };
  referral: {
    code: string | null;
    max_uses: number | null;
    referred_by: {
      dealership_id: string;
      company_name: string | null;
      code: string;
      activated_at: string | null;
    } | null;
    referred_count: number;
    pending_count: number;
  };
  onboarding: {
    is_complete: boolean;
    completed_steps: number;
    total_steps: number;
    step_company_info: boolean;
    step_fiscal_data: boolean;
    step_branding: boolean;
    step_first_car: boolean;
    step_first_customer: boolean;
    step_invite_agent: boolean;
    step_payment_method: boolean;
    completed_at: string | null;
    created_at: string;
  } | null;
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
