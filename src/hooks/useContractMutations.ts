import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import {
  ANNEX_SHORT_LABELS,
  ANNEX_TYPE_ORDER,
  type AnnexType,
  isSalesContractType,
  PARENT_CONTRACT_TYPE,
} from '@/lib/documentTypeGroups';
import { queryKeys } from '@/lib/queryKeys';
import { translateDbError } from '@/lib/translateDbError';

// ───────────────────────────── CREATE ─────────────────────────────

interface CreateContractContext {
  dealershipId: string;
  userId: string | null;
}

/**
 * Shared INSERT core — used by `useCreateContract` (single document) and
 * `useCreateContractPackage` (cvc_cadru + annexes, Task 17). Validation +
 * template resolution + insert; NO cache/toast side-effects here.
 */
async function createContractRow(input: CreateContractInput, ctx: CreateContractContext) {
  // Registry-validated type (replaces the static CONTRACT_TYPES
  // lookup): per-dealer custom types are creatable, unknown/inactive
  // slugs are rejected — no fallback to a built-in type's flags.
  // Dealer-scoped row wins over a global row with the same slug.
  const { data: typeRows, error: typeError } = await supabase
    .from('document_types')
    .select('requires_customer, requires_car, dealership_id')
    .eq('slug', input.document_type)
    .eq('is_active', true)
    .or(`dealership_id.eq.${ctx.dealershipId},dealership_id.is.null`);
  if (typeError) throw typeError;
  const typeRow =
    typeRows?.find((t) => t.dealership_id === ctx.dealershipId) ??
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
    .or(`dealership_id.eq.${ctx.dealershipId},dealership_id.is.null`);
  if (templateError) throw templateError;
  const templateRow =
    templateRows?.find((t) => t.dealership_id === ctx.dealershipId) ??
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
      dealership_id: ctx.dealershipId,
      created_by: ctx.userId,
      contract_number: '',
      document_type: input.document_type,
      parent_contract_id: input.parent_contract_id ?? null,
      // Din ce vânzare vine hârtia. Baza verifică potrivirea (dealership,
      // client, mașină) prin `_contracts_documentul_se_potriveste_cu_vanzarea`
      // — un document agățat de vânzarea altcuiva ar fi mai rău decât unul
      // nelegat.
      sale_id: input.sale_id ?? null,
      // 🟥 Din ce PROGRAMARE de test drive vine acordul.
      //
      // Lipsea din lista de mai jos, deși formularul o completa: măsurat pe
      // ecran 22 aug 2026 — alegeai programarea, formularul o arăta, apăsai
      // „Creează Document" și primeai „Valoare invalidă — verificați câmpurile".
      // Legătura se pierdea AICI, iar `contracts_acordul_nou_are_programare`
      // refuza o hârtie care, pe ecran, avea tot ce trebuia.
      //
      // Clasa e cunoscută în proiect: o listă de coloane scrisă de mână sare
      // exact câmpul nou. Paza: `acordulCereProgramarea.test.ts`.
      test_drive_id: input.test_drive_id ?? null,
      customer_id: input.customer_id ?? null,
      car_id: input.car_id ?? null,
      // Lăsat NULL, trigger-ul de poză îl umple din mașină. Trimis explicit,
      // câștigă valoarea din formular (prețul de listă corectat pe document).
      list_price_at_signing: input.list_price_at_signing ?? null,
      sale_price: input.sale_price ?? 0,
      down_payment: input.down_payment ?? null,
      discount: input.discount ?? null,
      payment_method: input.payment_method ?? null,
      lei_rate_mode: input.lei_rate_mode ?? 'bnr',
      lei_manual_rate: input.lei_manual_rate ?? null,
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
}

