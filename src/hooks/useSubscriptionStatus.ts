import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { accesulSeInchideLa } from '@/lib/subscription/gratie';
import { type SeatLimit, seatLimitFromPlan } from '@/lib/subscription/seats';

export type SubscriptionState =
  | 'no_subscription' // Fără dealership sau fără rând de abonament
  | 'trial' // Probă în curs
  | 'active' // Plătit şi activ
  | 'grace' // A anulat, dar duce la capăt perioada deja plătită
  | 'suspended' // Plata reînnoirii a eşuat, dar perioada plătită n-a expirat
  | 'expired'; // Blocat — perioada plătită s-a încheiat

export interface SubscriptionStatus {
  state: SubscriptionState;
  planName: string | null;
  planCode: string | null;
  /** Ziua până la care e PLĂTIT. Accesul se opreşte exact aici. */
  expiresAt: string | null;
  /** Zile până la sfârşitul perioadei plătite. */
  daysRemaining: number | null;
  /** Are acces în CRM (trial, active, grace, suspended — toate ÎN perioada plătită). */
  isActive: boolean;
  seats: SeatLimit; // agent seats the plan allows — see lib/subscription/seats.ts
}

interface PlanRow {
  name: string;
  code: string;
  max_agents: number | null;
}

interface SubscriptionRow {
  id: string;
  status: string;
  current_period_end: string;
  trial_ends_at: string | null;
  subscription_plans: PlanRow | PlanRow[] | null;
}

/**
 * Traduce rândul din bază în starea pe care o vede poarta.
 *
 * Exportată ca să poată fi probată: e cea mai importantă gardă din produs, şi
 * până pe 12 aug 2026 n-avea niciun test — testul lui `ProtectedRoute` pune o
 * păpuşă în locul cârligului, deci tabelul de mai jos nu era verificat nicăieri.
 *
 * ⚠️ Regula asta trăieşte în patru locuri: aici, în bază
 * (`public.abonamentul_da_acces`, chemată de `trg_abonamentul_cere_dovada_platii`),
 * în oglinda de administrare (`deriveSubscriptionDisplay.ts`) şi în site
 * (`acces-aplicatie.ts`). Fereastra de graţie e însă un SINGUR număr, în
 * `@/lib/subscription/gratie` — toate patru îl citesc de acolo (baza îl are pe
 * al ei, iar o probă le compară).
 */
export function deriveState(
  sub: { status: string; current_period_end: string } | null
): SubscriptionState {
  if (!sub) return 'no_subscription';
  if (sub.status === 'expired') return 'expired';

  /* 🟥 O SINGURĂ întrebare: mai e deschisă uşa azi?
     Owner, 12 aug 2026: „ai platit ai acces pana la urmatorul billing cycle,
     nu ai platit, nu ai acces."

     Aici stăteau 7 zile de graţie peste perioada plătită, pentru toată lumea.
     Sunau a bunăvoinţă, dar erau 7 zile de CRM pe care nu le cumpărase nimeni —
     şi le primea şi cel care ANULASE, adică omul care ne spusese că pleacă.

     Din 20 aug 2026 a rămas o singură excepţie, cu factură în spate: cui i-a
     picat plata reînnoirii (`suspended`) i se emite factura pe luna aia cu
     scadenţă peste 5 zile, iar uşa stă deschisă exact până atunci. Numărul e
     scris o singură dată, în `gratie.ts`, şi încă o dată în bază
     (`public.fereastra_de_gratie`); o probă le ţine faţă în faţă. */
  if (new Date() >= accesulSeInchideLa(sub.status, sub.current_period_end)) return 'expired';

  switch (sub.status) {
    // A anulat, dar a plătit luna: o duce la capăt. Nu e o favoare, e ce a
    // cumpărat. De-aia numele stării a rămas „grace" — se schimbă doar
    // mesajul, din „mai ai N zile de graţie" în „mai ai N zile plătite".
    case 'cancelled':
      return 'grace';
    // Reînnoirea a eşuat, dar perioada plătită încă ţine. Când se termină, se
    // termină — banca mai poate reîncerca, iar dacă reuşeşte, plata împinge
    // singură termenul şi accesul revine.
    case 'suspended':
      return 'suspended';
    case 'trial':
    case 'active':
      return sub.status;
    default:
      return 'expired';
  }
}

