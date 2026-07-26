import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { validateFileMagicBytes } from '@/lib/fileValidation';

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
    /**
     * Conturile bancare (jsonb). RPC-ul `admin_dealer_detail` compune cu
     * `to_jsonb(d.*)`, deci coloana a apărut aici fără nicio modificare de SQL.
     * Se citește NUMAI prin `resolveBankAccounts` — baza întoarce `Json`.
     */
    bank_accounts: unknown;
    // Succedate de `bank_accounts`, dispar la faza 3 a migrării 20260726080912.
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

const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

/**
 * Admin replaces a dealership's branding logo on its behalf (slice „Logo
 * branding", b). Uploads to the public `dealership_assets` bucket at
 * `${dealershipId}/logo.ext` (saas_admin storage policy added in migration
 * 20260626120000) then sets `dealership_settings.logo_url` for that dealership
 * (the settings RLS already allows saas_admin). A `?v=` cache-buster forces the
 * editor/PDF and the admin view to fetch the fresh image (same path → same URL).
 */
export function useAdminSetDealerLogo(dealershipId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > LOGO_MAX_BYTES) {
        throw new Error('Fișierul este prea mare. Maxim 2MB.');
      }
      if (!LOGO_ACCEPTED_TYPES.includes(file.type)) {
        throw new Error('Format invalid. Folosește PNG, JPG sau WebP.');
      }
      if (!(await validateFileMagicBytes(file))) {
        throw new Error('Fișierul nu corespunde tipului declarat.');
      }

      const ext = file.name.split('.').pop();
      const path = `${dealershipId}/logo.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('dealership_assets')
        .upload(path, file, { upsert: true });
      if (uploadError) throw uploadError;

      const { data: pub } = supabase.storage.from('dealership_assets').getPublicUrl(path);
      const logoUrl = `${pub.publicUrl}?v=${Date.now()}`;

      const { data: rows, error: dbError } = await supabase
        .from('dealership_settings')
        .update({ logo_url: logoUrl })
        .eq('dealership_id', dealershipId)
        .select('id');
      if (dbError) throw dbError;
      if (!rows || rows.length === 0) {
        throw new Error('Dealershipul nu are setări inițializate — logo-ul nu a putut fi setat.');
      }
      return logoUrl;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-dealer-detail', dealershipId] });
      toast.success('Logo actualizat');
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Eroare la actualizarea logo-ului');
    },
  });
}
