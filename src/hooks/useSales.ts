import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { toast } from 'sonner';
import type { DeleteBlocker } from '@/components/shared/DeleteBlockersList';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';
import { logActivity } from '@/lib/activityLogger';
import {
  type DualShapeContext,
  mergeServerRow,
  rollbackPatch,
  snapshotAndPatch,
} from '@/lib/cache/dualShapeOptimisticUpdate';
import { queryKeys } from '@/lib/queryKeys';
import { grupeazaPeGaleti } from '@/lib/stergere/fisiereDeScos';
import type { ImpactDeStergereBrut } from '@/lib/stergere/impactDeStergere';
import { translateDbError } from '@/lib/translateDbError';
import { useAuth } from './useAuth';

export type Sale = Tables<'sales'>;
export type SaleInsert = TablesInsert<'sales'>;
export type SaleUpdate = TablesUpdate<'sales'>;

export interface SalesFilters {
  search?: string;
  status?: string[];
  financialStatus?: string[];
  agentId?: string;
  agentIds?: string[];
  dateFrom?: string;
  dateTo?: string;
}

// e-Transport fields are now part of the generated Sale type — keep this
// type alias for callers that import it explicitly.
export type SaleEtransportFields = Pick<
  Sale,
  | 'etransport_uit'
  | 'etransport_status'
  | 'etransport_upload_id'
  | 'etransport_error'
  | 'etransport_sent_at'
  | 'etransport_data'
>;

export interface SaleWithRelations extends Sale {
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string | null;
    email: string | null;
    cnp: string | null;
    cui: string | null;
    representative_cnp: string | null;
    representative_id_series: string | null;
    representative_id_number: string | null;
    representative_first_name: string | null;
    representative_last_name: string | null;
    city: string | null;
    county: string | null;
    lead_status: string | null;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    stock_number: string;
    vin: string | null;
    status: string | null;
    vehicle_condition: string | null;
    horsepower: number | null;
    fuel_type: string | null;
    transmission: string | null;
    mileage: number | null;
    list_price: number | null;
    primary_image_url: string | null;
  } | null;
  agent: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

/**
 * Cum ARATĂ o stare de vânzare: eticheta românească, culoarea, probabilitatea.
 *
 * ⚠️ Nu ăsta e adevărul despre CE stări există. Vocabularul — cel copiat din
 * lacătul bazei — plus întrebarea „s-a terminat afacerea?" stau în
 * `@/lib/sales/saleStatus`: `SALE_STATUSES` (valori), `OPEN_SALE_STATUSES`,
 * `CLOSED_SALE_STATUSES`. Lista de aici e doar hainele lor.
 *
 * 🟥 Numele se bat cap în cap cu bună ştiinţă până la un viitor redenumit: sunt
 * DOUĂ constante `SALE_STATUSES`, una aici (obiecte) şi una acolo (şiruri). Pe
 * 15 aug 2026 asta m-a costat: n-am văzut modulul canonic şi era să scriu a
 * treia listă. Dacă ai nevoie de valori, importă din `@/lib/sales/saleStatus`.
 */
type StareVanzare = {
  value: string;
  label: string;
  color: string;
  probability: number;
};

export const SALE_STATUSES = [
  // Pre-decision stages
  {
    value: 'prospect',
    label: 'Prospect',
    color:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-950 dark:text-slate-300 dark:border-slate-800',
    probability: 10,
  },
  {
    value: 'calificat',
    label: 'Calificat',
    color:
      'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800',
    probability: 25,
  },
  {
    value: 'oferta',
    label: 'Ofertă',
    color:
      'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800',
    probability: 50,
  },
  {
    value: 'negociere',
    label: 'Negociere',
    color:
      'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800',
    probability: 75,
  },
  // Post-decision stages (new flow). Inventory cascade:
  //   castigat          → car=reserved      (soft hold, verbal yes / deposit)
  //   contract_semnat   → car=sold_pending  (firm hold, CVCS signed)
  //   pregatire_livrare → car=sold_pending  (firm hold, docs/payment)
  //   livrat            → car=sold          (delivered, sold_to + sold_at set)
  {
    value: 'castigat',
    label: 'Câștigat',
    color:
      'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
    probability: 90,
  },
  {
    value: 'contract_semnat',
    label: 'Contract semnat',
    color:
      'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800',
    probability: 93,
  },
  {
    value: 'pregatire_livrare',
    label: 'Pregătire livrare',
    color:
      'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:border-teal-800',
    probability: 95,
  },
  {
    value: 'livrat',
    label: 'Livrat',
    color:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
    probability: 100,
  },
  {
    value: 'pierdut',
    label: 'Pierdut',
    color:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
    probability: 0,
  },
] as const satisfies readonly StareVanzare[];

