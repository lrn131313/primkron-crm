import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { aratEroarea } from '@/lib/aratEroarea';
import { SALES_CONTRACT_TYPES } from '@/lib/documentTypeGroups';
import { queryKeys } from '@/lib/queryKeys';
import {
  type CaleDinPanou,
  eProbaDataDeNoi,
  MOTIV_TRANSFER,
  numeleCaii,
} from '@/lib/subscription/probaDataDeNoi';

/**
 * Listele din panoul de administrare arată CLIENŢII, nu şi firma care le vinde.
 *
 * PRIMKRON e de pe 11 aug 2026 un rând în `dealerships` — aşa poate emite facturi
 * de abonament folosind seria, numerotarea şi e-Factura pe care le foloseşte
 * fiecare dealer, fără un modul de facturare paralel. Preţul e că, nefiltrat, s-ar
 * număra pe ea însăşi ca al 12-lea client: în „total dealeri", în raportul de
 * venituri, în lista de dealeri.
 *
 * Constanta e citită de testul `platformaNuSeNumaraSingura`, care se uită la
 * FIECARE interogare pe `dealerships` din fişierul ăsta şi cere ori filtrul ăsta,
 * ori o ţintire pe `id`. O listă de locuri ţinută de mână ar rămâne în urmă la a
 * cincea interogare — s-a mai întâmplat de şapte ori aici.
 */
const FARA_PLATFORMA = false;

// ─── Audit helper ────────────────────────────────────────────────────────────

export async function logAdminAudit(entry: {
  action: string;
  entity_type: string;
  entity_id?: string;
  entity_name?: string;
  reason?: string;
  details?: Record<string, unknown>;
}) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase.from('admin_audit_log').insert({
    admin_id: user.id,
    action: entry.action,
    entity_type: entry.entity_type,
    entity_id: entry.entity_id || null,
    entity_name: entry.entity_name || null,
    details: { ...entry.details, reason: entry.reason || null },
  });
  if (error) {
    console.error('Failed to log admin audit:', error);
  }
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface AdminStats {
  totalDealerships: number;
  activeDealerships: number;
  trialDealerships: number;
  totalUsers: number;
  totalCars: number;
  mrrCents: number | null;
  newDealershipsThisMonth: number;
  alertCounts: {
    emailsBounced: number;
    trialExpiringSoon: number;
    pendingApproval: number;
    templatesPending: number;
    /** Facturi de abonament plătite la Stripe, dar pe care nu le-am putut emite. */
    invoicesFailed: number;
    supportNewTickets: number;
  };
}

export interface DealerWithAccess {
  id: string;
  company_name: string;
  email: string;
  created_at: string;
  is_active: boolean;
  subscription: {
    id: string;
    status: string;
    plan_name: string;
    plan_code: string;
    current_period_end: string;
  } | null;
  onboarding_complete: boolean;
  owner_id: string | null;
  owner_email: string | null;
  user_count: number;
  car_count: number;
}

export interface FeatureDefinition {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_premium: boolean;
  created_at: string;
}

export interface DealershipBasic {
  id: string;
  company_name: string;
  email: string;
  /** Code of the dealer's current subscription plan (basic/premium/enterprise), or null. */
  current_plan_code: string | null;
}

export interface DealershipFeature {
  id: string;
  dealership_id: string;
  feature_code: string;
  enabled: boolean;
  config: Record<string, unknown>;
  notes: string | null;
  enabled_at: string | null;
}

// ─── Queries ─────────────────────────────────────────────────────────────────

export const useAdminStats = () =>
  useQuery({
    queryKey: queryKeys.adminStats,
    queryFn: async (): Promise<AdminStats> => {
      const { data, error } = await supabase.rpc('admin_dashboard_stats');
      if (error) throw error;
      return data as unknown as AdminStats;
    },
    staleTime: 60_000,
  });

