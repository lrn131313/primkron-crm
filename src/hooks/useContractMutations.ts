import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import {
  type CreateContractInput,
  getContractStatusInfo,
  type UpdateContractInput,
} from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { logActivity } from '@/lib/activityLogger';
import { isSalesContractType } from '@/lib/documentTypeGroups';
import { queryKeys } from '@/lib/queryKeys';
import { translateDbError } from '@/lib/translateDbError';

// ───────────────────────────── CREATE ─────────────────────────────

export const useCreateContract = () => {
  const queryClient = useQueryClient();
  const { profile, user } = useAuth();

  return useMutation({
    mutationFn: async (input: CreateContractInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');

      // Registry-validated type (replaces the static CONTRACT_TYPES
      // lookup): per-dealer custom types are creatable, unknown/inactive
      // slugs are rejected — no fallback to a built-in type's flags.
      // Dealer-scoped row wins over a global row with the same slug.
      const { data: typeRows, error: typeError } = await supabase
        .from('document_types')
        .select('requires_customer, requires_car, dealership_id')
        .eq('slug', input.document_type)
        .eq('is_active', true)
        .or(`dealership_id.eq.${profile.dealership_id},dealership_id.is.null`);
      if (typeError) throw typeError;
      const typeRow =
        typeRows?.find((t) => t.dealership_id === profile.dealership_id) ??
        typeRows?.find((t) => t.dealership_id === null) ??
        null;
      if (!typeRow) throw new Error('Tip de document necunoscut sau inactiv');

      // D-M12: rely on the registry requires-flags only; the previous
      // unconditional `if (!input.customer_id)` after this branch made
      // the flag check dead code and prevented internal-only document
      // types (requires_customer = false) from being created.
      if (typeRow.requires_customer && !input.customer_id) {
        throw new Error('Clientul este obligatoriu pentru acest tip de document');
      }
      if (typeRow.requires_car && !input.car_id) {
        throw new Error('Mașina este obligatorie pentru acest tip de document');
      }

      // Task 16: template resolution with global fallback. Rows with
      // dealership_id NULL are the GLOBAL Primkron defaults (migration
      // 20260611120000); a dealer-specific override row wins over the
      // global row. Neither found → body_json stays NULL and the editor
      // mounts an empty doc (only possible for future types without a
      // global seed — the 7 defaults all have one).
      const { data: templateRows, error: templateError } = await supabase
        .from('dealership_document_templates')
        .select('body_json, body_html, dealership_id')
        .eq('document_type', input.document_type)
        .eq('is_active', true)
        .or(`dealership_id.eq.${profile.dealership_id},dealership_id.is.null`);
      if (templateError) throw templateError;
      const templateRow =
        templateRows?.find((t) => t.dealership_id === profile.dealership_id) ??
        templateRows?.find((t) => t.dealership_id === null) ??
        null;

      // `contract_number` is populated atomically by the
      // `generate_contract_number` BEFORE INSERT trigger (migration
      // 20260310100000) — race-safe via `pg_advisory_xact_lock`. The
      // trigger overwrites NEW.contract_number unconditionally, so we
      // pass an empty placeholder; generated Supabase types still mark
      // the column NOT NULL, which is why the value can't simply be
      // omitted here.
      // D-M11: nullable numeric fields use `?? null` so a legit `0`
      // (e.g. zero down-payment) is preserved instead of being coerced
      // to NULL by the truthy-`||` fallback.
      // D-M17: contract_data passed straight through; Supabase JS
      // serialises JSONB natively, so the `JSON.parse(JSON.stringify())`
      // deep-clone was wasteful and could lose Date/undefined values.
      const { data, error } = await supabase
        .from('contracts')
        .insert({
          dealership_id: profile.dealership_id,
          created_by: user?.id || null,
          contract_number: '',
          document_type: input.document_type,
          customer_id: input.customer_id ?? null,
          car_id: input.car_id ?? null,
          sale_price: input.sale_price ?? 0,
          down_payment: input.down_payment ?? null,
          payment_method: input.payment_method ?? null,
          signed_date: input.signed_date ? input.signed_date.split('T')[0] : null,
          notes: input.notes ?? null,
          customer_feedback: input.customer_feedback ?? null,
          test_drive_date: input.test_drive_date ?? null,
          test_drive_route: input.test_drive_route ?? null,
          test_drive_duration: input.test_drive_duration ?? null,
          test_drive_km_start: input.test_drive_km_start ?? null,
          test_drive_km_end: input.test_drive_km_end ?? null,
          test_drive_interested: input.test_drive_interested ?? null,
          assigned_agent_id: input.assigned_agent_id ?? null,
          contract_data: (input.contract_data as Json | undefined) ?? null,
          status: input.status ?? 'draft',
          body_json: templateRow?.body_json ?? null,
          body_html: templateRow?.body_html ?? null,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: async (data) => {
      // logActivity FIRST (INV-9), then invalidate
      const isTestDrive = data.document_type === 'test_drive';
      if (profile) {
        await logActivity({
          actionType: isTestDrive ? 'test_drive_created' : 'contract_created',
          entityType: isTestDrive ? 'test_drives' : 'contracts',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: isTestDrive
            ? `Test drive programat: ${data.contract_number}`
            : `Document creat: ${data.contract_number}`,
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      if (isTestDrive) {
        queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(data.id) });
      if (data.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(data.customer_id),
        });
      }
      if (data.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
      }
      toast.success(isTestDrive ? 'Test drive programat cu succes' : 'Document creat cu succes');
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message) || 'Eroare la crearea documentului');
    },
  });
};

// ───────────────────────────── UPDATE ─────────────────────────────

export const useUpdateContract = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (input: UpdateContractInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      const dealershipId = profile.dealership_id;

      const { id, contract_data, signed_date, expected_status, ...restData } = input;

      // F12 (review-all 2026-05-09): when the caller is mutating
      // `status`, they MUST also pass `expected_status` so the UPDATE
      // can race-guard via .eq('status', expected_status). Form saves
      // (no status field) don't need it. A missing expected_status on
      // a status transition is a programmer error, not a user error —
      // surface it loudly in dev so call-sites get fixed.
      if (input.status !== undefined && expected_status === undefined) {
        const msg =
          '[useUpdateContract] status transition without expected_status — race-unsafe call-site';
        if (import.meta.env.DEV) {
          throw new Error(msg);
        }
        const err = new Error(msg);
        if (typeof window !== 'undefined' && window.Sentry?.captureException) {
          window.Sentry.captureException(err, {
            extra: { contractId: id, newStatus: input.status },
          });
        } else {
          console.warn(msg, { contractId: id, newStatus: input.status });
        }
      }

      const updatePayload: Record<string, unknown> = { ...restData };

      // DOC Slice 3: defense-in-depth. UpdateContractInput's type omits
      // document_type, but a runtime caller could spread an object that
      // still includes it (mappers, prior payloads, etc). Strip
      // unconditionally — the DB trigger would raise 42501 anyway,
      // but a clean payload avoids confusing PostgREST error UX.
      if ('document_type' in updatePayload) {
        delete updatePayload.document_type;
      }
      // expected_status is a meta-flag, not a column.
      if ('expected_status' in updatePayload) {
        delete updatePayload.expected_status;
      }

      if (signed_date !== undefined) {
        updatePayload.signed_date = signed_date ? signed_date.split('T')[0] : null;
      }
      if (contract_data !== undefined) {
        // D-M17: pass through directly; Supabase JS serialises JSONB.
        updatePayload.contract_data = (contract_data as Json | null) ?? null;
      }

      // D-M8 / D-M9: capture original for rollback + reverse cascade.
      // Defense-in-depth tenant filter on the pre-fetch + explicit error
      // check (RLS already gates, but a missing row used to fall through
      // to `prevContract?.status` null-refs downstream).
      const { data: prevContract, error: prevError } = await supabase
        .from('contracts')
        .select('status, signed_date, document_type, car_id, customer_id, dealership_id')
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .maybeSingle();

      if (prevError) throw prevError;
      if (!prevContract) throw new Error('Documentul nu a fost găsit');

      // D-M8: tenant filter on the UPDATE itself — RLS would reject a
      // cross-tenant write but adding the filter makes intent explicit
      // and surfaces silent no-ops as zero-row results.
      // Codex audit (Fix I): when caller passes `expected_status`, scope
      // the UPDATE to rows that still match — racy second-tab mutations
      // hit zero rows and surface as "modificat din altă parte".
      let updateQuery = supabase
        .from('contracts')
        .update(updatePayload)
        .eq('id', id)
        .eq('dealership_id', dealershipId);
      if (expected_status !== undefined) {
        updateQuery = updateQuery.eq('status', expected_status);
      }
      const { data, error } = await updateQuery
        .select(
          '*, customer:customers!contracts_customer_id_fkey(first_name, last_name, company_name, customer_type)'
        )
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        // Zero rows after the UPDATE — either the row vanished (deleted
        // in another tab) or expected_status guard didn't match (another
        // tab transitioned the row first). Either way, the caller should
        // refresh.
        if (expected_status !== undefined) {
          throw new Error(
            'Documentul a fost modificat din altă parte. Reîncarcă pagina pentru ultima versiune.'
          );
        }
        throw new Error('Documentul nu a fost găsit');
      }

      // ── Cascade orchestration (D-M3 / D-M4 / D-M14) ─────────────────────
      // Three transitions matter:
      //   * `justSigned`  — first time hitting 'signed' (snapshot + apply cascade)
      //   * `justUnsigned` — leaving 'signed' (revert cascade for the old car)
      //   * `carSwapWhileSigned` — staying signed but car_id changed (revert old,
      //     apply new). D-M14 — without this, the previous car stays flagged
      //     `sold` forever.
      //
      // Snapshot insert moved to AFTER the forward cascade succeeds so a
      // failed cascade can't leave behind an orphan snapshot row (D-M4).
      const isSalesType = isSalesContractType(data.document_type);
      const wasSalesType = isSalesContractType(prevContract.document_type);

      const prevStatus = prevContract.status;
      const newStatus = input.status;

      const justSigned = prevStatus !== 'signed' && newStatus === 'signed';
      const justUnsigned = prevStatus === 'signed' && newStatus && newStatus !== 'signed';
      const stillSigned =
        prevStatus === 'signed' && (newStatus === undefined || newStatus === 'signed');
      const carIdChanged = prevContract.car_id != null && data.car_id !== prevContract.car_id;

      // F2 (defensive, review-all 2026-05-09): restore EVERY critical
      // field from prevContract — not just status + signed_date — so a
      // future caller that includes car_id/customer_id in updatePayload
      // doesn't leave the row half-mutated when a cascade fails. Today
      // none of the call-sites do that, but the cost of the extra
      // fields is one DB roundtrip and the failure mode is data loss.
      const rollbackContract = async (reason: Error): Promise<never> => {
        await supabase
          .from('contracts')
          .update({
            status: prevContract.status,
            signed_date: prevContract.signed_date,
            car_id: prevContract.car_id,
            customer_id: prevContract.customer_id,
          })
          .eq('id', id)
          .eq('dealership_id', dealershipId);
        throw reason;
      };

      // D-M14: signed sales contract had its car swapped — revert the OLD
      // car before re-applying the cascade for the NEW car below.
      if (wasSalesType && stillSigned && carIdChanged && prevContract.car_id) {
        const { error: revertOldError } = await supabase.rpc('revert_sold_car_cascade', {
          p_car_id: prevContract.car_id,
          p_dealership_id: prevContract.dealership_id,
        });
        if (revertOldError) {
          await rollbackContract(
            new Error(`Eliberarea mașinii anterioare a eșuat: ${revertOldError.message}`)
          );
        }
        const { error: oldCarUpdateError } = await supabase
          .from('cars')
          .update({ status: 'available' })
          .eq('id', prevContract.car_id)
          .eq('dealership_id', prevContract.dealership_id);
        if (oldCarUpdateError) {
          throw new Error(`Mașina anterioară nu a fost eliberată: ${oldCarUpdateError.message}`);
        }
      }

      // Forward cascade: fires on draft→signed transition OR when staying
      // signed but with a fresh car_id (D-M14).
      const needsForwardCascade =
        isSalesType &&
        data.car_id != null &&
        data.customer_id != null &&
        (justSigned || (wasSalesType && stillSigned && carIdChanged));

      if (needsForwardCascade && data.car_id && data.customer_id) {
        const { error: cascadeError } = await supabase.rpc('apply_sold_car_cascade', {
          p_car_id: data.car_id,
          p_customer_id: data.customer_id,
          p_dealership_id: data.dealership_id,
        });

        if (cascadeError) {
          await rollbackContract(
            new Error(`Semnarea contractului a eșuat: ${cascadeError.message}`)
          );
        }
      }

      // D-M3 / D-M4: snapshot only on transition draft→signed, AFTER the
      // forward cascade succeeded. Previously fired on every UPDATE where
      // status==='signed' (so re-saving an already-signed contract added
      // duplicate snapshots) and ran BEFORE the cascade (so a cascade
      // rollback orphaned the snapshot row). Supabase JS doesn't throw on
      // Postgres errors, so the result `.error` must be checked explicitly
      // — the previous try/catch only caught JS exceptions.
      if (justSigned && data.customer_id && data.dealership_id) {
        const { data: customerSnapshot, error: customerFetchError } = await supabase
          .from('customers')
          .select('*')
          .eq('id', data.customer_id)
          .eq('dealership_id', dealershipId)
          .maybeSingle();

        if (customerFetchError) {
          // D-MY-LOW1: log to Sentry when present so silent snapshot
          // failures stop disappearing in production. console.error is
          // kept for local dev where the SDK isn't loaded.
          if (typeof window !== 'undefined' && window.Sentry?.captureException) {
            window.Sentry.captureException(customerFetchError, {
              extra: { phase: 'snapshot.fetch_customer', contractId: data.id },
            });
          } else {
            console.error('Snapshot pre-fetch failed:', customerFetchError);
          }
        } else if (customerSnapshot) {
          const { error: snapshotInsertError } = await supabase
            .from('contract_party_snapshots')
            .insert({
              contract_id: data.id,
              customer_id: data.customer_id,
              dealership_id: data.dealership_id,
              snapshot_data: customerSnapshot as unknown as Json,
            });
          if (snapshotInsertError) {
            if (typeof window !== 'undefined' && window.Sentry?.captureException) {
              window.Sentry.captureException(snapshotInsertError, {
                extra: { phase: 'snapshot.insert', contractId: data.id },
              });
            } else {
              console.error('Snapshot insert failed:', snapshotInsertError);
            }
          }
        }
      }

      // Reverse cascade: signed sales contract un-signed (status flipped off).
      if (wasSalesType && justUnsigned && prevContract.car_id) {
        const { error: revertError } = await supabase.rpc('revert_sold_car_cascade', {
          p_car_id: prevContract.car_id,
          p_dealership_id: prevContract.dealership_id,
        });

        if (revertError) {
          await rollbackContract(
            new Error(`Reversarea contractului a eșuat: ${revertError.message}`)
          );
        }

        const { error: carUpdateError } = await supabase
          .from('cars')
          .update({ status: 'available' })
          .eq('id', prevContract.car_id)
          .eq('dealership_id', prevContract.dealership_id);

        // F3 (review-all 2026-05-09): bare `throw` here used to leave
        // the contract in the unsigned state with the car still
        // `sold` — `revert_sold_car_cascade` cleared sold_at/sold_to
        // but does NOT touch cars.status (by design — see
        // 20260320200000:91-94). On retry justUnsigned would no longer
        // fire (prevStatus already unsigned), so the car would stay
        // stuck. Roll the contract back so the operator can retry the
        // entire transition cleanly.
        if (carUpdateError) {
          await rollbackContract(
            new Error(`Mașina nu a fost marcată disponibilă: ${carUpdateError.message}`)
          );
        }
      }

      return data;
    },
    onSuccess: async (data, variables) => {
      // logActivity FIRST (INV-9 ordering), then invalidate
      const isSigned = variables.status === 'signed';
      const isTestDrive = data.document_type === 'test_drive';
      if (profile) {
        const statusLabel = variables.status ? getContractStatusInfo(variables.status).label : null;
        // D-M5: entityType + actionType + description must branch on
        // document_type, mirroring CREATE/DELETE. Previously all three
        // were hard-coded to the contract path even for test drives,
        // so the test_drive Activity feed silently skipped UPDATE rows
        // (filter `entity_type='test_drives'` matched nothing).
        await logActivity({
          actionType: isTestDrive
            ? isSigned
              ? 'test_drive_completed'
              : 'test_drive_updated'
            : isSigned
              ? 'contract_signed'
              : 'contract_updated',
          entityType: isTestDrive ? 'test_drives' : 'contracts',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: isTestDrive
            ? statusLabel
              ? `Test drive actualizat: ${statusLabel}`
              : `Test drive actualizat: ${data.contract_number}`
            : isSigned
              ? `Contract semnat: ${data.contract_number}`
              : statusLabel
                ? `Document actualizat: ${statusLabel}`
                : `Document actualizat: ${data.contract_number}`,
        });
      }

      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.contract(data.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.contractSnapshot(data.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
      queryClient.invalidateQueries({ queryKey: queryKeys.reportContracts() });
      queryClient.invalidateQueries({ queryKey: queryKeys.reportCars() });
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      if (data.document_type === 'test_drive') {
        queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(data.id) });
      if (data.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(data.customer_id),
        });
      }
      if (data.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
      }

      // INV-50: status-change mutation MUST NOT toast — DetailPageHeader (detail)
      // and DocumentsIndex.handleStatusChange (list) toast on their own. Only
      // toast for non-status updates (form save).
      if (!variables.status) {
        toast.success('Document actualizat cu succes');
      }
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message) || 'Eroare la actualizare');
    },
  });
};