export const useCreateContract = () => {
  const queryClient = useQueryClient();
  const { profile, user } = useAuth();

  return useMutation({
    mutationFn: async (input: CreateContractInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      return createContractRow(input, {
        dealershipId: profile.dealership_id,
        userId: user?.id ?? null,
      });
    },
    onSuccess: async (data) => {
      // logActivity FIRST (INV-9), then invalidate
      const isTestDrive = data.document_type === 'test_drive';
      if (profile) {
        await logActivity({
          actionType: isTestDrive ? 'test_drive_created' : 'contract_created',
          // Rândul e despre un CONTRACT și poartă un id de contract, așa că
          // asta scrie. Aici a stat `isTestDrive ? 'test_drives' : …`, o
          // scriere pe care N-O CITEA NIMENI: fișa documentului filtrează
          // `'contracts'`, iar fișa programării filtrează `'test_drive'`
          // (singular) pe id-ul PROGRAMĂRII. Măsurat 22 aug 2026: acordul
          // TD-2026-0007 avea un rând în bază și scria pe ecran „Nicio
          // activitate înregistrată".
          entityType: 'contracts',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          // 🟥 Același neadevăr ca la anunțul de mai jos: „programat" descrie
          // punerea în agendă, care se face în modulul Test Drive. Aici se
          // creează HÂRTIA plimbării.
          description: isTestDrive
            ? `Acord de test drive creat: ${data.contract_number}`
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
      // Task 17: an annex created with a parent link must refresh the
      // parent's „Anexe" section.
      if (data.parent_contract_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.contractAnnexes(data.parent_contract_id),
        });
      }
      // 🟥 Acordul emis trebuie să apară pe fișa programării fără reîncărcare —
      // altfel agentul se întoarce acolo, nu vede banda, și tipărește încă unul.
      if (data.test_drive_id) {
        queryClient.invalidateQueries({ queryKey: ['acord-test-drive', data.test_drive_id] });
        queryClient.invalidateQueries({ queryKey: [...queryKeys.testDrives, 'pentru-document'] });
      }
      // 🟥 Aici scria „Test drive programat cu succes". Era adevărat pe vremea
      // când documentul ERA programarea. De pe 22 aug 2026 nu mai e: plimbarea
      // stă în agendă, hârtia e tipăritura ei. Un agent care citește „programat"
      // crede că a pus și întâlnirea în calendar — și n-o mai pune.
      toast.success(isTestDrive ? 'Acord de test drive creat' : 'Document creat cu succes');
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message) || 'Eroare la crearea documentului');
    },
  });
};

// ──────────────── CREATE PACKAGE — contract cadru + anexe (Task 17) ────────

export interface PackageSelection {
  anexa_spec: boolean;
  gdpr: boolean;
  pvr: boolean;
}

export interface CreateContractPackageInput {
  /** Existing cvc_cadru to attach to; when absent a new parent is created. */
  parentId?: string;
  /** Afacerea din care se naște tot pachetul — cadrul ȘI anexele lui. */
  sale_id?: string;
  customer_id?: string;
  car_id?: string;
  /** Prețul de listă tipărit — se moștenește de la cadru la fiecare anexă. */
  list_price_at_signing?: number;
  sale_price?: number;
  down_payment?: number;
  discount?: number;
  payment_method?: string;
  signed_date?: string;
  assigned_agent_id?: string;
  /**
   * Modul cursului de facturare. Contractul cadru îl TIPĂREȘTE la art. 4.1 prin
   * chip-ul `sale.lei_rate_source`, deci lipsa lui de aici nu era o omisiune
   * inofensivă: parentul se crea pe default-ul `bnr` și un contract încheiat pe
   * „BNR +1%" ieșea semnat cu „cursul BNR euro din ziua efectuării plății".
   */
  lei_rate_mode?: 'bnr' | 'bnr_plus1' | 'manual';
  lei_manual_rate?: number;
  contract_data?: Record<string, unknown>;
  selection: PackageSelection;
}

/** Minimal shape the package callers need (navigation + PDF kick-off). */
export interface PackageContractRef {
  id: string;
  document_type: string;
  contract_number: string;
  /** Afacerea cadrului — anexele o moștenesc, ca data și agentul. */
  sale_id: string | null;
  customer_id: string | null;
  car_id: string | null;
  sale_price: number;
  /** Inherited by the annexes — all three print a „Data:" line (2026-07-25). */
  signed_date: string | null;
  /**
   * Restul datelor pe care anexele le moștenesc de la contractul cadru
   * (2026-07-26). Anexa 1 tipărește reducerea comercială de când i-am repus
   * cele trei linii de preț din draft; fără moștenire ieșea „Reducere
   * comercială: —" pe hârtia primită de client, deși cadrul o avea.
   *
   * Agentul atribuit se moștenește din același motiv pentru care se moștenește
   * data: anexa aparține aceleiași vânzări.
   */
  discount: number | null;
  down_payment: number | null;
  payment_method: string | null;
  assigned_agent_id: string | null;
  /**
   * Prețul de listă tipărit. Anexa 1 îl scrie la „Preț Listă Autoturism" prin
   * chip-ul `car.list_price`, care de pe 2026-07-27 citește poza documentului.
   * Fără moștenire, anexa ar cădea pe prețul mașinii, iar cadrul ar avea cel
   * corectat pe document — două cifre diferite în același pachet.
   */
  list_price_at_signing: number | null;
}