export const useAdminDealers = () =>
  useQuery({
    queryKey: queryKeys.adminDealers,
    queryFn: async (): Promise<DealerWithAccess[]> => {
      const { data: dealershipsData, error } = await supabase
        .from('dealerships')
        .select(`
          id, company_name, email, created_at, is_active,
          subscriptions ( id, status, current_period_end, subscription_plans ( name, code ) ),
          onboarding_progress ( is_complete )
        `)
        .is('deleted_at', null)
        .eq('is_platform', FARA_PLATFORMA)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Bulk fetch profiles and cars to avoid N+1 queries
      const dealerIds = (dealershipsData || []).map((d) => d.id);
      const [profilesRes, carsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, dealership_id, email, created_at')
          .in('dealership_id', dealerIds.length > 0 ? dealerIds : ['__none__']),
        supabase
          .from('cars')
          .select('dealership_id')
          .in('dealership_id', dealerIds.length > 0 ? dealerIds : ['__none__']),
      ]);

      const profiles = profilesRes.data || [];
      const cars = carsRes.data || [];

      // Group by dealership_id
      const profilesByDealer = new Map<string, typeof profiles>();
      for (const p of profiles) {
        if (!p.dealership_id) continue;
        const arr = profilesByDealer.get(p.dealership_id) || [];
        arr.push(p);
        profilesByDealer.set(p.dealership_id, arr);
      }

      const carCountByDealer = new Map<string, number>();
      for (const c of cars) {
        if (!c.dealership_id) continue;
        carCountByDealer.set(c.dealership_id, (carCountByDealer.get(c.dealership_id) || 0) + 1);
      }

      return (dealershipsData || []).map((dealer) => {
        const dealerProfiles = profilesByDealer.get(dealer.id) || [];
        // Owner = earliest created profile
        const sorted = [...dealerProfiles].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );

        // Extract subscription info — take the most recent active/trial/suspended one
        const subs = Array.isArray((dealer as Record<string, unknown>).subscriptions)
          ? ((dealer as Record<string, unknown>).subscriptions as Array<Record<string, unknown>>)
          : [];
        const activeSub =
          subs
            .filter((s) => ['trial', 'active', 'suspended', 'grace'].includes(s.status as string))
            .sort(
              (a, b) =>
                new Date(b.current_period_end as string).getTime() -
                new Date(a.current_period_end as string).getTime()
            )[0] ||
          subs[0] || // fallback to any subscription
          null;

        const plan = activeSub?.subscription_plans as { name: string; code: string } | null;

        const onb = Array.isArray((dealer as Record<string, unknown>).onboarding_progress)
          ? (
              (dealer as Record<string, unknown>).onboarding_progress as Array<{
                is_complete: boolean;
              }>
            )[0]
          : ((dealer as Record<string, unknown>).onboarding_progress as {
              is_complete: boolean;
            } | null);

        return {
          id: dealer.id,
          company_name: dealer.company_name,
          email: dealer.email,
          created_at: dealer.created_at,
          // Canonical reconciled flag (same source as admin_dashboard_stats /
          // DealerTable), not the lapsed subscription-status guess.
          is_active: dealer.is_active,
          subscription: activeSub
            ? {
                id: activeSub.id as string,
                status: activeSub.status as string,
                plan_name: plan?.name || 'Necunoscut',
                plan_code: plan?.code || 'basic',
                current_period_end: activeSub.current_period_end as string,
              }
            : null,
          onboarding_complete: !!onb?.is_complete,
          owner_id: sorted[0]?.id || null,
          owner_email: sorted[0]?.email || null,
          user_count: dealerProfiles.length,
          car_count: carCountByDealer.get(dealer.id) || 0,
        };
      });
    },
    staleTime: 30_000,
  });

// ─── Paged dealer list (Slice 5: redesign) ───────────────────────────────────

export interface AdminDealerRow {
  id: string;
  company_name: string;
  cui: string;
  email: string;
  is_active: boolean;
  status: string;
  email_status: string;
  created_at: string;
  current_plan_code: string | null;
  /** Status of the dealer's most-recent active-like subscription (e.g. 'trial').
   *  Used for client-side multi-select status filtering. */
  subscription_status: string | null;
  /**
   * Planul e o PROBĂ dată de noi din panou şi încă merge.
   *
   * Se stinge SINGUR când omul plăteşte pe site: baza mută `motiv` de pe
   * „acordat" pe „plata". Nimeni nu şterge nimic cu mâna.
   */
  proba_data_de_noi: boolean;
  /** Ziua în care se termină perioada — a probei sau a lunii plătite. */
  period_end: string | null;
  users_count: number;
  cars_count: number;
}