// ────────────────────── UPDATE BODY (Tiptap editor) ────────────────────────
//
// D-U6 Slice 4b — narrow-scope mutation that only touches the editor
// payload (`body_json` + `body_html`). Kept separate from
// `useUpdateContract` because:
//   * fires on every debounced keystroke; the heavy cascade orchestration
//     in `useUpdateContract` (snapshots, sold-car cascade, etc.) is wrong
//     for tap-tap-tap edits.
//   * uses the new `version` column for optimistic concurrency — server
//     trigger `bump_contracts_version()` increments on every UPDATE, so a
//     stale client tail-loaded with `version=N` while another tab saved
//     `version=N+1` will see a zero-row result and reload.
//   * does NOT toast on every save — the `<DocumentEditor>` already shows
//     a "Salvat" indicator. Hot-path noise is bad UX.

export interface UpdateContractBodyInput {
  id: string;
  body_json: Json;
  body_html: string;
  expected_version: number;
}

export const useUpdateContractBody = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (input: UpdateContractBodyInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      const dealershipId = profile.dealership_id;

      const { data, error } = await supabase
        .from('contracts')
        .update({ body_json: input.body_json, body_html: input.body_html })
        .eq('id', input.id)
        .eq('dealership_id', dealershipId)
        .eq('version', input.expected_version)
        .select('id, version, body_json, body_html')
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        throw new Error(
          'Documentul a fost modificat din altă parte. Reîncarcă pagina pentru ultima versiune.'
        );
      }
      return data;
    },
    onSuccess: (data) => {
      // Update only the specific cache entries that matter — broad
      // invalidation here would re-fetch the list mid-typing and the
      // editor would jitter.
      queryClient.invalidateQueries({ queryKey: queryKeys.contract(data.id) });
    },
    onError: (error: Error) => {
      // Toast only on failure — saved-state indicator handles success.
      toast.error(translateDbError(error.message) || 'Eroare la salvarea documentului');
    },
  });
};