export const LOST_REASONS = [
  { value: 'pret', label: 'Preț prea mare' },
  { value: 'finantare_refuzata', label: 'Finanțare refuzată' },
  { value: 'concurenta', label: 'A ales concurența' },
  { value: 'amanat', label: 'A amânat achiziția' },
  { value: 'indisponibil', label: 'Vehicul indisponibil' },
  { value: 'alt_motiv', label: 'Alt motiv' },
] as const;

// Reasons surfaced when a sale enters `pierdut` AFTER a CVCS/CVC-cadru
// contract was already signed. Semantically different from pre-contract loss
// — these are post-decision regressions with legal/financial implications.
export const POST_CONTRACT_LOST_REASONS = [
  { value: 'returnare_client', label: 'Client a returnat avansul' },
  { value: 'finantare_picata', label: 'Finanțare picată / refuzată' },
  { value: 'defect_descoperit', label: 'Defect descoperit la inspecție' },
  { value: 'neîndeplinire_conditii', label: 'Neîndeplinire condiții contract' },
  { value: 'eroare_inregistrare', label: 'Eroare de înregistrare' },
  { value: 'alt_motiv_post_contract', label: 'Alt motiv' },
] as const;

// Reasons surfaced when an owner/admin reverts a `livrat` sale back to
// `pregatire_livrare`. Clerical undo — short-window correction. Different
// from a fiscal/legal return (storno workflow, future Slice).
export const UNDO_DELIVERY_REASONS = [
  { value: 'eroare_inregistrare', label: 'Status setat greșit' },
  { value: 'livrare_amanata', label: 'Livrare amânată (mașina nu a plecat)' },
  { value: 'defect_descoperit_imediat', label: 'Defect descoperit imediat la predare' },
  { value: 'alt_motiv_undo', label: 'Alt motiv' },
] as const;

export const FINANCIAL_STATUSES = [
  {
    value: 'unpaid',
    label: 'Neachitat',
    color:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
  {
    value: 'partial',
    label: 'Parțial',
    color:
      'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  {
    value: 'fully_paid',
    label: 'Integral',
    color:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  },
] as const;

export function getStatusLabel(status: string) {
  return SALE_STATUSES.find((s) => s.value === status)?.label || status;
}

export function getFinancialLabel(financial: string) {
  return FINANCIAL_STATUSES.find((s) => s.value === financial)?.label || financial;
}

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const SALE_DETAIL_SELECT = `*,
  customer:customers!customer_id(
    id,
    first_name,
    last_name,
    company_name,
    customer_type,
    phone,
    email,
    cnp,
    cui,
    representative_cnp,
    representative_id_series,
    representative_id_number,
    representative_first_name,
    representative_last_name,
    city,
    county,
    lead_status
  ),
  car:cars!car_id(
    id,
    make,
    model,
    year,
    stock_number,
    vin,
    status,
    vehicle_condition,
    horsepower,
    fuel_type,
    transmission,
    mileage,
    list_price,
    primary_image_url
  ),
  agent:profiles!fk_sale_agent(
    id,
    full_name,
    avatar_url
  )`;

export function useSaleById(id?: string) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: queryKeys.sale(id, dealershipId),
    queryFn: async () => {
      if (!id || !dealershipId) return null;
      const { data, error } = await supabase
        .from('sales')
        .select(SALE_DETAIL_SELECT)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .single();
      if (error) throw error;
      return data as SaleWithRelations;
    },
    enabled: !!id && !!dealershipId,
  });
}