export interface DealerFilters {
  q?: string;
  /** Multi-select arrays; a dealer matches if it satisfies ANY selected value
   *  within a filter (plan/status filtered client-side, email server-side). */
  plan?: string[];
  status?: string[];
  email_status?: string[];
  sortBy?: keyof AdminDealerRow;
  sortDir?: 'asc' | 'desc';
}

/**
 * Fetch the FULL non-deleted dealer set in one query. At admin scale (single-digit
 * to low-hundreds) the page filters + sorts + paginates this list client-side
 * (see src/components/admin/dealerListFilter.ts). This keeps the total count
 * correct across pages (the previous server `.range()` + within-page client
 * filter under-counted past page 1) and removes the PostgREST `.or()` search,
 * which 400'd when the term contained a comma.
 */
export function useAllAdminDealers() {
  return useQuery({
    // Keyed UNDER the 'admin' namespace so the dealer mutations'
    // invalidateQueries({ queryKey: queryKeys.admin }) prefix-match reaches it
    // (a bare ['admin-dealers-all'] string would not, leaving the table stale
    // for staleTime after activate/suspend/delete).
    queryKey: [...queryKeys.adminDealers, 'all'] as const,
    queryFn: async (): Promise<AdminDealerRow[]> => {
      const { data, error } = await supabase
        .from('dealerships')
        .select(
          'id, company_name, cui, email, is_active, status, email_status, created_at, subscriptions:subscriptions(plan_id, status, motiv, current_period_end, subscription_plans(code))'
        )
        .is('deleted_at', null)
        .eq('is_platform', FARA_PLATFORMA);
      if (error) throw error;

      return (data ?? []).map((d) => {
        const subsRaw = (d as { subscriptions?: unknown }).subscriptions;
        const subs = Array.isArray(subsRaw)
          ? (subsRaw as Array<{
              plan_id: string | null;
              status: string;
              motiv: string | null;
              current_period_end: string;
              subscription_plans: { code: string } | null;
            }>)
          : [];
        const activeSub =
          subs.find((s) => ['trial', 'active', 'suspended', 'grace'].includes(s.status)) ?? subs[0];
        const planCode = activeSub?.subscription_plans?.code ?? null;
        return {
          id: d.id,
          company_name: d.company_name,
          cui: d.cui,
          email: d.email,
          is_active: d.is_active,
          status: d.status,
          email_status: d.email_status,
          created_at: d.created_at ?? '',
          current_plan_code: planCode,
          subscription_status: activeSub?.status ?? null,
          /* Aceeaşi regulă ca în bază (`e_proba_data_de_noi`), scrisă o dată în
             `@/lib/subscription/probaDataDeNoi` şi ţinută faţă în faţă de o probă. */
          proba_data_de_noi: eProbaDataDeNoi(activeSub ?? null),
          period_end: activeSub?.current_period_end ?? null,
          users_count: 0,
          cars_count: 0,
        };
      });
    },
    staleTime: 30_000,
  });
}

export const useFeatureDefinitions = () =>
  useQuery({
    queryKey: queryKeys.adminFeatures,
    queryFn: async (): Promise<FeatureDefinition[]> => {
      const { data } = await supabase.from('feature_definitions').select('*').order('name');
      return data || [];
    },
    staleTime: 30_000,
  });

export const useAdminDealerships = () =>
  useQuery({
    queryKey: queryKeys.adminDealershipsBasic,
    queryFn: async (): Promise<DealershipBasic[]> => {
      const { data } = await supabase
        .from('dealerships')
        .select(
          'id, company_name, email, subscriptions:subscriptions(status, created_at, subscription_plans(code))'
        )
        .is('deleted_at', null)
        .eq('is_platform', FARA_PLATFORMA)
        .order('company_name');
      return (data ?? []).map((d) => {
        const subsRaw = (d as { subscriptions?: unknown }).subscriptions;
        const subs = Array.isArray(subsRaw)
          ? (subsRaw as Array<{
              status: string;
              created_at: string | null;
              subscription_plans: { code: string } | null;
            }>)
          : [];
        // Most-recent ACTIVE-like subscription only. No fallback to an inactive
        // (cancelled/expired) sub — that would make the Funcționalități matrix
        // show plan-granted features for a churned dealer who no longer has
        // access, diverging from the real dealership_has_feature() check.
        const activeSub = subs
          .filter((s) => ['trial', 'active', 'suspended', 'grace'].includes(s.status))
          .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0];
        return {
          id: d.id,
          company_name: d.company_name,
          email: d.email,
          current_plan_code: activeSub?.subscription_plans?.code ?? null,
        };
      });
    },
    staleTime: 30_000,
  });