// ──────────────── CANCEL SIGNED — impact preview + opt-in ─────────────────
//
// D-U6 Slice 4e — replaces the silent auto-cascade that fired on
// `signed → cancelled` / `signed → reziliat`. Two server-side RPCs:
//
//   * `get_signed_contract_revert_impact` — STABLE, returns what would
//     change. UI builds the preview from the JSON shape below.
//   * `cancel_signed_contract` — atomic execution, reads explicit
//     opt-in choices the agent picked from the preview.
//
// The "delete impact preview convention" memory file is the canonical
// pattern (Sale was the first module). Cancel/reziliat is a state
// transition, not a hard delete, but the visibility principle is
// identical — agent sees side-effects, picks granular opt-ins, server
// is the only place where any cascade actually runs.

export interface SignedContractRevertImpact {
  contract: {
    id: string;
    number: string;
    document_type: string;
  };
  car: {
    id: string;
    label: string;
    current_status: string;
    proposed_status: string;
  } | null;
  pipeline_deal: {
    id: string;
    current_stage: string;
    proposed_stage: string;
  } | null;
  auto_sale: {
    id: string;
    current_status: string;
    has_payments: boolean;
    has_etransport: boolean;
    options: Array<'pierdut' | 'delete' | 'keep'>;
  } | null;
  customer: {
    id: string;
    label: string;
    current_lead_status: string;
    proposed_lead_status: string;
    blocked_by_other_signed: boolean;
    other_signed_count: number;
  } | null;
}