export function useCreateSale() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  return useMutation({
    mutationFn: async (input: Omit<SaleInsert, 'dealership_id'>) => {
      if (!dealershipId || !profile?.id) {
        throw new Error('Utilizator neautentificat');
      }

      // V-M27 — role gate dropped. Aliniat cu Customer/TestDrive/Pipeline:
      // orice utilizator autentificat din dealership poate crea o vânzare
      // manuală. RLS server-side gate-uiește cross-tenancy.
      const insertData: SaleInsert = {
        ...input,
        dealership_id: dealershipId,
      };

      const { data, error } = await supabase.from('sales').insert(insertData).select().single();

      if (error) {
        throw new Error(translateDbError(error.message || 'Nu s-a putut crea vânzarea.'));
      }

      return data;
    },
    onSuccess: (data) => {
      toast.success('Vânzare creată.');
      // V-M22 — invalidate FIRST, log activity in fire-and-forget mode.
      invalidateSaleCaches(queryClient, data);
      if (profile) {
        void logActivity({
          actionType: 'sale_created',
          entityType: 'sale',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: `Vânzare creată: ${getStatusLabel(data.status)}`,
        }).catch(() => {});
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut crea vânzarea.');
    },
  });
}

// Fields the client may NEVER overwrite via useUpdateSaleMutation. Server-side
// triggers + RLS enforce most of these; the whitelist guard is belt-and-suspenders
// so we fail fast in dev with a meaningful error instead of round-tripping a
// silently-rejected update.
const SALE_IMMUTABLE_FIELDS = [
  'dealership_id',
  'id',
  'added_by',
  'created_at',
  'deleted_at',
] as const;

function invalidateSaleCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  data: { id: string; customer_id: string | null; car_id: string | null }
) {
  queryClient.invalidateQueries({ queryKey: queryKeys.sales });
  // Use the single-key prefix so we hit every (id, dealershipId) variant the
  // factory could have produced — Etransport hooks etc. invalidate the same way.
  queryClient.invalidateQueries({ queryKey: queryKeys.salePrefix });
  queryClient.invalidateQueries({ queryKey: queryKeys.saleActivityLog(data.id) });
  if (data.customer_id) {
    queryClient.invalidateQueries({ queryKey: queryKeys.customerSales(data.customer_id) });
    queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(data.customer_id) });
  }
  if (data.car_id) {
    queryClient.invalidateQueries({ queryKey: queryKeys.carSale(data.car_id) });
    queryClient.invalidateQueries({ queryKey: queryKeys.carSales(data.car_id) });
    queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
    queryClient.invalidateQueries({ queryKey: queryKeys.carPipelineDeals(data.car_id) });
  }
  // Pipeline-ul se poate schimba fără ca aplicația să fi cerut-o: trigger-ul
  // `fn_vanzarea_inchide_dealul_deschis` din bază trece pe „Câștigat" dealul
  // deschis cu aceeași pereche client+mașină. Fără rândul ăsta, tabla din
  // Pipeline ar arăta mai departe „Negociere" pentru o mașină deja vândută,
  // până la o reîncărcare a paginii.
  queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
  // Reports cache — match by prefix so every (role, profileId) variant clears.
  queryClient.invalidateQueries({ queryKey: ['sales-report-raw'] });
  // KPI cache — same prefix story so the count cards on /vanzari refresh
  // on every create/update/delete regardless of (role, profileId, branch).
  queryClient.invalidateQueries({ queryKey: queryKeys.salesKpisPrefix });
}