export const useDealershipFeatures = () =>
  useQuery({
    queryKey: queryKeys.adminDealershipFeatures,
    queryFn: async (): Promise<DealershipFeature[]> => {
      const { data } = await supabase.from('dealership_features').select('*');
      return (data as DealershipFeature[]) || [];
    },
    staleTime: 30_000,
  });

// ─── Mutations ───────────────────────────────────────────────────────────────

export const useAdminActivate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      userId,
      planCode,
      durationDays,
      calea,
      reason,
      dealerName,
    }: {
      userId: string;
      planCode: string;
      durationDays: number;
      /** Cum plătește firma: `acordat` (gratis) sau `transfer` (prin bancă). */
      calea: CaleDinPanou;
      reason?: string;
      dealerName?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_activate_subscription', {
        p_user_id: userId,
        p_plan_code: planCode,
        p_duration_days: durationDays,
        p_motiv: calea,
      });
      if (error) throw error;
      await logAdminAudit({
        action: 'activate_subscription',
        entity_type: 'dealership',
        entity_name: dealerName,
        reason,
        details: { planCode, durationDays, calea },
      });
      return data;
    },
    onSuccess: () => {
      toast.success('Abonament activat cu succes');
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Eroare la activarea abonamentului');
    },
  });
};

/**
 * Îndreaptă calea plății unui dealer care există deja.
 *
 * 🟥 Toate cele șase abonamente de azi au calea goală, iar factura refuză să se
 * compună pe „nu știu". Fără ecranul ăsta, mesajul de refuz ar trimite omul
 * către o ușă care nu există.
 *
 * Jurnalul îl scrie funcția din bază, nu clientul: o schimbare care ajunge în
 * registru numai dacă browserul mai apucă să trimită încă o cerere nu e un
 * registru, e o speranță.
 */
export const useAdminSchimbaCalea = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ dealershipId, calea }: { dealershipId: string; calea: CaleDinPanou }) => {
      const { data, error } = await supabase.rpc('admin_schimba_calea_platii', {
        p_dealership_id: dealershipId,
        p_motiv: calea,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, { calea }) => {
      toast.success(`Calea plății: ${numeleCaii(calea)}`, {
        description:
          calea === MOTIV_TRANSFER
            ? 'Firma intră pe lista de facturat. Emiți factura după ce intră banii.'
            : 'Firma iese de pe lista de facturat — o probă gratuită nu se facturează.',
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Nu s-a putut schimba calea plății');
    },
  });
};

export const useAdminExtend = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      dealershipId,
      days,
      reason,
      dealerName,
    }: {
      dealershipId: string;
      days: number;
      reason?: string;
      dealerName?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_extend_subscription', {
        p_dealership_id: dealershipId,
        p_days: days,
      });
      if (error) throw error;
      await logAdminAudit({
        action: 'extend_subscription',
        entity_type: 'dealership',
        entity_id: dealershipId,
        entity_name: dealerName,
        reason,
        details: { days },
      });
      return data;
    },
    onSuccess: () => {
      toast.success('Abonament extins cu succes');
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Eroare la extinderea abonamentului');
    },
  });
};

export const useAdminChangePlan = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      dealershipId,
      planCode,
      reason,
      dealerName,
    }: {
      dealershipId: string;
      planCode: string;
      reason?: string;
      dealerName?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_change_plan', {
        p_dealership_id: dealershipId,
        p_plan_code: planCode,
      });
      if (error) throw error;
      await logAdminAudit({
        action: 'change_plan',
        entity_type: 'dealership',
        entity_id: dealershipId,
        entity_name: dealerName,
        reason,
        details: { planCode },
      });
      return data;
    },
    onSuccess: () => {
      toast.success('Plan schimbat cu succes');
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Eroare la schimbarea planului');
    },
  });
};

export const useAdminDeactivate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      dealershipId,
      reason,
      dealerName,
    }: {
      dealershipId: string;
      reason?: string;
      dealerName?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_deactivate_subscription', {
        p_dealership_id: dealershipId,
      });
      if (error) throw error;
      await logAdminAudit({
        action: 'deactivate_subscription',
        entity_type: 'dealership',
        entity_id: dealershipId,
        entity_name: dealerName,
        reason,
      });
      return data;
    },
    onSuccess: () => {
      toast.success('Abonament dezactivat');
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Eroare la dezactivarea abonamentului');
    },
  });
};