export const useSignedContractRevertImpact = (contractId: string | null) => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['signed-contract-revert-impact', contractId, profile?.dealership_id],
    enabled: !!contractId && !!profile?.dealership_id,
    // Counts are cheap and the agent is about to mutate — no point caching.
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<SignedContractRevertImpact> => {
      if (!contractId) throw new Error('contractId required');
      const { data, error } = await supabase.rpc('get_signed_contract_revert_impact', {
        p_contract_id: contractId,
      });
      if (error) throw error;
      return data as unknown as SignedContractRevertImpact;
    },
  });
};

export interface CancelSignedContractInput {
  id: string;
  target_status: 'cancelled' | 'reziliat';
  reason: string;
  choices: {
    revert_car: boolean;
    revert_pipeline: boolean;
    sale_action: 'pierdut' | 'delete' | 'keep' | null;
    revert_customer: boolean;
  };
}

export const useCancelSignedContract = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (input: CancelSignedContractInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      const { data, error } = await supabase.rpc('cancel_signed_contract', {
        p_contract_id: input.id,
        p_target_status: input.target_status,
        p_reason: input.reason,
        p_choices: input.choices as unknown as Json,
      });
      if (error) throw error;
      return data as unknown as { contract_id: string; new_status: string; warnings: string[] };
    },
    onSuccess: (data, variables) => {
      // Cache invalidation — same surfaces as useUpdateContract's signed
      // path (cars, pipeline, customers, sales, reports, calendar).
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.contract(variables.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.contractSnapshot(variables.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      queryClient.invalidateQueries({ queryKey: queryKeys.reportContracts() });
      queryClient.invalidateQueries({ queryKey: queryKeys.reportCars() });
      // Sales: when sale_action !== 'keep' we touched the sale row.
      if (variables.choices.sale_action && variables.choices.sale_action !== 'keep') {
        queryClient.invalidateQueries({ queryKey: ['sales'] });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(variables.id) });

      const label = variables.target_status === 'cancelled' ? 'anulat' : 'reziliat';
      toast.success(`Contract ${label}`);

      // Surface server-side warnings (e.g. "vânzarea a fost păstrată") so
      // the agent isn't surprised when the pipeline didn't move.
      data.warnings?.forEach((w) => toast.warning(w));
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message) || 'Eroare la anularea contractului');
    },
  });
};

