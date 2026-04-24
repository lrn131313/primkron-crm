import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { TestDriveWithRelations } from '@/hooks/useTestDrives';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

// ============================================================================
// Types
// ============================================================================

export interface TestDriveCreateInput {
  customer_id: string;
  car_id?: string | null;
  assigned_agent_id?: string | null;
  test_drive_date?: string | null;
  test_drive_route?: string | null;
  test_drive_duration?: number | null;
  test_drive_km_start?: number | null;
  test_drive_km_end?: number | null;
  notes?: string | null;
  customer_feedback?: string | null;
  status?: string;
  test_drive_interested?: boolean | null;
}

export interface TestDriveUpdateInput {
  id: string;
  test_drive_date?: string | null;
  test_drive_route?: string | null;
  test_drive_duration?: number | null;
  test_drive_km_start?: number | null;
  test_drive_km_end?: number | null;
  test_drive_interested?: boolean | null;
  notes?: string | null;
  status?: string;
  car_id?: string | null;
  assigned_agent_id?: string | null;
}

export interface CreateOrReplaceTestDriveInput {
  customer_id: string;
  car_id: string;
  assigned_agent_id?: string;
  test_drive_date?: string;
  test_drive_route?: string;
  test_drive_duration?: number;
  test_drive_km_start?: number;
  notes?: string;
  customer_feedback?: string;
  force_replace?: boolean;
}

// ============================================================================
// Dual-cache infrastructure
// ============================================================================

// Paginated caches are stored as React Query `InfiniteData<PageShape>` where
// each page has a `rows: TestDriveWithRelations[]` array. A pure `Array.isArray`
// guard would skip these caches silently, so the patching below walks both
// shapes — mirrors `useCustomerMutations`.
interface PageShape {
  rows: TestDriveWithRelations[];
  hasMore: boolean;
  offset: number;
  totalCount: number | null;
}

type FlatSnapshot = Array<[readonly unknown[], TestDriveWithRelations]>;
type PageSnapshot = Array<[readonly unknown[], TestDriveWithRelations]>;

interface MutationContext {
  prevRows: FlatSnapshot;
  prevPages: PageSnapshot;
}

function isInfinitePages(value: unknown): value is InfiniteData<PageShape> {
  if (!value || typeof value !== 'object') return false;
  const v = value as { pages?: unknown; pageParams?: unknown };
  if (!Array.isArray(v.pages) || !Array.isArray(v.pageParams)) return false;
  if (v.pages.length === 0) return true;
  const first = v.pages[0] as { rows?: unknown } | null;
  return !!first && Array.isArray(first.rows);
}

// ============================================================================
// Error code mapping (server → Romanian)
// ============================================================================

const TD_ERROR_MESSAGES: Record<string, string> = {
  TD_ACTIVE_CAR_CONFLICT: 'Mașina selectată are deja un test drive activ.',
  TD_CAR_REQUIRED: 'Selectați o mașină pentru a programa test drive-ul.',
  TD_FORBIDDEN: 'Nu aveți permisiunea necesară.',
  TD_NOT_FOUND: 'Test drive-ul nu a fost găsit.',
  TD_CAR_SOLD: 'Nu se poate programa test drive pentru o mașină vândută.',
  // RPC error messages
  'Test drive not found or access denied': 'Test drive-ul nu a fost găsit.',
  'Invalid status transition': 'Tranziția de status nu este permisă.',
  'Car is currently in use': 'Mașina este în uz la un alt test drive.',
  'Customer not found or access denied': 'Clientul nu a fost găsit.',
  'Can only reschedule a scheduled': 'Se poate reprograma doar un test drive programat.',
};

function mapTestDriveError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  for (const [code, label] of Object.entries(TD_ERROR_MESSAGES)) {
    if (msg.includes(code)) return label;
  }
  return 'Eroare la programarea test drive-ului';
}

// ============================================================================
// Main hook
// ============================================================================