export const useDeleteDealership = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      dealershipId,
      companyName,
      reason,
    }: {
      dealershipId: string;
      companyName: string;
      reason?: string;
    }) => {
      // Log audit BEFORE delete (since the entity will be gone after)
      await logAdminAudit({
        action: 'delete_dealership',
        entity_type: 'dealership',
        entity_id: dealershipId,
        entity_name: companyName,
        reason,
      });

      // 1. Call cleanup edge function
      const { error: fnError } = await supabase.functions.invoke('cleanup-dealership-storage', {
        body: {
          type: 'DELETE',
          table: 'dealerships',
          record: null,
          old_record: { id: dealershipId, name: companyName },
        },
      });
      if (fnError) {
        console.error('Edge function error:', fnError);
      }

      // 2. Delete dealership (cascade handles related tables)
      const { error } = await supabase.from('dealerships').delete().eq('id', dealershipId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Dealership șters cu succes', {
        description: 'Toate datele asociate au fost eliminate.',
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
    /* 🟥 Un buton care pică fără explicaţie te face să crezi că e stricat
       produsul. Până azi, ORICE eşec arăta la fel: „Eroare la ștergerea
       dealership-ului". Iar cauza reală era aproape mereu aceeaşi — o masă care
       ţine firma de mânecă fără să cadă odată cu ea (`23503`). Postgres SPUNE
       care e, în `details`; noi aruncam textul.

       Acum masa se numeşte pe ecran. Dacă apare vreodată mesajul ăsta, e o
       legătură nouă căreia i s-a uitat regula de ştergere — se repară în bază,
       nu aici. */
    onError: (error) => {
      const e = error as { code?: string; details?: string | null };
      if (e.code === '23503') {
        const masa = e.details?.match(/table "([^"]+)"/)?.[1];
        toast.error('Ștergerea a fost oprită', {
          description: masa
            ? `Datele din „${masa}" încă țin de această firmă și nu cad odată cu ea.`
            : 'Mai există date legate de firmă care nu cad odată cu ea.',
        });
        return;
      }
      aratEroarea(error, 'Eroare la ștergerea dealership-ului');
    },
  });
};

export const useToggleFeature = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      dealershipId,
      featureCode,
      enabled,
      reason,
      dealerName,
    }: {
      dealershipId: string;
      featureCode: string;
      /** The dealer's CURRENT effective state for this feature; we flip it. */
      enabled: boolean;
      reason?: string;
      dealerName?: string;
    }) => {
      // Grant-extra-only entitlement model: NEVER persist enabled=false. Plan-included
      // features are locked ON in the UI and never reach this mutation. Toggling an
      // extra ON upserts enabled=true; toggling it OFF deletes the override row so
      // access reverts to the plan default. (No "block" state — that path was removed
      // along with the legacy enabled=false rows in migration 20260530130000.)
      const next = !enabled;
      if (next) {
        const { error } = await supabase.from('dealership_features').upsert(
          {
            dealership_id: dealershipId,
            feature_code: featureCode,
            enabled: true,
            enabled_at: new Date().toISOString(),
            enabled_by: user?.id ?? null,
          },
          { onConflict: 'dealership_id,feature_code' }
        );
        if (error) throw error;
      } else {
        // Revoke the extra grant. saas_admin has DELETE via the dealership_features
        // "ALL" RLS policy.
        const { error } = await supabase
          .from('dealership_features')
          .delete()
          .eq('dealership_id', dealershipId)
          .eq('feature_code', featureCode);
        if (error) throw error;
      }
      await logAdminAudit({
        action: next ? 'enable_feature' : 'disable_feature',
        entity_type: 'feature',
        entity_id: dealershipId,
        entity_name: dealerName,
        reason,
        details: { featureCode },
      });
    },
    onSuccess: (_, { enabled }) => {
      toast.success(enabled ? 'Funcționalitate dezactivată' : 'Funcționalitate activată');
      queryClient.invalidateQueries({ queryKey: queryKeys.adminDealershipFeatures });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
    onError: (error) => {
      aratEroarea(error, 'Eroare la actualizarea funcționalității');
    },
  });
};