// ──────────────── REVERT generated → draft (Slice 5) ─────────────────────
//
// `revert_contract_to_draft` (server) atomically: clears
// `original_pdf_path`, unfreezes every chip in `body_json` so they
// re-resolve against current source rows, sets status=draft, bumps
// `version`, and returns the previous storage path so this hook can
// hard-delete the orphan PDF (review-all 2026-05-09, finding F1 — the
// previous design archived into a `pdf_history` JSONB column that was
// never read by the UI and accumulated Storage orphans). The RPC opens
// the `original_pdf_path` lock via a SET LOCAL GUC the trigger checks.

export const useRevertContractToDraft = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (contractId: string) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      const { data, error } = await supabase.rpc('revert_contract_to_draft', {
        p_contract_id: contractId,
      });
      if (error) throw error;
      const result = data as unknown as {
        contract_id: string;
        new_status: string;
        archived_pdf_path: string | null;
      };

      // Best-effort hard-delete the orphan PDF. The DB transition is
      // already committed; a Storage failure here only leaves a stray
      // file (next revert won't see this path again because the column
      // is NULL). Log to Sentry in prod so we can sweep manually if
      // needed.
      if (result.archived_pdf_path) {
        const { error: removeError } = await supabase.storage
          .from('contract-files')
          .remove([result.archived_pdf_path]);
        if (removeError) {
          if (typeof window !== 'undefined' && window.Sentry?.captureException) {
            window.Sentry.captureException(removeError, {
              extra: {
                phase: 'revert.storage_remove',
                contractId,
                path: result.archived_pdf_path,
              },
            });
          } else {
            console.warn('Orphan PDF cleanup failed:', removeError);
          }
        }
      }

      return result;
    },
    onSuccess: async (_data, contractId) => {
      if (profile) {
        await logActivity({
          actionType: 'contract_reverted_to_draft',
          entityType: 'contracts',
          entityId: contractId,
          description: 'Document readus la ciornă pentru editare',
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.contract(contractId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.documentActivityLog(contractId) });
      toast.success('Document readus la ciornă');
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message) || 'Eroare la readucerea documentului la ciornă');
    },
  });
};