export function useUpdateSaleMutation() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  // V-M15 — optimistic-cache keys. Both shapes are prefix-matched so every
  // (role, branch, filters) variant of the list cache gets patched.
  // useSales:           ['sales', dealershipId, ...]
  // useSalesPaginated:  ['sales', 'paginated', dealershipId, ...]
  const flatKey = [...queryKeys.sales, dealershipId] as const;
  const paginatedKey = [...queryKeys.sales, 'paginated', dealershipId] as const;

  return useMutation({
    mutationFn: async ({
      id,
      version,
      ...updates
    }: SaleUpdate & { id: string; version?: number }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // V-M2 / V-S8 — reject immutable fields client-side.
      for (const field of SALE_IMMUTABLE_FIELDS) {
        if (field in updates) {
          throw new Error(`Câmp imutabil: ${field}`);
        }
      }

      // V-FSM — status changes MUST route through change_sale_status RPC
      // (matrix validation + role gating + audit ledger + bypass flag for
      // the BEFORE UPDATE blocking trigger). Strip status here, do the RPC
      // first, then continue with the regular UPDATE for the remaining
      // fields. Same-status updates are skipped (RPC returns noop anyway).
      const targetStatus = updates.status as string | undefined;
      if (targetStatus) {
        const { data: current } = await supabase
          .from('sales')
          .select('status')
          .eq('id', id)
          .eq('dealership_id', dealershipId)
          .maybeSingle();
        if (current && current.status !== targetStatus) {
          const { error: rpcError } = await supabase.rpc('change_sale_status', {
            p_sale_id: id,
            p_target_status: targetStatus,
            p_expected_version: version ?? null,
          });
          if (rpcError) {
            throw new Error(rpcError.message);
          }
        }
        // Remove status from the field-update payload regardless.
        delete (updates as Record<string, unknown>).status;
      }

      // If nothing else changed, return early to skip an empty UPDATE.
      if (Object.keys(updates).length === 0) {
        const { data: fresh, error: fetchErr } = await supabase
          .from('sales')
          .select()
          .eq('id', id)
          .eq('dealership_id', dealershipId)
          .single();
        if (fetchErr) throw new Error(translateDbError(fetchErr.message));
        return fresh;
      }

      const payload = version != null ? { ...updates, version: version + 1 } : updates;

      const { data, error } = await supabase
        .from('sales')
        .update(payload)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .select()
        .single();

      if (error) {
        // P0001 e codul default pentru RAISE EXCEPTION (incl. validate_delivery,
        // restrict_financial_secured, etc.) — checking ONLY codul ar masca toate
        // sub același mesaj de "modificată de alt utilizator". Detectăm
        // optimistic_lock prin string match exact pe mesajul ridicat de
        // fn_sales_optimistic_lock; restul P0001 trec prin translateDbError ca
        // să surface cauza reală (ex. "PDI necompletat").
        const isOptimisticConflict = !!error.message?.includes('Conflict: sale was modified');
        if (isOptimisticConflict) {
          throw new Error(
            'Vânzarea a fost modificată de alt utilizator. Reîncarcă pagina și încearcă din nou.'
          );
        }
        throw new Error(translateDbError(error.message || 'Nu s-a putut actualiza vânzarea.'));
      }

      return data;
    },
    // V-M15 — optimistic patch: instant UI feedback on status changes,
    // checklist toggles, financing edits. Roll back on error.
    onMutate: async ({
      id,
      version: _version,
      ...updates
    }): Promise<DualShapeContext<SaleWithRelations>> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      return snapshotAndPatch<SaleWithRelations>(queryClient, {
        flatKey,
        paginatedKey,
        id,
        patch: updates as Partial<SaleWithRelations>,
      });
    },
    onSuccess: (data) => {
      if (!data) return;
      // Merge server response into the optimistic row so server-computed fields
      // (updated_at, version bump, joined relations) replace the stale local copy.
      mergeServerRow<SaleWithRelations>(queryClient, {
        flatKey,
        paginatedKey,
        id: data.id,
        row: data as Partial<SaleWithRelations>,
      });
      // V-M22 — invalidate sub-caches the optimistic merge doesn't touch
      // (sale(id), activity logs, customer/car cross-references, KPI counts).
      invalidateSaleCaches(queryClient, data);
      if (profile) {
        void logActivity({
          actionType: 'sale_updated',
          entityType: 'sale',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: `Vânzare actualizată: ${getStatusLabel(data.status)}`,
        }).catch(() => {
          // Activity log is best-effort; never block the user on a logging failure.
        });
      }
    },
    onError: (error, _vars, context) => {
      const ctx = context as DualShapeContext<SaleWithRelations> | undefined;
      if (ctx) rollbackPatch<SaleWithRelations>(queryClient, ctx);
      toast.error(error.message || 'Nu s-a putut actualiza vânzarea.');
    },
  });
}