// ─── Audit Log ───────────────────────────────────────────────────────────────

export interface AuditLogEntry {
  id: string;
  admin_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_name: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AuditLogFilters {
  /** Multi-select; a row matches if its action is ANY of these (server-side `.in()`). */
  action?: string[];
  /** Multi-select; a row matches if its entity_type is ANY of these (server-side `.in()`). */
  entityType?: string[];
  search?: string;
  page?: number;
}

const AUDIT_PAGE_SIZE = 20;

/**
 * Make a free-text term safe inside a PostgREST `.or()` `ilike` value. `.or()`
 * splits its argument on commas and treats parentheses specially, so a comma or
 * paren in the search term used to break the filter (400). Wrapping the value in
 * double quotes fixes that; we escape backslashes and embedded quotes so the
 * quoting itself can't be broken.
 */
function pgOrIlikeTerm(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export const useAuditLog = (filters: AuditLogFilters = {}) =>
  useQuery({
    queryKey: [...queryKeys.adminAuditLog, filters],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase
        .from('admin_audit_log')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false });

      if (filters.action?.length) {
        query = query.in('action', filters.action);
      }
      if (filters.entityType?.length) {
        query = query.in('entity_type', filters.entityType);
      }
      if (filters.search) {
        const t = pgOrIlikeTerm(filters.search);
        query = query.or(`entity_name.ilike."%${t}%",action.ilike."%${t}%"`);
      }

      const page = filters.page || 0;
      query = query.range(page * AUDIT_PAGE_SIZE, (page + 1) * AUDIT_PAGE_SIZE - 1);

      const { data, count, error } = await query;
      if (error) throw error;

      return {
        entries: (data || []) as AuditLogEntry[],
        totalCount: count || 0,
        pageSize: AUDIT_PAGE_SIZE,
      };
    },
    staleTime: 10_000,
  });

export const useLogAdminAction = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (entry: {
      action: string;
      entity_type: string;
      entity_id?: string;
      entity_name?: string;
      details?: Record<string, unknown>;
    }) => {
      const { error } = await supabase.from('admin_audit_log').insert({
        admin_id: user?.id,
        action: entry.action,
        entity_type: entry.entity_type,
        entity_id: entry.entity_id || null,
        entity_name: entry.entity_name || null,
        details: (entry.details ?? {}) as Json,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
  });
};

// ─── System Settings ─────────────────────────────────────────────────────────

export interface SystemSetting {
  key: string;
  value: unknown;
  label: string | null;
  description: string | null;
  updated_at: string;
  updated_by: string | null;
}

export const useSystemSettings = () =>
  useQuery({
    queryKey: queryKeys.adminSystemSettings,
    queryFn: async (): Promise<SystemSetting[]> => {
      const { data, error } = await supabase.from('system_settings').select('*').order('key');
      if (error) throw error;
      return data || [];
    },
    staleTime: 30_000,
  });

export const useUpdateSetting = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ key, value }: { key: string; value: unknown }) => {
      const { error } = await supabase
        .from('system_settings')
        .update({
          value: JSON.parse(JSON.stringify(value)),
          updated_at: new Date().toISOString(),
          updated_by: user?.id,
        })
        .eq('key', key);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Setare actualizată');
      queryClient.invalidateQueries({ queryKey: queryKeys.adminSystemSettings });
    },
    onError: (error) => {
      aratEroarea(error, 'Eroare la actualizarea setării');
    },
  });
};

// ─── Admin Reports (cross-dealership) ────────────────────────────────────────

export interface DealerReportRow {
  id: string;
  company_name: string;
  created_at: string;
  user_count: number;
  car_count: number;
  has_access: boolean;
  is_complete: boolean;
}

