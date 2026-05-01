import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

export interface StripeInvoice {
  id: string;
  number: string | null;
  created: number; // unix seconds
  due_date: number | null; // unix seconds
  total: number; // smallest currency unit (cents/bani)
  currency: string;
  status: 'draft' | 'open' | 'paid' | 'uncollectible' | 'void' | null;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
}

export interface StripePaymentMethod {
  brand: string; // 'visa' | 'mastercard' | 'amex' | ...
  last4: string;
  exp_month: number;
  exp_year: number;
}

export interface StripeSubscriptionInfo {
  current_period_end: number; // unix seconds
  cancel_at_period_end: boolean;
  status: string;
}

export interface BillingOverview {
  invoices: StripeInvoice[];
  payment_method: StripePaymentMethod | null;
  subscription: StripeSubscriptionInfo | null;
}

export function useBillingOverview() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery<BillingOverview>({
    queryKey: ['billing-overview', dealershipId],
    enabled: !!dealershipId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<BillingOverview>('billing-overview', {
        body: {},
      });
      if (error) throw error;
      return data ?? { invoices: [], payment_method: null, subscription: null };
    },
  });
}