// Forma o dictează baza (`get_sale_delete_impact`), nu o listă scrisă de mână
// aici — vezi `src/lib/stergere/impactDeStergere.ts`.

/** Preview counts shown in the delete confirmation dialog. Cheap RPC, only
 *  fetched when the dialog opens. */
export function useSaleDeleteImpact(saleId: string | null) {
  return useQuery({
    queryKey: ['sale-delete-impact', saleId],
    enabled: !!saleId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<ImpactDeStergereBrut> => {
      if (!saleId) throw new Error('saleId required');
      const { data, error } = await supabase.rpc('get_sale_delete_impact', {
        p_sale_id: saleId,
      });
      if (error) throw error;
      return data as ImpactDeStergereBrut;
    },
  });
}

export function useSaleDeleteBlockers(saleId: string | null) {
  return useQuery({
    queryKey: ['sale-delete-blockers', saleId],
    enabled: !!saleId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<DeleteBlocker[]> => {
      if (!saleId) throw new Error('saleId required');
      const { data, error } = await supabase.rpc('get_sale_delete_blockers', {
        p_sale_id: saleId,
      });
      if (error) throw error;
      return (data ?? []) as unknown as DeleteBlocker[];
    },
  });
}

export function useDeleteSaleMutation() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      // V-M3 (replaced) — hard-delete via `delete_sale_cascade` RPC. The RPC
      // gates by dealership (INV-54), hard-deletes tasks + communication_logs
      // that reference the sale, then DELETEs the sale row (CASCADE wipes
      // payments/notes/documents). Invoices and activity_log entries auto-NULL
      // their sale_id (legal retention + audit trail).
      //
      // 🟥 Fișierele NU le mai șterge baza. Încerca — `DELETE FROM
      // storage.objects` — și paznicul Supabase o refuza de fiecare dată, iar
      // funcția prindea refuzul și scria `-1`. Jurnalul din 13 mai 2026 încă
      // ține mărturisirea. Acum baza doar ADUNĂ căile și le dă aici, unde chiar
      // se poate șterge.
      const { data, error } = await supabase.rpc('delete_sale_cascade', {
        p_sale_id: id,
      });
      if (error) throw error;

      // Întâi rândul, apoi fișierele — abia acum se știu căile. O eroare de
      // depozit lasă doar fișiere orfane, deci se raportează, nu se aruncă în
      // fața omului o ștergere care a reușit.
      const peGaleti = grupeazaPeGaleti((data as { fisiere?: unknown } | null)?.fisiere);
      for (const [galeata, cai] of peGaleti) {
        const { error: eroareDepozit } = await supabase.storage.from(galeata).remove(cai);
        if (eroareDepozit && typeof window !== 'undefined' && window.Sentry?.captureException) {
          window.Sentry.captureException(eroareDepozit, {
            extra: { phase: 'delete_sale.storage_remove', saleId: id, galeata },
          });
        }
      }

      return { id, counts: data as ImpactDeStergereBrut };
    },
    onSuccess: ({ id, counts }) => {
      // V-M4 — invalidate the same cross-cache set as create/update.
      invalidateSaleCaches(queryClient, { id, customer_id: null, car_id: null });
      // RPC also writes activity_log internally, so no extra logActivity
      // call here (would double-log).
      if (profile) {
        // touch profile so eslint doesn't flag the import as unused if we ever
        // simplify; intentional no-op.
        void profile;
      }
      // Se adună tot ce a întors RPC-ul, nu o listă de câmpuri scrisă aici: un
      // contor nou intră singur în număr. Fișierele nu sunt „înregistrări" și
      // oricum vin ca listă, nu ca număr, deci pică singure din adunare — nu
      // mai e nevoie de nicio excepție scrisă pe nume, cum era `storage_objects`
      // cât timp baza răspundea cu `-1`.
      const total = Object.values(counts).reduce<number>(
        (s, v) => (typeof v === 'number' && v > 0 ? s + v : s),
        0
      );
      toast.success(
        total > 0
          ? `Vânzare ștearsă (${total} înregistrări asociate eliminate).`
          : 'Vânzare ștearsă.'
      );
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut șterge vânzarea.');
    },
  });
}