export const useAdminReportData = () =>
  useQuery({
    queryKey: queryKeys.adminReports,
    queryFn: async () => {
      // Fetch all dealerships with onboarding. `is_active` is the canonical,
      // reconciled "has a live (non-expired) subscription" flag — the exact
      // signal admin_dashboard_stats / reconcile_dealership_active_status use.
      // We derive has_access from it (NOT from raw subscription status, which
      // ignores current_period_end and over-counts lapsed dealers).
      const { data: dealerships } = await supabase
        .from('dealerships')
        .select(`
          id, company_name, created_at, is_active,
          onboarding_progress ( is_complete )
        `)
        .is('deleted_at', null)
        .eq('is_platform', FARA_PLATFORMA)
        .order('created_at', { ascending: false });

      // Bulk fetch profiles and cars counts
      const dealerIds = (dealerships || []).map((d) => d.id);
      const [profilesRes, carsRes, contractsRes, subsRes, featuresRes, plansRes] =
        await Promise.all([
          // Only active user accounts count as "Utilizatori" — matches the
          // is_active filter in admin_dashboard_stats so the strip total equals
          // the sum of the per-dealer counts shown in the table below.
          supabase
            .from('profiles')
            .select('dealership_id')
            .eq('is_active', true)
            .in('dealership_id', dealerIds.length > 0 ? dealerIds : ['__none__']),
          supabase
            .from('cars')
            .select('dealership_id, status')
            .in('dealership_id', dealerIds.length > 0 ? dealerIds : ['__none__']),
          // `contracts` nu ține doar contracte: ține fiecare document al unei
          // vânzări — ofertă, anexă, GDPR, proces-verbal, formular de test
          // drive — și fiecare moștenește prețul mașinii. Fără filtru, „Venit
          // Total" aduna cinci hârtii ale aceleiași vânzări: 5.621.546 € în loc
          // de 689.196 €, adică de 8,2 ori mai mult.
          //
          // Aceeași cohortă ca `useSignedContracts` din `useReportData.ts`, unde
          // capcana e explicată pe larg. Lista de tipuri vine din
          // `documentTypeGroups`, nu se rescrie aici: o a doua copie se desparte
          // de prima și nimeni n-o vede.
          supabase
            .from('contracts')
            .select('dealership_id, sale_price, created_at')
            .in('dealership_id', dealerIds.length > 0 ? dealerIds : ['__none__'])
            .eq('status', 'signed')
            .in('document_type', SALES_CONTRACT_TYPES)
            .is('deleted_at', null),
          // Active subscriptions per plan, for the plan distribution card.
          supabase
            .from('subscriptions')
            .select('dealership_id, status, plan_id')
            .in('dealership_id', dealerIds.length > 0 ? dealerIds : ['__none__']),
          // Enabled features per dealer, for the module adoption card.
          supabase
            .from('dealership_features')
            .select('feature_code, dealership_id, enabled')
            .eq('enabled', true)
            .in('dealership_id', dealerIds.length > 0 ? dealerIds : ['__none__']),
          supabase.from('subscription_plans').select('id, code, name'),
        ]);

      const profiles = profilesRes.data || [];
      const cars = carsRes.data || [];
      const contracts = contractsRes.data || [];
      const allSubs = subsRes.data || [];
      const enabledFeatures = featuresRes.data || [];
      const plans = plansRes.data || [];

      // Group counts
      const usersByDealer = new Map<string, number>();
      for (const p of profiles) {
        if (!p.dealership_id) continue;
        usersByDealer.set(p.dealership_id, (usersByDealer.get(p.dealership_id) || 0) + 1);
      }

      const carsByDealer = new Map<string, number>();
      const soldByDealer = new Map<string, number>();
      for (const c of cars) {
        if (!c.dealership_id) continue;
        carsByDealer.set(c.dealership_id, (carsByDealer.get(c.dealership_id) || 0) + 1);
        if (c.status === 'sold') {
          soldByDealer.set(c.dealership_id, (soldByDealer.get(c.dealership_id) || 0) + 1);
        }
      }

      const revenueByDealer = new Map<string, number>();
      const contractCountByDealer = new Map<string, number>();
      for (const c of contracts) {
        if (!c.dealership_id) continue;
        revenueByDealer.set(
          c.dealership_id,
          (revenueByDealer.get(c.dealership_id) || 0) + (c.sale_price || 0)
        );
        contractCountByDealer.set(
          c.dealership_id,
          (contractCountByDealer.get(c.dealership_id) || 0) + 1
        );
      }

      // Monthly growth (dealerships created per month, last 12 months)
      const monthlyGrowth: { month: string; count: number }[] = [];
      const now = new Date();
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const count = (dealerships || []).filter((dl) => {
          const created = new Date(dl.created_at);
          return created.getFullYear() === d.getFullYear() && created.getMonth() === d.getMonth();
        }).length;
        monthlyGrowth.push({ month: monthStr, count });
      }

      const dealerRows: (DealerReportRow & {
        sold_count: number;
        revenue: number;
        contract_count: number;
      })[] = (dealerships || []).map((d) => {
        const onb = Array.isArray(d.onboarding_progress)
          ? d.onboarding_progress[0]
          : d.onboarding_progress;
        return {
          id: d.id,
          company_name: d.company_name,
          created_at: d.created_at,
          user_count: usersByDealer.get(d.id) || 0,
          car_count: carsByDealer.get(d.id) || 0,
          sold_count: soldByDealer.get(d.id) || 0,
          revenue: revenueByDealer.get(d.id) || 0,
          contract_count: contractCountByDealer.get(d.id) || 0,
          // Canonical reconciled flag — agrees with admin_dashboard_stats.activeDealerships.
          has_access: d.is_active,
          is_complete: !!onb?.is_complete,
        };
      });

      // Plan distribution — only count subscriptions with a billable status.
      const planById = new Map(plans.map((p) => [p.id, p]));
      const planCounts = new Map<string, { code: string; name: string; count: number }>();
      const activeStatusSet = new Set(['trial', 'active', 'suspended', 'grace']);
      for (const sub of allSubs) {
        if (!activeStatusSet.has(sub.status)) continue;
        const plan = planById.get(sub.plan_id);
        if (!plan) continue;
        const existing = planCounts.get(plan.code);
        if (existing) existing.count += 1;
        else planCounts.set(plan.code, { code: plan.code, name: plan.name, count: 1 });
      }
      const planDistribution = Array.from(planCounts.values()).sort((a, b) => b.count - a.count);

      // Feature adoption — distinct dealers per feature_code (a dealer with
      // duplicate rows shouldn't inflate the share).
      const adoptionMap = new Map<string, Set<string>>();
      for (const row of enabledFeatures) {
        const set = adoptionMap.get(row.feature_code) ?? new Set<string>();
        if (row.dealership_id) set.add(row.dealership_id);
        adoptionMap.set(row.feature_code, set);
      }
      const featureAdoption = Array.from(adoptionMap.entries())
        .map(([code, dealers]) => ({
          code,
          count: dealers.size,
          // % share of total dealers (post-soft-delete filter, matches dealerRows)
          share: dealerRows.length ? Math.round((dealers.size / dealerRows.length) * 100) : 0,
        }))
        .sort((a, b) => b.count - a.count);

      return {
        dealerRows,
        monthlyGrowth,
        planDistribution,
        featureAdoption,
        totals: {
          dealerships: dealerRows.length,
          active: dealerRows.filter((d) => d.has_access).length,
          users: profiles.length,
          cars: cars.length,
          sold: cars.filter((c) => c.status === 'sold').length,
          revenue: contracts.reduce((s, c) => s + (c.sale_price || 0), 0),
          contracts: contracts.length,
        },
      };
    },
    staleTime: 60_000,
  });