function msToWholeDays(ms: number): number {
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

const SAAS_ADMIN_STATUS: SubscriptionStatus = {
  state: 'active',
  planName: 'SaaS Admin',
  planCode: 'saas_admin',
  expiresAt: null,
  daysRemaining: null,
  isActive: true,
  seats: { kind: 'unlimited' },
};

/** Stările în care omul lucrează normal în CRM. */
export const ACTIVE_STATES: SubscriptionState[] = ['trial', 'active', 'grace', 'suspended'];

export function useSubscriptionStatus(): {
  data: SubscriptionStatus | null;
  isLoading: boolean;
  refetch: () => void;
} {
  const { dealershipId, role } = useAuth();
  const queryClient = useQueryClient();

  // Real-time watcher: refetch on any change to this dealership's subscription row
  useEffect(() => {
    if (!dealershipId || role === 'saas_admin') return;

    const channel = supabase
      .channel(`subscription-status-${dealershipId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'subscriptions',
          filter: `dealership_id=eq.${dealershipId}`,
        },
        () => {
          queryClient.invalidateQueries({
            queryKey: queryKeys.subscriptionStatus(dealershipId),
          });
          /* 🟥 Şi ce ştie Stripe despre firmă. Când dealerul plăteşte pe site,
             rândul de abonament se schimbă (primeşte `stripe_customer_id`),
             dar `useBillingOverview` ţine răspunsul vechi încă un minut
             (`staleTime: 60_000`). Adică omul tocmai a plătit, iar ecranul îi
             spune încă „abonamentul a fost activat de echipa Primkron, fără
             plată cu cardul" şi îi ascunde butonul spre portal. Aceeaşi
             santinelă vede schimbarea; doar că uita să dea şi vestea asta. */
          queryClient.invalidateQueries({
            queryKey: queryKeys.billingOverview(dealershipId),
          });
          /* 🟥 Și facturile fiscale. Plata reînnoirii schimbă rândul de
             abonament ȘI naște factura lunii; fără vestea asta, omul care
             tocmai a plătit se întoarce pe „Setări → Plan" și citește încă
             „Nicio factură încă" — adică exact hârtia pentru care a venit. */
          queryClient.invalidateQueries({
            queryKey: queryKeys.facturileMeleDeAbonament(dealershipId),
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [dealershipId, role, queryClient]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: queryKeys.subscriptionStatus(dealershipId),
    queryFn: async (): Promise<SubscriptionStatus> => {
      const { data: row, error } = await supabase
        .from('subscriptions')
        .select(
          'id, status, current_period_end, trial_ends_at, subscription_plans(name, code, max_agents)'
        )
        .eq('dealership_id', dealershipId!)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      const sub = row as SubscriptionRow | null;

      if (!sub) {
        return {
          state: 'no_subscription',
          planName: null,
          planCode: null,
          expiresAt: null,
          daysRemaining: null,
          isActive: false,
          seats: { kind: 'unknown' },
        };
      }

      const plan = Array.isArray(sub.subscription_plans)
        ? sub.subscription_plans[0]
        : sub.subscription_plans;

      const state = deriveState(sub);
      const now = new Date();
      const periodEnd = new Date(sub.current_period_end);

      const daysRemaining =
        periodEnd > now ? msToWholeDays(periodEnd.getTime() - now.getTime()) : 0;

      return {
        state,
        planName: plan?.name ?? null,
        planCode: plan?.code ?? null,
        expiresAt: sub.current_period_end,
        daysRemaining,
        isActive: ACTIVE_STATES.includes(state),
        seats: seatLimitFromPlan(plan?.max_agents, !!plan),
      };
    },
    enabled: !!dealershipId && role !== 'saas_admin',
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });

  // saas_admin bypass — return hardcoded active state without querying
  if (role === 'saas_admin') {
    return { data: SAAS_ADMIN_STATUS, isLoading: false, refetch: () => {} };
  }

  return {
    data: data ?? null,
    isLoading,
    refetch: () => {
      refetch();
    },
  };
}