// V-M25 — safe accessor for the JSONB substatus column. Avoids the unchecked
// `as Record<string, string>` cast scattered across the codebase: returns the
// `financial` substatus or 'unpaid' fallback without ever throwing.
export function getSaleFinancialSubstatus(substatus: unknown): string {
  if (typeof substatus === 'object' && substatus !== null) {
    const fin = (substatus as { financial?: unknown }).financial;
    if (typeof fin === 'string') return fin;
  }
  return 'unpaid';
}

export function useSales(filters: SalesFilters = {}) {
  const { profile, role } = useAuth();

  // V-M13 — debounce removed (SalesFilters already debounces 300ms); the
  // doubled debounce gave us 600ms perceived latency on every keystroke.
  const search = filters.search || '';

  // V-M24 — memoize the server-filter slice so the query key is stable
  // across renders (mirrors useSalesPaginated). Without this, the key
  // identity flipped every parent render and React Query reran the
  // query for the same input.
  const serverFilters = useMemo(() => {
    const { search: _search, ...rest } = filters;
    return rest;
  }, [filters]);

  const {
    data: sales = [],
    isLoading,
    error,
  } = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['sales', profile?.dealership_id, profile?.id, role, serverFilters],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      let query = supabase
        .from('sales')
        .select(`
          *,
          customer:customers!customer_id(id, first_name, last_name, company_name, customer_type, phone, email, cnp, cui, representative_cnp, representative_id_series, representative_id_number, representative_first_name, representative_last_name),
          car:cars!car_id(id, make, model, year, stock_number, vin, status),
          agent:profiles!fk_sale_agent(id, full_name, avatar_url)
        `)
        .eq('dealership_id', profile.dealership_id)
        .is('deleted_at', null);

      if (role === 'agent' && profile.id) {
        query = query.eq('agent_id', profile.id);
      }

      if (filters.status?.length) {
        query = query.in('status', filters.status);
      }
      if (filters.agentId) {
        query = query.eq('agent_id', filters.agentId);
      }
      if (filters.agentIds?.length) {
        query = query.in('agent_id', filters.agentIds);
      }
      if (filters.dateFrom) {
        // V-M23 — strip any time component the caller passed in (defensive:
        // future date inputs may bind to ISO with time, and we want a
        // start-of-day match).
        query = query.gte('created_at', filters.dateFrom.split('T')[0]);
      }
      if (filters.dateTo) {
        query = query.lte('created_at', `${filters.dateTo.split('T')[0]}T23:59:59`);
      }

      query = query.order('updated_at', { ascending: false });

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as SaleWithRelations[];
    },
    select: (data) => {
      let filtered = data;

      // Client-side financial status filter
      if (filters.financialStatus?.length) {
        filtered = filtered.filter((s) =>
          filters.financialStatus?.includes(getSaleFinancialSubstatus(s.substatus))
        );
      }

      // Client-side search
      if (!search.trim()) return filtered;
      const term = normalize(search.trim());
      return filtered.filter((s) => {
        const customerName = [
          s.customer?.first_name,
          s.customer?.last_name,
          s.customer?.company_name,
        ]
          .filter(Boolean)
          .join(' ');
        const carName = [s.car?.make, s.car?.model, s.car?.stock_number, s.car?.vin]
          .filter(Boolean)
          .join(' ');
        const fields = [customerName, carName].filter(Boolean) as string[];
        return fields.some((f) => normalize(f).includes(term));
      });
    },
    enabled: !!profile?.dealership_id,
  });

  const updateSale = useUpdateSaleMutation();
  const deleteSale = useDeleteSaleMutation();

  return { sales, isLoading, error, updateSale, deleteSale };
}