// ─── Dealer Detail ───────────────────────────────────────────────────────────
// Moved to src/hooks/useAdminDealerDetail.ts (Slice 6 admin UX polish, 2026-05-27).
// The new hook calls the single admin_dealer_detail RPC envelope instead of
// composing 6 separate selects on the client.

// ─── SaaS Team (Slice C, 2026-05-28) ─────────────────────────────────────────
// Founder-gated grant/revoke of the saas_admin role. The DB trigger
// `_gate_saas_admin_role` enforces the founder check at the row level; these
// hooks are the UI surface. `list_saas_admins` returns ANY saas_admin (so the
// section is browsable by any admin) — only the founder sees the grant/revoke
// affordances and the RPCs actually mutate from their session.

export interface SaasAdmin {
  user_id: string;
  email: string;
  full_name: string;
  is_founder: boolean;
  created_at: string;
}

export const useSaasAdmins = () =>
  useQuery({
    queryKey: queryKeys.adminSaasTeam,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_saas_admins');
      if (error) throw error;
      return (data ?? []) as SaasAdmin[];
    },
    staleTime: 30_000,
  });

export const useGrantSaasAdmin = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (email: string) => {
      const { data, error } = await supabase.rpc('grant_saas_admin', { p_email: email });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminSaasTeam });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
  });
};

export const useRevokeSaasAdmin = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('revoke_saas_admin', { p_user_id: userId });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminSaasTeam });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
  });
};
