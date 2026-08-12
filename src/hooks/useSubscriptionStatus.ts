import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { type SeatLimit, seatLimitFromPlan } from '@/lib/subscription/seats';

export type SubscriptionState =
  | 'no_subscription' // No dealership or no subscription row
  | 'trial' // Trial active
  | 'active' // Paid + active
  | 'grace' // 0-7 days after current_period_end (full access + warning)
  | 'suspended' // Payment retry in progress (within grace period; else expired)
  | 'expired'; // Blocked — after grace period

export interface SubscriptionStatus {
  state: SubscriptionState;
  planName: string | null;
  planCode: string | null;
  expiresAt: string | null; // current_period_end
  graceEndsAt: string | null; // current_period_end + 7 days
  daysRemaining: number | null; // days until current_period_end
  daysGraceRemaining: number | null; // days until grace ends
  isActive: boolean; // has full CRM access (trial, active, grace, suspended-within-grace)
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
 * ⚠️ Regula asta trăieşte în patru locuri: aici, în declanşatorul din bază
 * (`trg_abonamentul_cere_dovada_platii`), în oglinda de administrare
 * (`deriveSubscriptionDisplay.ts`) şi în site (`acces-aplicatie.ts`). Testul de
 * lângă acest fişier o prinde pe asta; celelalte îşi au testele lor.
 */
export function deriveState(
  sub: { status: string; current_period_end: string } | null
): SubscriptionState {
  if (!sub) return 'no_subscription';

  const now = new Date();
  const periodEnd = new Date(sub.current_period_end);
  const graceEnd = new Date(periodEnd.getTime() + 7 * 24 * 60 * 60 * 1000);

  if (sub.status === 'expired') return 'expired';

  // Suspended: treat as grace if within grace period, else expired
  if (sub.status === 'suspended') {
    if (now < graceEnd) return 'suspended';
    return 'expired';
  }

  // Cancelled with access remaining
  if (sub.status === 'cancelled') {
    if (now < graceEnd) return 'grace';
    return 'expired';
  }

  // Trial or active
  if (sub.status === 'trial' || sub.status === 'active') {
    if (now < periodEnd) return sub.status === 'trial' ? 'trial' : 'active';
    if (now < graceEnd) return 'grace';
    return 'expired';
  }

  return 'expired';
}

function msToWholeDays(ms: number): number {
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

const SAAS_ADMIN_STATUS: SubscriptionStatus = {
  state: 'active',
  planName: 'SaaS Admin',
  planCode: 'saas_admin',
  expiresAt: null,
  graceEndsAt: null,
  daysRemaining: null,
  daysGraceRemaining: null,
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
          graceEndsAt: null,
          daysRemaining: null,
          daysGraceRemaining: null,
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
      const graceEnd = new Date(periodEnd.getTime() + 7 * 24 * 60 * 60 * 1000);

      const daysRemaining =
        periodEnd > now ? msToWholeDays(periodEnd.getTime() - now.getTime()) : 0;
      const daysGraceRemaining =
        graceEnd > now ? msToWholeDays(graceEnd.getTime() - now.getTime()) : 0;

      return {
        state,
        planName: plan?.name ?? null,
        planCode: plan?.code ?? null,
        expiresAt: sub.current_period_end,
        graceEndsAt: graceEnd.toISOString(),
        daysRemaining,
        daysGraceRemaining,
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
