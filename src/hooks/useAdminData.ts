import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { queryKeys } from '@/lib/queryKeys';

// ─── Audit helper ────────────────────────────────────────────────────────────

async function logAdminAudit(entry: {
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

export const useRecentDealers = () =>
  useQuery({
    queryKey: queryKeys.adminRecentDealers,
    queryFn: async () => {
      const { data } = await supabase
        .from('dealerships')
        .select('id, company_name, created_at')
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(5);
      return data || [];
    },
    staleTime: 30_000,
  });

export const useAdminDealers = () =>
  useQuery({
    queryKey: queryKeys.adminDealers,
    queryFn: async (): Promise<DealerWithAccess[]> => {
      const { data: dealershipsData, error } = await supabase
        .from('dealerships')
        .select(`
          id, company_name, email, created_at,
          subscriptions ( id, status, current_period_end, subscription_plans ( name, code ) ),
          onboarding_progress ( is_complete )
        `)
        .is('deleted_at', null)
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
        const hasActiveSub =
          activeSub &&
          ['trial', 'active', 'suspended', 'grace'].includes(activeSub.status as string);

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
          is_active: !!hasActiveSub,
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
  users_count: number;
  cars_count: number;
}

export interface DealerFilters {
  q?: string;
  plan?: string;
  status?: string;
  email_status?: string;
  sortBy?: keyof AdminDealerRow;
  sortDir?: 'asc' | 'desc';
}

const DEALER_DB_SORT_COLS = new Set<keyof AdminDealerRow>([
  'company_name',
  'cui',
  'email',
  'is_active',
  'status',
  'email_status',
  'created_at',
]);

export function useAdminDealersPaged(filters: DealerFilters, page = 0, pageSize = 20) {
  return useQuery({
    queryKey: ['admin-dealers-paged', filters, page, pageSize] as const,
    queryFn: async (): Promise<{ rows: AdminDealerRow[]; total: number }> => {
      // Trial filter requires an inner join + WHERE on subscriptions.status,
      // since "trial" lives on subscriptions, not on dealerships.is_active.
      const subsRelation =
        filters.status === 'trial'
          ? 'subscriptions:subscriptions!inner(plan_id, status, subscription_plans(code))'
          : 'subscriptions:subscriptions(plan_id, status, subscription_plans(code))';

      let query = supabase
        .from('dealerships')
        .select(
          `id, company_name, cui, email, is_active, status, email_status, created_at, ${subsRelation}`,
          { count: 'exact' }
        )
        .is('deleted_at', null)
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (filters.q) {
        const term = filters.q.replace(/[%_]/g, '\\$&');
        query = query.or(`company_name.ilike.%${term}%,cui.ilike.%${term}%,email.ilike.%${term}%`);
      }
      if (filters.status === 'active') query = query.eq('is_active', true);
      if (filters.status === 'pending') query = query.eq('is_active', false);
      if (filters.status === 'trial') {
        // Filter on the embedded subscriptions table via PostgREST resource embedding.
        query = query.eq('subscriptions.status', 'trial');
      }
      if (filters.email_status) query = query.eq('email_status', filters.email_status);

      const sortCol = filters.sortBy ?? 'created_at';
      const ascending = filters.sortDir === 'asc';
      if (DEALER_DB_SORT_COLS.has(sortCol)) {
        query = query.order(sortCol, { ascending });
      } else {
        query = query.order('created_at', { ascending: false });
      }

      const { data, error, count } = await query;
      if (error) throw error;

      const rows: AdminDealerRow[] = (data ?? []).map((d) => {
        const subsRaw = (d as { subscriptions?: unknown }).subscriptions;
        const subs = Array.isArray(subsRaw)
          ? (subsRaw as Array<{
              plan_id: string | null;
              status: string;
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
          users_count: 0,
          cars_count: 0,
        };
      });

      const filtered = filters.plan
        ? rows.filter((r) => r.current_plan_code === filters.plan)
        : rows;

      // When plan filter is active, the DB `count` reflects pre-filter total —
      // use filtered.length so the footer + pagination math match what the
      // user actually sees (small-N trade-off accepted per spec).
      const total = filters.plan ? filtered.length : (count ?? rows.length);

      return { rows: filtered, total };
    },
    placeholderData: keepPreviousData,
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
      reason,
      dealerName,
    }: {
      userId: string;
      planCode: string;
      durationDays: number;
      reason?: string;
      dealerName?: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_activate_subscription', {
        p_user_id: userId,
        p_plan_code: planCode,
        p_duration_days: durationDays,
      });
      if (error) throw error;
      await logAdminAudit({
        action: 'activate_subscription',
        entity_type: 'dealership',
        entity_name: dealerName,
        reason,
        details: { planCode, durationDays },
      });
      return data;
    },
    onSuccess: () => {
      toast.success('Abonament activat cu succes');
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la activarea abonamentului');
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
      toast.error(error.message || 'Eroare la extinderea abonamentului');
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
      toast.error(error.message || 'Eroare la schimbarea planului');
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
      toast.error(error.message || 'Eroare la dezactivarea abonamentului');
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
    onError: () => {
      toast.error('Eroare la ștergerea dealership-ului');
    },
  });
};

export const useCreateFeature = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (feature: {
      code: string;
      name: string;
      description: string | null;
      is_premium: boolean;
    }) => {
      const { error } = await supabase.from('feature_definitions').insert({
        code: feature.code.toLowerCase().replace(/\s+/g, '_'),
        name: feature.name,
        description: feature.description,
        is_premium: feature.is_premium,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Feature creat cu succes');
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
    },
    onError: (error: Error & { code?: string }) => {
      if (error.code === '23505') {
        toast.error('Un feature cu acest cod există deja');
      } else {
        toast.error('Eroare la crearea feature-ului');
      }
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
      planGrants,
      reason,
      dealerName,
    }: {
      dealershipId: string;
      featureCode: string;
      enabled: boolean;
      /** Whether the dealer's plan already grants this feature. When the new
       *  state would match the plan default, the explicit override row is
       *  DELETED rather than written — overrides exist only when they DIVERGE
       *  from the plan, so none survive a later plan up/downgrade. */
      planGrants?: boolean;
      reason?: string;
      dealerName?: string;
    }) => {
      // `enabled` is the dealer's CURRENT effective state; we want the opposite.
      const next = !enabled;
      if (planGrants !== undefined && next === planGrants) {
        // Target equals the plan default → no override needed; drop any explicit
        // row so access tracks the plan (prevents stale overrides that would
        // otherwise grant/deny access after a plan change). saas_admin has DELETE
        // via the dealership_features "ALL" RLS policy.
        const { error } = await supabase
          .from('dealership_features')
          .delete()
          .eq('dealership_id', dealershipId)
          .eq('feature_code', featureCode);
        if (error) throw error;
      } else {
        // Override DIVERGES from the plan → persist it explicitly. Upsert in both
        // directions so a plan-granted feature with no prior row can be blocked
        // (enabled=false) in a single click — the "Blocat manual" state.
        // enabled_at/enabled_by are nullable (history lives in admin_audit_log).
        const { error } = await supabase.from('dealership_features').upsert(
          {
            dealership_id: dealershipId,
            feature_code: featureCode,
            enabled: next,
            enabled_at: next ? new Date().toISOString() : null,
            enabled_by: next ? (user?.id ?? null) : null,
          },
          { onConflict: 'dealership_id,feature_code' }
        );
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
      toast.success(enabled ? 'Feature dezactivat' : 'Feature activat');
      queryClient.invalidateQueries({ queryKey: queryKeys.adminDealershipFeatures });
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAuditLog });
    },
    onError: () => {
      toast.error('Eroare la actualizarea feature-ului');
    },
  });
};