export function useTestDriveMutations() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  // --- CREATE (scheduled via RPC) -------------------------------------------

  const create = useMutation({
    mutationFn: async (input: TestDriveCreateInput) => {
      if (!dealershipId) throw new Error('Dealership ID is required');
      if (!input.car_id) throw new Error('Car ID is required');

      const { data, error } = await supabase.rpc('schedule_test_drive', {
        p_customer_id: input.customer_id,
        p_car_id: input.car_id,
        p_test_drive_date: input.test_drive_date || new Date().toISOString(),
        p_notes: input.notes || null,
      });
      if (error) throw error;

      const result = data as { id: string; status: string };

      // Insert notes via RPC (notes and feedback are separate from scheduling)
      if (profile?.id) {
        try {
          if (input.notes?.trim()) {
            await supabase.rpc('add_test_drive_note', {
              p_test_drive_id: result.id,
              p_content: input.notes.trim(),
              p_note_type: 'note',
            });
          }
          if (input.customer_feedback?.trim()) {
            await supabase.rpc('add_test_drive_note', {
              p_test_drive_id: result.id,
              p_content: input.customer_feedback.trim(),
              p_note_type: 'feedback',
            });
          }
        } catch (e) {
          console.error('Failed to insert test drive notes:', e);
          toast.warning('Test drive creat, dar notele nu au putut fi salvate');
        }
      }

      return { ...result, customer_id: input.customer_id, car_id: input.car_id };
    },
    onSuccess: async (data) => {
      // Broad prefix invalidation (INV-9)
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveKpis() });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrivesByCarPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.upcomingTestDrivesPrefix });
      if (data?.car_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.activeTestDriveForCarPrefix(data.car_id),
        });
      }
      toast.success('Test drive programat cu succes');
      // Activity logged by RPC — just invalidate caches
      if (data?.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(data.customer_id),
        });
      }
      if (data?.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
      if (data?.id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.testDriveNotes(data.id) });
      }
    },
    onError: (error: Error) => {
      toast.error(`Eroare: ${error.message}`);
    },
  });

  // --- UPDATE (generic partial — merges status/kmEnd/interested flows) ------

  const update = useMutation({
    mutationFn: async ({ id, ...updates }: TestDriveUpdateInput) => {
      if (!dealershipId) throw new Error('Dealership ID is required');

      // Special handling for cancelled/no_show statuses — go through RPC so
      // server-side business logic (audit trail, state-machine validation)
      // runs. When the caller bundles status + other fields (e.g., reschedule
      // dialog cancels and clears notes), we still route the status change
      // through the RPC first, then apply the remaining fields via direct
      // UPDATE — pre-fix, the RPC was skipped entirely when any non-status
      // field was present, bypassing the audit trail.
      if (updates.status === 'cancelled' || updates.status === 'no_show') {
        const isCancel = updates.status === 'cancelled';
        const { error: rpcErr } = isCancel
          ? await supabase.rpc('cancel_test_drive', { p_test_drive_id: id, p_reason: null })
          : await supabase.rpc('no_show_test_drive', { p_test_drive_id: id });
        if (rpcErr) throw rpcErr;

        // Apply any remaining non-status fields via direct UPDATE.
        const { status: _dropped, ...rest } = updates;
        const hasExtras = Object.keys(rest).length > 0;
        if (hasExtras) {
          const { error: updErr } = await supabase
            .from('test_drives')
            .update({ ...rest, updated_at: new Date().toISOString() } as Record<string, unknown>)
            .eq('id', id)
            .eq('dealership_id', dealershipId);
          if (updErr) throw updErr;
        }

        const { data: td, error: fetchErr } = await supabase
          .from('test_drives')
          .select('id, customer_id, car_id, status')
          .eq('id', id)
          .single();
        if (fetchErr) throw fetchErr;
        return { ...td, _usedRpc: true, _statusOnly: !hasExtras };
      }

      // Generic path — direct UPDATE
      const { data, error } = await supabase
        .from('test_drives')
        .update({ ...updates, updated_at: new Date().toISOString() } as Record<string, unknown>)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select()
        .single();

      if (error) throw error;
      if (!data) throw new Error('Test drive-ul nu a fost găsit');
      return {
        ...data,
        _usedRpc: false,
        _statusOnly: Object.keys(updates).length === 1 && 'status' in updates,
      };
    },
    onMutate: async ({ id, ...updates }): Promise<MutationContext> => {
      if (!dealershipId) return { prevRows: [], prevPages: [] };

      // Detail cache (single-row)
      await queryClient.cancelQueries({ queryKey: queryKeys.testDrive(id, dealershipId) });
      const prevDetail = queryClient.getQueryData(queryKeys.testDrive(id, dealershipId));
      if (prevDetail) {
        queryClient.setQueryData(
          queryKeys.testDrive(id, dealershipId),
          (old: Record<string, unknown> | undefined) => {
            if (!old) return old;
            return { ...old, ...updates, updated_at: new Date().toISOString() };
          }
        );
      }

      // Flat + paginated list caches — dual-cache mirror of useCustomerMutations.
      // Flat: `['all-test-drives', dealershipId, filters]`
      // Paginated: `['all-test-drives', 'paginated', dealershipId, filters]`
      const flatKey = [...queryKeys.allTestDrives, dealershipId];
      const paginatedKey = [...queryKeys.allTestDrives, 'paginated', dealershipId];
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });

      const prevRows: FlatSnapshot = [];
      const prevPages: PageSnapshot = [];

      for (const [key, value] of queryClient.getQueriesData<TestDriveWithRelations[]>({
        queryKey: flatKey,
      })) {
        if (!Array.isArray(value)) continue;
        const row = value.find((td) => td.id === id);
        if (row) prevRows.push([key, row]);
      }
      // Per-row snapshot (not wholesale InfiniteData) so rollback only
      // restores the targeted TD and leaves concurrent page fetches / unrelated
      // row edits intact — same pattern as Customer mutations.
      for (const [key, value] of queryClient.getQueriesData({ queryKey: paginatedKey })) {
        if (!isInfinitePages(value)) continue;
        for (const page of value.pages) {
          const row = page.rows.find((td) => td.id === id);
          if (row) prevPages.push([key, row]);
        }
      }

      queryClient.setQueriesData<TestDriveWithRelations[]>({ queryKey: flatKey }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((td) =>
          td.id === id ? ({ ...td, ...updates } as TestDriveWithRelations) : td
        );
      });

      queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
        if (!isInfinitePages(old)) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            rows: page.rows.map((td) =>
              td.id === id ? ({ ...td, ...updates } as TestDriveWithRelations) : td
            ),
          })),
        };
      });

      return { prevRows, prevPages };
    },
    onError: (error, { id }, context) => {
      const ctx = context as MutationContext | undefined;
      // Rollback detail cache via snapshot key lookup — the detail cache rolls
      // itself via queryClient since we cached via setQueryData; but list caches
      // are per-row snapshots, restored below.
      if (ctx?.prevRows) {
        for (const [key, prevRow] of ctx.prevRows) {
          queryClient.setQueryData<TestDriveWithRelations[]>(key, (old) => {
            if (!Array.isArray(old)) return old;
            return old.map((td) => (td.id === prevRow.id ? prevRow : td));
          });
        }
      }
      if (ctx?.prevPages) {
        for (const [key, prevRow] of ctx.prevPages) {
          queryClient.setQueryData<InfiniteData<PageShape>>(key, (old) => {
            if (!isInfinitePages(old)) return old;
            return {
              ...old,
              pages: old.pages.map((page) => ({
                ...page,
                rows: page.rows.map((td) => (td.id === prevRow.id ? prevRow : td)),
              })),
            };
          });
        }
      }
      // Refetch detail to reconcile
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrive(id, dealershipId) });
      toast.error(error?.message ? `Eroare: ${error.message}` : 'Eroare la actualizare');
    },
    onSuccess: async (data, variables) => {
      const td = data as { id?: string; customer_id?: string; car_id?: string; status?: string } & {
        _usedRpc?: boolean;
        _statusOnly?: boolean;
      };

      // Tailor toast to the mutation flavour.
      // Status-only changes are toasted by DetailPageHeader; skip here to avoid a double toast.
      if (td._statusOnly) {
        // no-op — shared DetailPageHeader already surfaced "Status actualizat" on change.
      } else if ('test_drive_km_end' in variables && variables.test_drive_km_end != null) {
        toast.success('KM final salvat cu succes');
      } else if ('test_drive_interested' in variables) {
        toast.success('Interes actualizat');
      } else {
        toast.success('Test drive actualizat');
      }

      // Activity logging — only for direct writes (RPC paths log internally).
      if (profile && !td._usedRpc) {
        if ('status' in variables && variables.status) {
          const statusLabels: Record<string, string> = {
            scheduled: 'Programat',
            in_progress: 'În desfășurare',
            completed: 'Finalizat',
            cancelled: 'Anulat',
            no_show: 'Neprezentat',
          };
          const label = statusLabels[variables.status] || variables.status;
          await logActivity({
            actionType: 'status_changed',
            entityType: 'test_drive',
            entityId: variables.id,
            customerId: td.customer_id || undefined,
            description: `Test drive actualizat: ${label}`,
            metadata: { new_status: variables.status },
          });
        } else if ('test_drive_km_end' in variables && variables.test_drive_km_end != null) {
          await logActivity({
            actionType: 'km_end_updated',
            entityType: 'test_drive',
            entityId: variables.id,
            customerId: td.customer_id || undefined,
            description: `Test drive actualizat: KM final ${variables.test_drive_km_end.toLocaleString('ro-RO')} km`,
            metadata: { km_end: variables.test_drive_km_end },
          });
        } else if ('test_drive_interested' in variables) {
          await logActivity({
            actionType: 'interested_toggled',
            entityType: 'test_drive',
            entityId: variables.id,
            customerId: td.customer_id || undefined,
            description: variables.test_drive_interested
              ? 'Test drive actualizat: Client interesat'
              : 'Test drive actualizat: Client neinteresat',
            metadata: { interested: variables.test_drive_interested },
          });
        } else {
          await logActivity({
            actionType: 'updated',
            entityType: 'test_drive',
            entityId: td.id,
            customerId: td.customer_id || undefined,
            carId: td.car_id || undefined,
            description: 'Test drive actualizat',
          });
        }
      }
    },
    onSettled: (data, _error, variables) => {
      const td = data as { customer_id?: string; car_id?: string } | null;
      // Broad prefix invalidation (INV-9) — reuses registry factories.
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.upcomingTestDrivesPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveKpis() });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrivesByCarPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrive(variables?.id, dealershipId) });
      if (td?.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(td.customer_id),
        });
      }
      if (td?.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(td.car_id) });
        queryClient.invalidateQueries({
          queryKey: queryKeys.activeTestDriveForCarPrefix(td.car_id),
        });
      }
    },
  });

  // --- CREATE OR REPLACE (liability flow, force_replace + conflict RPC) -----

  const createOrReplace = useMutation({
    mutationFn: async (input: CreateOrReplaceTestDriveInput) => {
      if (!dealershipId) throw new Error('Dealership ID is required');
      const { data, error } = await supabase.rpc('create_or_replace_test_drive', {
        p_dealership_id: dealershipId,
        p_customer_id: input.customer_id,
        p_car_id: input.car_id,
        p_assigned_agent_id: input.assigned_agent_id || null,
        p_test_drive_date: input.test_drive_date || null,
        p_test_drive_route: input.test_drive_route || null,
        p_test_drive_duration: input.test_drive_duration ?? null,
        p_test_drive_km_start: input.test_drive_km_start ?? null,
        p_notes: input.notes || null,
        p_force_replace: input.force_replace || false,
        p_customer_feedback: input.customer_feedback || null,
      });
      if (error) throw error;
      return data as { id: string; replaced_id: string | null; status: string };
    },
    onSuccess: async (data, input) => {
      // Invalidate all relevant caches
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveKpis() });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrivesByCarPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.upcomingTestDrivesPrefix });
      queryClient.invalidateQueries({
        queryKey: queryKeys.activeTestDriveForCarPrefix(input.car_id),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrivesByCar(input.car_id) });

      if (data.replaced_id) {
        toast.success('Test drive înlocuit cu succes');
      } else {
        toast.success('Test drive programat cu succes');
      }

      // Activity is logged by the RPC itself, just invalidate activity caches
      if (input.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(input.customer_id),
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(input.car_id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });

      // Notes are now inserted atomically by the RPC — just invalidate cache
      if (input.notes?.trim() || input.customer_feedback?.trim()) {
        queryClient.invalidateQueries({ queryKey: queryKeys.testDriveNotes(data.id) });
      }
    },
    onError: (error: Error) => {
      const message = mapTestDriveError(error);
      // Don't show toast for conflict — frontend handles it with dialog
      if (!error.message.includes('TD_ACTIVE_CAR_CONFLICT')) {
        toast.error(message);
      }
    },
  });

  // --- REMOVE ---------------------------------------------------------------

  const remove = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Nu se poate șterge test drive-ul');
      const { data, error } = await supabase
        .from('test_drives')
        .delete()
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select('id, customer_id, car_id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Nu se poate șterge test drive-ul');
      return data;
    },
    onSuccess: async (data, id) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.upcomingTestDrivesPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveKpis() });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrivesByCarPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Test drive șters');
      if (profile) {
        await logActivity({
          actionType: 'deleted',
          entityType: 'test_drive',
          entityId: id,
          customerId: data?.customer_id || undefined,
          description: 'Test drive șters',
        });
        if (data?.customer_id) {
          queryClient.invalidateQueries({
            queryKey: queryKeys.customerActivityLog(data.customer_id),
          });
        }
        if (data?.car_id) {
          queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
          queryClient.invalidateQueries({
            queryKey: queryKeys.activeTestDriveForCarPrefix(data.car_id),
          });
        }
      }
    },
    onError: () => {
      toast.error('Eroare la ștergerea test drive-ului');
    },
  });

  return { create, update, createOrReplace, remove };
}
