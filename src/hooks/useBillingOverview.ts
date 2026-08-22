import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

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
  /**
   * Firma are dosar la Stripe (`subscriptions.stripe_customer_id`)?
   *
   * De asta atârnă butonul „Gestionează abonamentul". Fără dosar, portalul
   * Stripe nu se poate deschide deloc — `create-portal-session` răspunde 400 —
   * iar dealerul ar apăsa un buton ca să primească o eroare.
   *
   * 4 din 6 firme din bază n-au dosar: abonamentul le-a fost acordat de echipa
   * Primkron, fără să treacă vreodată prin casa de marcat. Ele văd o explicație
   * și, dacă perioada se apropie de capăt, drumul spre plata pe site.
   *
   * 🟥 Până pe 22 aug 2026 câmpul nu exista, iar o firmă FĂRĂ dosar primea
   * exact același răspuns gol ca una CU dosar care încă n-a plătit nimic.
   * Ecranul n-avea cum să le deosebească.
   */
  are_client_stripe: boolean;
}

export function useBillingOverview() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery<BillingOverview>({
    queryKey: queryKeys.billingOverview(dealershipId),
    enabled: !!dealershipId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<BillingOverview>('billing-overview', {
        body: {},
      });
      if (error) throw error;
      return (
        data ?? {
          invoices: [],
          payment_method: null,
          subscription: null,
          are_client_stripe: false,
        }
      );
    },
  });
}