export interface PackageAnnexFailure {
  type: AnnexType;
  label: string;
  /** Already passed through translateDbError — safe to show as-is. */
  message: string;
}

/**
 * Partial-failure result: the parent (and possibly some annexes) WERE
 * created and are KEPT — callers must treat this as "navigate to what
 * exists", not "retry the whole submit" (a retry would duplicate the
 * parent).
 */
export class ContractPackageError extends Error {
  readonly parent: PackageContractRef;
  readonly createdAnnexes: PackageContractRef[];
  readonly failures: PackageAnnexFailure[];

  constructor(args: {
    parent: PackageContractRef;
    createdAnnexes: PackageContractRef[];
    failures: PackageAnnexFailure[];
  }) {
    // Strip each reason's trailing period so the '; '-joined list reads as
    // ONE sentence, closed with a single '. ' before the final sentence.
    const detail = args.failures
      .map((f) => `${f.label}: ${f.message.replace(/\.$/, '')}`)
      .join('; ');
    super(
      `Pachetul a fost generat parțial. Anexe eșuate — ${detail}. Documentele deja create au fost păstrate.`
    );
    this.name = 'ContractPackageError';
    this.parent = args.parent;
    this.createdAnnexes = args.createdAnnexes;
    this.failures = args.failures;
  }
}

/** Shared between full-success and partial-failure paths — in BOTH cases
 *  rows were inserted, so the same caches must refresh. */
function invalidatePackageCaches(queryClient: QueryClient, parent: PackageContractRef) {
  queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
  queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
  queryClient.invalidateQueries({ queryKey: queryKeys.contractAnnexes(parent.id) });
  if (parent.customer_id) {
    queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(parent.customer_id) });
  }
  if (parent.car_id) {
    queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(parent.car_id) });
  }
}

/**
 * Creates a cvc_cadru parent (or reuses `parentId`) and then each selected
 * annex SEQUENTIALLY — annexes need the parent id, and sequential creation
 * keeps the partial-failure report deterministic (Anexa 1 → 2 → 3 order).
 * Annexes inherit customer_id / car_id / sale_price from the parent; the
 * GDPR annex is created WITHOUT a car (requires_car = false in registry).
 *
 * Partial-failure policy (documented choice): created rows are kept — no
 * silent rollback. The caller receives a ContractPackageError listing every
 * failed annex with its translated reason; the user can re-create just the
 * missing annex from the form (it will auto-link to this parent).
 */