/**
 * V-M14 — unified mutation surface for sales (mirrors useCustomerMutations /
 * useTestDriveMutations). Prefer consumers go through this hook instead of
 * importing useCreateSale / useUpdateSaleMutation / useDeleteSaleMutation
 * piecemeal — keeps optimistic-cache shape decisions in one place.
 */
export function useSalesMutations() {
  const createSale = useCreateSale();
  const updateSale = useUpdateSaleMutation();
  const deleteSale = useDeleteSaleMutation();
  return { createSale, updateSale, deleteSale };
}

// ============================================================================
// SERVER-PAGINATED HOOK (keyset pagination, server-side filters)
// ============================================================================

const SALE_SELECT = `
  *,
  customer:customers!customer_id(id, first_name, last_name, company_name, customer_type, phone, email, cnp, cui, representative_cnp, representative_id_series, representative_id_number, representative_first_name, representative_last_name),
  car:cars!car_id(id, make, model, year, stock_number, vin, status),
  agent:profiles!fk_sale_agent(id, full_name, avatar_url)
`;

export interface UseSalesPaginatedResult extends ServerPaginatedResult<SaleWithRelations> {
  updateSale: ReturnType<typeof useSales>['updateSale'];
  deleteSale: ReturnType<typeof useSales>['deleteSale'];
}

export function useSalesPaginated(filters: SalesFilters = {}): UseSalesPaginatedResult {
  const { profile, role } = useAuth();
  const dealershipId = profile?.dealership_id;

  const serverFilters = useMemo<ServerFilter[]>(() => {
    const result: ServerFilter[] = [];

    // Agent sees only own sales
    if (role === 'agent' && profile?.id) {
      result.push({ column: 'agent_id', op: 'eq', value: profile.id });
    }
    if (filters.status?.length) {
      result.push({ column: 'status', op: 'in', value: filters.status });
    }
    if (filters.agentId) {
      result.push({ column: 'agent_id', op: 'eq', value: filters.agentId });
    }
    if (filters.agentIds?.length) {
      result.push({ column: 'agent_id', op: 'in', value: filters.agentIds });
    }
    // V-M20 — financialStatus is now applied server-side. The substatus column
    // is JSONB; `substatus->>financial` projects the text scalar so .in() can
    // match the user's selection without a client-side filter pass.
    if (filters.financialStatus?.length) {
      result.push({
        column: 'substatus->>financial',
        op: 'in',
        value: filters.financialStatus,
      });
    }
    if (filters.dateFrom) {
      result.push({ column: 'created_at', op: 'gte', value: filters.dateFrom.split('T')[0] });
    }
    if (filters.dateTo) {
      // V-M23 — tolerate ISO timestamps from datepicker components.
      result.push({
        column: 'created_at',
        op: 'lte',
        value: `${filters.dateTo.split('T')[0]}T23:59:59`,
      });
    }

    return result;
  }, [
    role,
    profile?.id,
    filters.status,
    filters.agentId,
    filters.agentIds,
    filters.financialStatus,
    filters.dateFrom,
    filters.dateTo,
  ]);

  const paginated = useServerPaginatedQuery<SaleWithRelations>({
    table: 'sales',
    select: SALE_SELECT,
    dealershipId,
    filters: serverFilters,
    // No search — sales are searched via customer/car names (joined data)
    sortColumn: 'updated_at',
    sortDirection: 'desc',
    pageSize: 25,
    softDelete: true,
    queryKeyPrefix: queryKeys.sales,
    queryKeyExtra: [role, profile?.id],
  });

  // --- Mutations (same as useSales) ---
  const updateSale = useUpdateSaleMutation();
  const deleteSale = useDeleteSaleMutation();

  return {
    ...paginated,
    updateSale,
    deleteSale,
  };
}