// ──────────────── CLONE TO DRAFT (Slice 6) ────────────────────────────────
//
// `clone_contract_to_draft` (server) creates a fresh draft from any
// existing contract — preserves body_json (chips unfrozen),
// contract_data, customer/car/sale refs. Useful for "Duplică ca ciornă"
// on terminal contracts (cancelled / reziliat) where the dealer wants
// to recover their work into a new draft.

export const useCloneContractToDraft = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (sourceContractId: string) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      const { data, error } = await supabase.rpc('clone_contract_to_draft', {
        p_contract_id: sourceContractId,
      });
      if (error) throw error;
      return data as unknown as {
        new_contract_id: string;
        source_contract_id: string;
        status: string;
      };
    },
    onSuccess: async (data, sourceContractId) => {
      if (profile) {
        await logActivity({
          actionType: 'contract_cloned',
          entityType: 'contracts',
          entityId: data.new_contract_id,
          description: 'Document duplicat ca ciornă',
          metadata: { source_contract_id: sourceContractId },
        });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.contract(data.new_contract_id) });
      toast.success('Document duplicat ca ciornă');
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message) || 'Eroare la duplicare');
    },
  });
};

// ───────────────────────────── DELETE ─────────────────────────────

export const useDeleteContract = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (id: string) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');

      // F4 (review-all 2026-05-09): the previous 3-step JS orchestration
      // (revert_sold_car_cascade RPC → cars.status='available' →
      // contracts.deleted_at) left a double-sale window — if the third
      // step failed mid-flight the car was already available while the
      // contract stayed active. The new `delete_contract_with_cascade`
      // RPC does all three in one transaction, so we either see the
      // delete fully applied or not at all.
      const { data, error } = await supabase.rpc('delete_contract_with_cascade', {
        p_contract_id: id,
      });
      if (error) throw error;

      const result = data as unknown as {
        contract_id: string;
        contract_number: string | null;
        customer_id: string | null;
        car_id: string | null;
        document_type: string;
        was_signed_sales: boolean;
      };

      return {
        id: result.contract_id,
        contractNumber: result.contract_number ?? undefined,
        customerId: result.customer_id ?? undefined,
        carId: result.car_id ?? undefined,
        documentType: result.document_type,
        wasSignedSales: result.was_signed_sales,
      };
    },
    onSuccess: async (result) => {
      const isTestDrive = result?.documentType === 'test_drive';

      if (profile && result) {
        await logActivity({
          actionType: isTestDrive ? 'test_drive_deleted' : 'contract_deleted',
          entityType: isTestDrive ? 'test_drives' : 'contracts',
          entityId: result.id,
          customerId: result.customerId || undefined,
          carId: result.carId || undefined,
          description: isTestDrive
            ? `Test drive șters: ${result.contractNumber || ''}`
            : `Document șters: ${result.contractNumber || ''}`,
        });
      }

      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.upcomingTestDrives() });
      if (result?.customerId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(result.customerId),
        });
      }
      if (result?.carId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(result.carId) });
      }

      // F6 (review-all 2026-05-09): when delete_contract_with_cascade
      // ran the reverse cascade for a signed sales contract, the car
      // and the pipeline deal both moved (sold → available, castigat →
      // negociere). The previous onSuccess only invalidated contracts
      // + calendar + test-drive caches, leaving cars list, pipeline
      // board, and per-customer state stale until manual refresh.
      if (result?.wasSignedSales) {
        queryClient.invalidateQueries({ queryKey: queryKeys.cars });
        queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
        queryClient.invalidateQueries({ queryKey: queryKeys.customers });
        queryClient.invalidateQueries({ queryKey: queryKeys.reportContracts() });
        queryClient.invalidateQueries({ queryKey: queryKeys.reportCars() });
      }

      toast.success(isTestDrive ? 'Test drive șters' : 'Document șters');
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message) || 'Eroare la ștergere');
    },
  });
};