export const useCreateContractPackage = () => {
  const queryClient = useQueryClient();
  const { profile, user } = useAuth();

  return useMutation({
    mutationFn: async (
      input: CreateContractPackageInput
    ): Promise<{ parent: PackageContractRef; annexes: PackageContractRef[] }> => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');
      const ctx: CreateContractContext = {
        dealershipId: profile.dealership_id,
        userId: user?.id ?? null,
      };

      let parent: PackageContractRef;
      if (input.parentId) {
        const { data, error } = await supabase
          .from('contracts')
          .select(
            'id, document_type, contract_number, sale_id, customer_id, car_id, sale_price, signed_date, discount, down_payment, payment_method, assigned_agent_id, list_price_at_signing'
          )
          .eq('id', input.parentId)
          .eq('dealership_id', ctx.dealershipId)
          // Review fix: only a cvc_cadru may parent annexes — an arbitrary
          // row id (even another annex) must not be accepted here.
          .eq('document_type', PARENT_CONTRACT_TYPE)
          .is('deleted_at', null)
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('Contractul cadru nu a fost găsit');
        parent = data;
      } else {
        parent = await createContractRow(
          {
            document_type: PARENT_CONTRACT_TYPE,
            sale_id: input.sale_id,
            customer_id: input.customer_id,
            car_id: input.car_id,
            list_price_at_signing: input.list_price_at_signing,
            sale_price: input.sale_price,
            down_payment: input.down_payment,
            discount: input.discount,
            payment_method: input.payment_method,
            signed_date: input.signed_date,
            assigned_agent_id: input.assigned_agent_id,
            lei_rate_mode: input.lei_rate_mode,
            lei_manual_rate: input.lei_manual_rate,
            contract_data: input.contract_data,
          },
          ctx
        );
        await logActivity({
          actionType: 'contract_created',
          entityType: 'contracts',
          entityId: parent.id,
          customerId: parent.customer_id || undefined,
          carId: parent.car_id || undefined,
          description: `Document creat: ${parent.contract_number}`,
        });
      }

      const annexes: PackageContractRef[] = [];
      const failures: PackageAnnexFailure[] = [];
      for (const annexType of ANNEX_TYPE_ORDER) {
        if (!input.selection[annexType]) continue;
        try {
          const annex = await createContractRow(
            {
              document_type: annexType,
              parent_contract_id: parent.id,
              // Anexa aparține aceleiași afaceri ca al ei cadru — la fel ca
              // data, agentul și prețul de listă, moștenite mai jos.
              sale_id: parent.sale_id ?? undefined,
              customer_id: parent.customer_id ?? undefined,
              car_id: annexType === 'gdpr' ? undefined : (parent.car_id ?? undefined),
              sale_price: parent.sale_price,
              // Inherit the parent's date: all three annex templates print a
              // „Data:" line, and until 2026-07-25 they were created without
              // one, so every annex in a package showed „—" while the contract
              // it belongs to showed the real date.
              signed_date: parent.signed_date ?? undefined,
              // Aceeași logică pentru restul datelor vânzării (2026-07-26).
              // Anexa 1 tipărește reducerea de când i-am repus liniile de preț
              // din draft — fără asta ieșea „Reducere comercială: —" pe anexă,
              // deși cadrul avea cifra. A treia oară când o listă de câmpuri
              // scrisă de mână rămâne în urmă față de ce tipăresc șabloanele.
              discount: parent.discount ?? undefined,
              down_payment: parent.down_payment ?? undefined,
              payment_method: parent.payment_method ?? undefined,
              assigned_agent_id: parent.assigned_agent_id ?? undefined,
              // A patra oară aceeași listă. Anexa 1 tipărește „Preț Listă
              // Autoturism"; fără asta ar lua prețul mașinii, iar cadrul pe cel
              // corectat pe document — pachetul s-ar contrazice pe hârtie.
              list_price_at_signing: parent.list_price_at_signing ?? undefined,
            },
            ctx
          );
          await logActivity({
            actionType: 'contract_created',
            entityType: 'contracts',
            entityId: annex.id,
            customerId: annex.customer_id || undefined,
            carId: annex.car_id || undefined,
            description: `Document creat: ${annex.contract_number}`,
          });
          annexes.push(annex);
        } catch (annexError) {
          failures.push({
            type: annexType,
            label: ANNEX_SHORT_LABELS[annexType],
            message:
              annexError instanceof Error
                ? translateDbError(annexError.message)
                : 'Eroare necunoscută',
          });
        }
      }

      if (failures.length > 0) {
        throw new ContractPackageError({ parent, createdAnnexes: annexes, failures });
      }
      return { parent, annexes };
    },
    onSuccess: (result) => {
      invalidatePackageCaches(queryClient, result.parent);
      const n = result.annexes.length;
      toast.success(`Pachet generat: contract + ${n} ${n === 1 ? 'anexă' : 'anexe'}`);
    },
    onError: (error: Error) => {
      if (error instanceof ContractPackageError) {
        // Rows WERE created before the failure — refresh caches anyway.
        invalidatePackageCaches(queryClient, error.parent);
        toast.error(error.message);
        return;
      }
      toast.error(translateDbError(error.message) || 'Eroare la generarea pachetului');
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
        // D-M5: `actionType` și descrierea se ramifică pe `document_type`,
        // ca la CREATE/DELETE — altfel o modificare de acord se citea ca
        // modificare de contract.
        //
        // ⚠️ `entityType` NU se mai ramifică. Ramificarea de aici a fost
        // scrisă pe presupunerea că fișa programării filtrează
        // `entity_type='test_drives'`. Nu asta filtrează — vezi comentariul
        // de mai jos. Presupunerea n-a fost măsurată atunci.
        await logActivity({
          actionType: isTestDrive
            ? isSigned
              ? 'test_drive_completed'
              : 'test_drive_updated'
            : isSigned
              ? 'contract_signed'
              : 'contract_updated',
          // Rândul e despre un CONTRACT și poartă un id de contract, așa că
          // asta scrie. Aici a stat `isTestDrive ? 'test_drives' : …`, o
          // scriere pe care N-O CITEA NIMENI: fișa documentului filtrează
          // `'contracts'`, iar fișa programării filtrează `'test_drive'`
          // (singular) pe id-ul PROGRAMĂRII. Măsurat 22 aug 2026: acordul
          // TD-2026-0007 avea un rând în bază și scria pe ecran „Nicio
          // activitate înregistrată".
          entityType: 'contracts',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: isTestDrive
            ? statusLabel
              ? `Acord de test drive actualizat: ${statusLabel}`
              : `Acord de test drive actualizat: ${data.contract_number}`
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
      // Starea s-a schimbat, deci și răspunsul la „poate pleca documentul?".
      // Fără asta, butonul „Șterge" ar mai apărea o clipă pe un document tocmai
      // semnat — iar apoi ar da eroare.
      queryClient.invalidateQueries({ queryKey: queryKeys.deCeRamaneDocumentul(data.id) });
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
        // `pdf_url: null` — orice scriere de corp invalidează forma tipăribilă
        // pusă în cache. `useContractPdfDownload` servește `pdf_url` VERBATIM
        // când există, pe ORICE status, așa că fără linia asta o ciornă
        // reîmprospătată din șablon ar continua să livreze PDF-ul dinainte.
        // Aceeași regulă pe care sincronizarea de preț o aplică deja; aici
        // lipsea. Obiectul vechi din storage rămâne pe seama măturii existente —
        // un fișier orfan e mai ieftin decât un document greșit.
        .update({ body_json: input.body_json, body_html: input.body_html, pdf_url: null })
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
      // Anularea lasă o urmă în jurnal, iar urma aia e chiar al doilea motiv
      // pentru care documentul rămâne. Deci răspunsul se schimbă aici.
      queryClient.invalidateQueries({ queryKey: queryKeys.deCeRamaneDocumentul(variables.id) });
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
      // The generated PDF (pdf_url, written at „Marchează generat") must NOT
      // survive the revert: the body is about to change, and a stale pdf_url
      // would make „Descarcă PDF" serve the PREVIOUS revision forever if the
      // next mark's best-effort render fails. The RPC predates PDF-at-mark and
      // clears only original_pdf_path, so the hook clears pdf_url itself —
      // same non-atomic best-effort tier as the storage cleanup below.
      // (Atomic home is the RPC; fold it in at the next migration pass.)
      const { data: pre } = await supabase
        .from('contracts')
        .select('pdf_url')
        .eq('id', contractId)
        .maybeSingle();
      const supersededPdfPath = pre?.pdf_url ?? null;

      const { data, error } = await supabase.rpc('revert_contract_to_draft', {
        p_contract_id: contractId,
      });
      if (error) throw error;
      const result = data as unknown as {
        contract_id: string;
        new_status: string;
        archived_pdf_path: string | null;
      };

      if (supersededPdfPath) {
        const { error: clearError } = await supabase
          .from('contracts')
          .update({ pdf_url: null })
          .eq('id', contractId);
        if (clearError) {
          // The revert itself is committed; a failed clear only risks a stale
          // download until the next successful mark — surface it for sweeping.
          if (typeof window !== 'undefined' && window.Sentry?.captureException) {
            window.Sentry.captureException(clearError, {
              extra: { phase: 'revert.pdf_url_clear', contractId },
            });
          } else {
            console.warn('pdf_url clear on revert failed:', clearError);
          }
        } else {
          // Best-effort orphan cleanup, mirroring archived_pdf_path below.
          const { error: removeError } = await supabase.storage
            .from('contract-files')
            .remove([supersededPdfPath]);
          if (removeError) {
            if (typeof window !== 'undefined' && window.Sentry?.captureException) {
              window.Sentry.captureException(removeError, {
                extra: {
                  phase: 'revert.generated_pdf_remove',
                  contractId,
                  path: supersededPdfPath,
                },
              });
            } else {
              console.warn('Superseded generated-PDF cleanup failed:', removeError);
            }
          }
        }
      }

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

// ──────────────── CLONE TO DRAFT — REMOVED 2026-07-02 ─────────────────────
//
// `useCloneContractToDraft` („Duplică ca ciornă" on cancelled/reziliat) was
// deleted along with every other contract-duplication entry point (user:
// documents must not be duplicable). The `clone_contract_to_draft` RPC was
// dropped from the DB too (migration 20260702035220, user-confirmed).

// ───────────────────────────── DELETE ─────────────────────────────

export const useDeleteContract = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (id: string) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');

      // 🟥 Aici ștergerea făcea, pe furiș, o schimbare de stare a vânzării:
      // pentru un contract SEMNAT chema `revert_sold_car_cascade` și punea
      // mașina înapoi pe „disponibil". Fără să întrebe, fără motiv scris, fără
      // urmă în jurnal — și contractul dispărea din blocajele mașinii, ale
      // vânzării și ale clientului, adică poarta se deschidea dinăuntru.
      //
      // Din 17 aug 2026 baza refuză ștergerea unui contract semnat. Drumul
      // corect e `cancel_signed_contract` („Anulează contractul"), care cere
      // motivul, păstrează rândul și numărul, și întreabă explicit ce se
      // întâmplă cu mașina, cu vânzarea și cu clientul.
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
        annexes_deleted: number;
        storage_paths: string[];
      };

      // Rândurile cad în cascadă, fișierele NU. Baza le adună înainte să
      // șteargă și ni le dă înapoi ca să le scoatem din depozit — altfel ar
      // rămâne acolo PDF-uri și atașamente ale unui document care nu mai
      // există, cu datele omului în ele. Același tipar ca la comenzile de
      // service (`delete_service_order_cascade`).
      if (result.storage_paths?.length) {
        const { error: removeError } = await supabase.storage
          .from('contract-files')
          .remove(result.storage_paths);
        if (removeError) {
          // Rândul e deja șters; o eroare de depozit lasă doar fișiere orfane,
          // vizibile numai adminului. Se raportează, nu se aruncă înapoi în
          // fața omului o ștergere care de fapt a reușit.
          if (typeof window !== 'undefined' && window.Sentry?.captureException) {
            window.Sentry.captureException(removeError, {
              extra: { phase: 'delete_contract.storage_remove', contractId: id },
            });
          }
        }
      }

      return {
        id: result.contract_id,
        contractNumber: result.contract_number ?? undefined,
        customerId: result.customer_id ?? undefined,
        carId: result.car_id ?? undefined,
        documentType: result.document_type,
        annexesDeleted: result.annexes_deleted ?? 0,
      };
    },
    onSuccess: async (result) => {
      const isTestDrive = result?.documentType === 'test_drive';

      if (profile && result) {
        await logActivity({
          actionType: isTestDrive ? 'test_drive_deleted' : 'contract_deleted',
          // Rândul e despre un CONTRACT și poartă un id de contract, așa că
          // asta scrie. Aici a stat `isTestDrive ? 'test_drives' : …`, o
          // scriere pe care N-O CITEA NIMENI: fișa documentului filtrează
          // `'contracts'`, iar fișa programării filtrează `'test_drive'`
          // (singular) pe id-ul PROGRAMĂRII. Măsurat 22 aug 2026: acordul
          // TD-2026-0007 avea un rând în bază și scria pe ecran „Nicio
          // activitate înregistrată".
          entityType: 'contracts',
          entityId: result.id,
          customerId: result.customerId || undefined,
          carId: result.carId || undefined,
          description: isTestDrive
            ? `Acord de test drive șters: ${result.contractNumber || ''}`
            : `Document șters: ${result.contractNumber || ''}`,
        });
      }

      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.upcomingTestDrives() });
      // Task 17: ștergerea unui contract-părinte îi DUCE anexele cu el
      // (`contracts_parent_contract_id_fkey` e `ON DELETE CASCADE`, verificat
      // 22 aug 2026 — comentariul de dinainte zicea SET NULL, adică exact pe
      // dos), iar ștergerea unei anexe scurtează lista părintelui. Răspunsul
      // RPC nu poartă `parent_contract_id`, deci se invalidează pe prefix
      // (INV-51). Ce se pierde e anunțat înainte, în `ContractAnnexesDeleteNotice`,
      // iar `delete_contract_with_cascade` strânge și fișierele anexelor.
      queryClient.invalidateQueries({ queryKey: queryKeys.contractAnnexesPrefix });
      queryClient.invalidateQueries({ queryKey: queryKeys.contractParentPrefix });
      if (result?.customerId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(result.customerId),
        });
      }
      if (result?.carId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(result.carId) });
      }

      // Aici se împrospătau mașinile, pipeline-ul și clienții, pentru că
      // ștergerea unui contract semnat le muta pe toate. Nu se mai poate
      // întâmpla: baza refuză ștergerea unui contract semnat, iar mutările
      // alea se fac acum doar prin „Anulează contractul", care își
      // împrospătează singur cache-urile (vezi `useCancelSignedContract`).

      // Se șterge HÂRTIA, nu plimbarea din agendă — vezi anunțul de la creare.
      toast.success(isTestDrive ? 'Acord de test drive șters' : 'Document șters');
    },
    onError: (error: Error) => {
      toast.error(translateDbError(error.message) || 'Eroare la ștergere');
    },
  });
};
