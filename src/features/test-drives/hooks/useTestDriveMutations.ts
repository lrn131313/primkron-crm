import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTestDriveCommands } from '@/features/test-drives/hooks/useTestDriveCommands';
import {
  applyOptimisticTestDriveUpdate,
  type CreateOrReplaceTestDriveInput,
  invalidateTestDriveCaches,
  type MutationContext,
  rollbackOptimisticTestDriveUpdate,
  type TestDriveCreateInput,
  type TestDriveUpdateInput,
} from '@/features/test-drives/lib/testDriveMutationHelpers';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { scoateFisiereleDinDepozit } from '@/lib/stergere/fisiereDeScos';

// Re-export input types for backwards compatibility with existing imports
export type {
  CreateOrReplaceTestDriveInput,
  TestDriveCreateInput,
  TestDriveUpdateInput,
} from '@/features/test-drives/lib/testDriveMutationHelpers';

/**
 * Aggregate hook for test-drive mutations.
 *
 * Returns CRUD mutations (create/update/createOrReplace/remove) plus the
 * state-machine command mutations (cancel/noShow/reschedule). The split lets
 * callers route status transitions through dedicated RPCs (INV-55) while
 * keeping field-level edits on the direct-UPDATE fast path.
 */
export function useTestDriveMutations() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const { cancel, noShow, reschedule, complete } = useTestDriveCommands();

  // --- CREATE (scheduled via RPC) -------------------------------------------

  const create = useMutation({
    mutationFn: async (input: TestDriveCreateInput) => {
      if (!dealershipId) throw new Error('Dealership ID is required');
      if (!input.car_id) throw new Error('Car ID is required');

      // S3.6: schedule_test_drive RPC inserts the TD row AND the initial note +
      // customer_feedback rows in a single transaction — replaces the prior
      // sequential pattern (schedule + add_test_drive_note × 2) which left a
      // TD without notes if a follow-up insert failed.
      const { data, error } = await supabase.rpc('schedule_test_drive', {
        p_customer_id: input.customer_id,
        p_car_id: input.car_id,
        p_test_drive_date: input.test_drive_date || new Date().toISOString(),
        p_notes: input.notes || null,
        p_customer_feedback: input.customer_feedback || null,
      });
      if (error) throw error;

      const result = data as { id: string; status: string };
      return { ...result, customer_id: input.customer_id, car_id: input.car_id };
    },
    onSuccess: (data) => {
      invalidateTestDriveCaches(queryClient, {
        id: data.id,
        customerId: data.customer_id,
        carId: data.car_id,
        dealershipId,
      });
      toast.success('Test drive programat cu succes');
      if (data?.id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.testDriveNotes(data.id) });
      }
    },
    onError: (error: Error) => {
      toast.error(`Eroare: ${error.message}`);
    },
  });

  // --- UPDATE (direct UPDATE — field-level edits) ---------------------------
  // Status transitions to `cancelled` / `no_show` MUST go through commands.cancel
  // / commands.noShow so server-side audit trail + state-machine validation run.
  // This mutation is for field edits (date, route, duration, KM, interested, etc.)
  // and idempotent status normalisations (e.g. setting `scheduled` after manual
  // edit). It does NOT validate transitions — the UI filter is the gate.

  const update = useMutation({
    mutationFn: async ({ id, ...updates }: TestDriveUpdateInput) => {
      if (!dealershipId) throw new Error('Dealership ID is required');

      const isStatusOnly = Object.keys(updates).length === 1 && 'status' in updates;
      const targetStatus = updates.status;

      // INV-55: cancel/no_show/completed MUST go through state-machine RPCs so
      // server-side audit trail + transition validation always run, regardless
      // of caller. Direct UPDATE on these states would bypass the RPC and skip
      // the activity_log row.
      if (
        isStatusOnly &&
        (targetStatus === 'cancelled' || targetStatus === 'no_show' || targetStatus === 'completed')
      ) {
        let rpcError: { message: string } | null = null;
        if (targetStatus === 'cancelled') {
          ({ error: rpcError } = await supabase.rpc('cancel_test_drive', {
            p_test_drive_id: id,
            p_reason: null,
          }));
        } else if (targetStatus === 'no_show') {
          ({ error: rpcError } = await supabase.rpc('no_show_test_drive', {
            p_test_drive_id: id,
          }));
        } else {
          ({ error: rpcError } = await supabase.rpc('complete_test_drive', {
            p_test_drive_id: id,
            p_test_drive_km_end: null,
            p_customer_feedback: null,
            p_test_drive_interested: null,
          }));
        }
        if (rpcError) throw rpcError;
        // Refetch the canonical row so cache patches stay in sync.
        const { data, error: fetchErr } = await supabase
          .from('test_drives')
          .select()
          .eq('id', id)
          .eq('dealership_id', dealershipId)
          .single();
        if (fetchErr) throw fetchErr;
        if (!data) throw new Error('Test drive-ul nu a fost găsit');
        return { ...data, _statusOnly: true, _viaRpc: true as const };
      }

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
        _statusOnly: isStatusOnly,
        _viaRpc: false as const,
      };
    },
    onMutate: async ({ id, ...updates }): Promise<MutationContext | undefined> => {
      if (!dealershipId) return undefined;
      return applyOptimisticTestDriveUpdate(queryClient, id, dealershipId, updates);
    },
    onError: (error, { id }, context) => {
      rollbackOptimisticTestDriveUpdate(
        queryClient,
        context as MutationContext | undefined,
        id,
        dealershipId
      );
      toast.error(error?.message ? `Eroare: ${error.message}` : 'Eroare la actualizare');
    },
    onSuccess: async (data, variables) => {
      const td = data as {
        id?: string;
        customer_id?: string;
        car_id?: string;
        status?: string;
      } & { _statusOnly?: boolean; _viaRpc?: boolean };

      // Tailor toast — status-only changes are toasted by DetailPageHeader.
      if (td._statusOnly) {
        // no-op — DetailPageHeader already surfaced "Status actualizat".
      } else if ('test_drive_km_end' in variables && variables.test_drive_km_end != null) {
        toast.success('KM final salvat cu succes');
      } else if ('test_drive_interested' in variables) {
        toast.success('Interes actualizat');
      } else {
        toast.success('Test drive actualizat');
      }

      // RPC paths log activity server-side — skip client-side double log.
      if (td._viaRpc) return;

      // Activity logging — direct-UPDATE path always logs from the client.
      if (profile) {
        if ('status' in variables && variables.status) {
          const statusLabels: Record<string, string> = {
            scheduled: 'Programat',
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
      invalidateTestDriveCaches(queryClient, {
        id: variables?.id,
        customerId: td?.customer_id ?? null,
        carId: td?.car_id ?? null,
        dealershipId,
      });
    },
  });

  // --- CREATE OR REPLACE (liability flow, force_replace + conflict RPC) -----

  const createOrReplace = useMutation({
    mutationFn: async (input: CreateOrReplaceTestDriveInput) => {
      const { data, error } = await supabase.rpc('create_or_replace_test_drive', {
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
    onSuccess: (data, input) => {
      invalidateTestDriveCaches(queryClient, {
        id: data.id,
        customerId: input.customer_id,
        carId: input.car_id,
        dealershipId,
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.testDrivesByCar(input.car_id) });

      toast.success(
        data.replaced_id ? 'Test drive înlocuit cu succes' : 'Test drive programat cu succes'
      );

      // Notes are inserted atomically by the RPC — just invalidate cache
      if (input.notes?.trim() || input.customer_feedback?.trim()) {
        queryClient.invalidateQueries({ queryKey: queryKeys.testDriveNotes(data.id) });
      }
    },
    onError: (error: Error) => {
      // Conflictul de maşină NU se anunţă aici — ecranul deschide o fereastră
      // pentru el, iar un anunţ roşu pe deasupra ar fi al doilea vorbitor.
      if (!error.message.includes('TD_ACTIVE_CAR_CONFLICT')) {
        aratEroarea(error, 'Nu s-a putut programa test drive-ul.');
      }
    },
  });

  // --- REMOVE ---------------------------------------------------------------

  const remove = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Nu se poate șterge test drive-ul');

      // 🟥 Înainte, ștergerea lovea masa direct: `.from('test_drives').delete()`.
      // Test drive-ul era singurul modul fără funcție în bază — deci nimeni nu
      // aduna căile fișierelor înainte. Actele semnate de client (buletin,
      // permis, proces-verbal) rămâneau în depozit pe veci, dovedit cu o sondă
      // pe 17 aug 2026.
      //
      // Acum trece prin funcție: ea verifică firma, adună căile cât rândurile
      // mai există și le întoarce aici, unde chiar se pot scoate din depozit —
      // baza n-are voie, paznicul Supabase îi refuză orice ștergere de fișier.
      const { data, error } = await supabase.rpc('delete_test_drive_cascade', {
        p_test_drive_id: id,
      });
      if (error) throw error;
      const raspuns = data as {
        id?: string;
        customer_id?: string | null;
        car_id?: string | null;
        fisiere?: unknown;
      } | null;
      if (!raspuns) throw new Error('Nu se poate șterge test drive-ul');

      // Întâi rândul, apoi fișierele — abia acum se știu căile. O eroare de
      // depozit lasă doar fișiere orfane, deci se raportează; nu se aruncă în
      // fața omului o ștergere care a reușit.
      await scoateFisiereleDinDepozit(raspuns.fisiere, 'delete_test_drive.storage_remove', {
        testDriveId: id,
      });

      return {
        id,
        customer_id: raspuns.customer_id ?? null,
        car_id: raspuns.car_id ?? null,
      };
    },
    onSuccess: async (data, id) => {
      invalidateTestDriveCaches(queryClient, {
        id,
        customerId: data?.customer_id ?? null,
        carId: data?.car_id ?? null,
        dealershipId,
      });
      toast.success('Test drive șters');
      if (profile) {
        await logActivity({
          actionType: 'deleted',
          entityType: 'test_drive',
          entityId: id,
          customerId: data?.customer_id || undefined,
          description: 'Test drive șters',
        });
      }
    },
    // 🟥 Aici scria `onError: () => toast.error('Eroare la ștergerea test
    // drive-ului')` — fără să primească măcar eroarea. Tot ce spunea baza se
    // arunca: motivul, sfatul, poarta de plan. Măsurat pe ecran: baza a răspuns
    // `TD_CAR_SOLD`, iar omul a citit „Eroare la ștergerea test drive-ului".
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut șterge test drive-ul.');
    },
  });

  return { create, update, createOrReplace, remove, cancel, noShow, reschedule, complete };
}