export const useToggleFeatureForAll = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      featureCode,
      enable,
      dealershipIds,
    }: {
      featureCode: string;
      enable: boolean;
      dealershipIds: string[];
    }) => {
      if (enable) {
        const inserts = dealershipIds.map((id) => ({
          dealership_id: id,
          feature_code: featureCode,
          enabled: true,
          enabled_at: new Date().toISOString(),
          enabled_by: user?.id,
        }));
        const { error } = await supabase
          .from('dealership_features')
          .upsert(inserts, { onConflict: 'dealership_id,feature_code' });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('dealership_features')
          .update({ enabled: false })
          .eq('feature_code', featureCode)
          .in('dealership_id', dealershipIds);
        if (error) throw error;
      }
    },
    onSuccess: (_, { enable }) => {
      toast.success(
        enable ? 'Feature activat pentru toți dealerii' : 'Feature dezactivat pentru toți dealerii'
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.adminDealershipFeatures });
    },
    onError: () => {
      toast.error('Eroare la actualizare');
    },
  });
};

export const useDeleteFeature = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ featureId, featureCode }: { featureId: string; featureCode: string }) => {
      // Delete assignments first
      const { error: assignError } = await supabase
        .from('dealership_features')
        .delete()
        .eq('feature_code', featureCode);
      if (assignError) throw assignError;

      // Delete definition
      const { error } = await supabase.from('feature_definitions').delete().eq('id', featureId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Feature șters cu succes');
      queryClient.invalidateQueries({ queryKey: queryKeys.admin });
    },
    onError: () => {
      toast.error('Eroare la ștergerea feature-ului');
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
  action?: string;
  entityType?: string;
  search?: string;
  page?: number;
}

const AUDIT_PAGE_SIZE = 20;

export const useAuditLog = (filters: AuditLogFilters = {}) =>
  useQuery({
    queryKey: [...queryKeys.adminAuditLog, filters],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase
        .from('admin_audit_log')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false });

      if (filters.action) {
        query = query.eq('action', filters.action);
      }
      if (filters.entityType) {
        query = query.eq('entity_type', filters.entityType);
      }
      if (filters.search) {
        query = query.or(`entity_name.ilike.%${filters.search}%,action.ilike.%${filters.search}%`);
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
    onError: () => {
      toast.error('Eroare la actualizarea setării');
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
      // Fetch all dealerships with onboarding
      const { data: dealerships } = await supabase
        .from('dealerships')
        .select(`
          id, company_name, created_at,
          subscriptions ( status ),
          onboarding_progress ( is_complete )
        `)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });

      // Bulk fetch profiles and cars counts
      const dealerIds = (dealerships || []).map((d) => d.id);
      const [profilesRes, carsRes, contractsRes, subsRes, featuresRes, plansRes] =
        await Promise.all([
          supabase
            .from('profiles')
            .select('dealership_id')
            .in('dealership_id', dealerIds.length > 0 ? dealerIds : ['__none__']),
          supabase
            .from('cars')
            .select('dealership_id, status')
            .in('dealership_id', dealerIds.length > 0 ? dealerIds : ['__none__']),
          supabase
            .from('contracts')
            .select('dealership_id, sale_price, created_at')
            .in('dealership_id', dealerIds.length > 0 ? dealerIds : ['__none__']),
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
        const subs = Array.isArray((d as Record<string, unknown>).subscriptions)
          ? ((d as Record<string, unknown>).subscriptions as Array<{ status: string }>)
          : [];
        const hasActiveSub = subs.some((s) =>
          ['trial', 'active', 'suspended', 'grace'].includes(s.status)
        );
        return {
          id: d.id,
          company_name: d.company_name,
          created_at: d.created_at,
          user_count: usersByDealer.get(d.id) || 0,
          car_count: carsByDealer.get(d.id) || 0,
          sold_count: soldByDealer.get(d.id) || 0,
          revenue: revenueByDealer.get(d.id) || 0,
          contract_count: contractCountByDealer.get(d.id) || 0,
          has_access: hasActiveSub,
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
