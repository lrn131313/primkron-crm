import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Car,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Landmark,
  type LucideIcon,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
// Safe import: documentTypeGroups only type-imports from this file (erased
// at runtime), so the module cycle is compile-time only.
import type { CandidatParinte } from '@/lib/contracts/annexMatching';
import { ANNEX_TYPES, PARENT_CONTRACT_TYPE } from '@/lib/documentTypeGroups';
import { queryKeys } from '@/lib/queryKeys';

// Re-export mutations from extracted hook (Slice 3 — separate concerns)
export {
  useCreateContract,
  useDeleteContract,
  useUpdateContract,
} from '@/hooks/useContractMutations';

// Types
export interface Contract {
  id: string;
  dealership_id: string;
  customer_id: string;
  car_id: string | null;
  /** Annex → parent contract link (cvc_cadru parent); NULL for standalone docs. */
  parent_contract_id: string | null;
  contract_number: string;
  document_type: ContractType;
  document_number: string | null;
  sale_price: number;
  down_payment: number | null;
  /** Negotiated discount — contracts column `discount` (NOT discount_amount). */
  discount: number | null;
  payment_method: string | null;
  status: ContractStatus;
  signed_date: string | null;
  pdf_url: string | null;
  notes: string | null;
  cost_at_signing: number | null;
  list_price_at_signing: number | null;
  test_drive_date: string | null;
  test_drive_route: string | null;
  test_drive_duration: number | null;
  test_drive_km_start: number | null;
  test_drive_interested: boolean | null;
  assigned_agent_id: string | null;
  /** Lei conversion (national form). Mode + optional manual rate set in the
   *  form; `lei_rate_used` snapshotted at generate. */
  lei_rate_mode: string | null;
  lei_manual_rate: number | null;
  lei_rate_used: number | null;
  /**
   * Curs BNR îngheţat la generare, pentru RAPORTARE. Diferit de
   * `lei_rate_used`, care e cursul comercial tipărit pe contract.
   */
  fx_rate_at_signing: number | null;
  contract_data: Record<string, unknown> | null;
  /**
   * Beneficiile incluse în preț, un rând per beneficiu.
   *
   * Coloana exista în bază din start și n-o citea nimeni; în locul ei,
   * șabloanele tipăreau un rând-exemplu scris de noi. Acum e chip
   * (`contract.offer_benefits`) — dacă e goală, pe hârtie apare eticheta
   * câmpului, nu o propoziție inventată de aplicație.
   */
  offer_benefits: string[] | null;
  // D-U6 Slice 4b — Tiptap editor payload. `body_json` is the source of
  // truth for the editor; `body_html` is the rendered HTML used by the PDF
  // generator. `version` is the optimistic-lock counter bumped by the
  // `bump_contracts_version` BEFORE UPDATE trigger.
  body_json: Record<string, unknown> | null;
  body_html: string | null;
  version: number;
  // D-U7 — three-stage version tracking.
  original_pdf_path: string | null;
  signed_pdf_path: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  // Joined data
  customer?: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    email: string;
    phone: string;
    // Extended identity fields — selected ONLY by the single-contract
    // query (`useContract`); the LIST query stays slim, hence `?:`.
    // Both queries cast into this one type honestly: list rows simply
    // don't carry the optional keys.
    cnp?: string | null;
    cui?: string | null;
    reg_commerce?: string | null;
    legal_form?: string | null;
    id_series?: string | null;
    id_number?: string | null;
    id_issued_by?: string | null;
    street?: string | null;
    street_number?: string | null;
    building?: string | null;
    staircase?: string | null;
    floor?: string | null;
    apartment?: string | null;
    city?: string;
    county?: string | null;
    postal_code?: string | null;
    country?: string | null;
    iban?: string | null;
    bank?: string | null;
    driving_license_number?: string | null;
    birth_date?: string | null;
    representative_first_name?: string | null;
    representative_last_name?: string | null;
    representative_position?: string | null;
    representative_cnp?: string | null;
    representative_id_series?: string | null;
    representative_id_number?: string | null;
    representative_driving_license?: string | null;
  };
  car?: {
    id: string;
    make: string;
    model: string;
    year: number;
    vin: string;
    stock_number: string;
    // Extended spec fields — single-contract query only (optional, see
    // the customer note above).
    fabrication_date?: string | null;
    first_registration_date?: string | null;
    trim?: string | null;
    color_exterior?: string | null;
    color_type?: string | null;
    vat_deductible?: boolean | null;
    tva_la_marja?: boolean | null;
    engine?: string | null;
    engine_serial?: string | null;
    mileage?: number | null;
    engine_capacity_cc?: number | null;
    fuel_type?: string | null;
    battery?: string | null;
    horsepower?: number | null;
    transmission?: string | null;
    body_type?: string | null;
    drivetrain?: string | null;
    co2_emissions?: number | null;
    emission_standard?: string | null;
    itp_expiry_date?: string | null;
    civ_series?: string | null;
    registration_number?: string | null;
    features?: string[] | null;
    documents?: string[] | null;
    list_price?: number | null;
  };
  creator?: {
    full_name: string;
  };
  /**
   * Agentul de pe DOSAR. Lista arăta `creator` sub eticheta „Agent" — adică
   * cine a tastat documentul, nu cine răspunde de el. Un coleg avea 4 dosare
   * pe numele lui şi 0 documente tastate de el.
   */
  agent?: {
    full_name: string;
  } | null;
}

export interface ContractTypeInfo {
  value: ContractType;
  label: string;
  description: string;
  icon: LucideIcon;
  requiresCar: boolean;
  requiresCustomer: boolean;
}

/**
 * Compile-time fallback for the `document_types` registry. MUST mirror the
 * seed in migration `20260611120100_document_module_foundations.sql`
 * (same slugs, labels, descriptions, requires-flags, display order).
 * Registry-driven surfaces (DocumentTypeSelector) use this only while the
 * registry query loads.
 */
export const CONTRACT_TYPES: ContractTypeInfo[] = [
  {
    value: 'oferta',
    label: 'Ofertă Autorulat',
    description: 'Ofertă de preț autoturism rulat (specificații + beneficii + preț)',
    icon: Tag,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'cvc_cadru',
    label: 'Contract Vânzare-Cumpărare cadru',
    description: 'Contract V-C cadru pentru autovehicul rulat (clauze extinse)',
    icon: FileText,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'anexa_spec',
    label: 'Anexa 1 — Specificație autoturism',
    description: 'Specificație tehnică + dotări, anexă la contractul cadru',
    icon: FileSpreadsheet,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'gdpr',
    label: 'Anexa 2 — Acord prelucrare date (GDPR)',
    description: 'Notă de informare + consimțământ GDPR, anexă la contractul cadru',
    icon: ShieldCheck,
    requiresCar: false,
    requiresCustomer: true,
  },
  {
    value: 'pvr',
    label: 'Anexa 3 — Proces Verbal Predare-Primire',
    description: 'PV predare-primire autoturism (PF/PJ), anexă la contractul cadru',
    icon: FileCheck2,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'cvc_national',
    label: 'Contract Înstrăinare-Dobândire (național)',
    description: 'Formular oficial de înstrăinare-dobândire mijloc de transport',
    icon: Landmark,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'test_drive',
    label: 'Formular Test Drive',
    description: 'Acord și declarație pentru test drive',
    icon: Car,
    requiresCar: true,
    requiresCustomer: true,
  },
] as const;

export type ContractType =
  | 'oferta'
  | 'cvc_cadru'
  | 'anexa_spec'
  | 'gdpr'
  | 'pvr'
  | 'cvc_national'
  | 'test_drive';

export const CONTRACT_STATUSES = [
  { value: 'draft', label: 'Ciornă', color: 'gray' },
  { value: 'generated', label: 'Generat', color: 'blue' },
  { value: 'trimis', label: 'Trimis', color: 'cyan' },
  { value: 'signed', label: 'Semnat', color: 'green' },
  { value: 'cancelled', label: 'Anulat', color: 'red' },
  { value: 'reziliat', label: 'Reziliat', color: 'orange' },
] as const;

export type ContractStatus = 'draft' | 'generated' | 'trimis' | 'signed' | 'cancelled' | 'reziliat';

export interface ContractFilters {
  search?: string;
  documentTypes?: ContractType[];
  statuses?: ContractStatus[];
  agentIds?: string[];
  customerId?: string;
  carId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateContractInput {
  /**
   * Registry slug, NOT the narrow `ContractType` union: per-dealer custom
   * types must be creatable. useCreateContract validates the slug against
   * the active `document_types` registry and rejects unknown/inactive ones.
   */
  document_type: string;
  /** Task 17: links an annex (anexa_spec/gdpr/pvr) to its cvc_cadru parent. */
  parent_contract_id?: string | null;
  /**
   * Din ce vânzare vine documentul (2026-08-07). Multe-la-unu: o vânzare are
   * contract cadru, anexe, GDPR, proces-verbal. NU se confundă cu
   * `sales.contract_id`, care e unu-la-unu şi spune care hârtie ESTE vânzarea.
   *
   * Opţional: contractul cadru se face şi fără vânzare — semnarea lui e ceea ce
   * o naşte. Când e completat, baza verifică potrivirea prin
   * `_contracts_documentul_se_potriveste_cu_vanzarea`.
   */
  sale_id?: string;
  /**
   * Din ce PROGRAMARE de test drive vine acordul (2026-08-22). Unu-la-unu prin
   * `uq_un_acord_viu_pe_test_drive`: o programare are cel mult un acord VIU
   * (unul anulat sau reziliat nu mai ţine locul, deci se poate face altul).
   *
   * Obligatoriu pe acordurile NOI — `contracts_acordul_nou_are_programare`.
   * Ownerul: „nu poţi genera acord test drive fără să ai intrare de test drive".
   */
  test_drive_id?: string;
  customer_id?: string;
  car_id?: string;
  signed_date?: string;
  /**
   * Prețul de listă tipărit pe acest document (chip `car.list_price`). Trimis
   * explicit din formular; trigger-ul `snapshot_car_costs_on_contract` îl umple
   * din mașină doar când lipsește, iar `prevent_snapshot_overwrite` îl îngheață
   * după generare.
   */
  list_price_at_signing?: number;
  sale_price?: number;
  down_payment?: number;
  /**
   * Negotiated discount → the `contracts.discount` COLUMN (the `sale.discount`
   * chip resolves from there). Before 2026-07-25 the wizard wrote it into the
   * `contract_data` JSONB blob instead, so every document printed „0 €".
   */
  discount?: number;
  payment_method?: string;
  lei_rate_mode?: 'bnr' | 'bnr_plus1' | 'manual';
  lei_manual_rate?: number | null;
  notes?: string;
  customer_feedback?: string;
  test_drive_date?: string;
  test_drive_route?: string;
  test_drive_duration?: number;
  test_drive_km_start?: number;
  test_drive_km_end?: number;
  assigned_agent_id?: string;
  status?: ContractStatus;
  test_drive_interested?: boolean;
  contract_data?: Record<string, unknown>;
}

// DOC Slice 3: `document_type` is set at creation only — see migration
// 20260508140000 + the BEFORE UPDATE trigger that raises 42501 if a
// non-saas_admin caller tries to change it. Omitting the field from
// the update type makes the constraint visible at the type level.
//
// `expected_status` is the optimistic-lock guard (Codex audit, Fix 2):
// when provided, the UPDATE adds `.eq('status', expected_status)` so a
// stale tab racing against another tab's mutation gets a zero-row
// response (translated into "Documentul a fost modificat din altă
// parte") instead of silently flipping into a different transition.
export interface UpdateContractInput extends Partial<Omit<CreateContractInput, 'document_type'>> {
  id: string;
  status?: ContractStatus;
  expected_status?: ContractStatus;
  lei_rate_used?: number | null;
}

/**
 * Strict canonical contract state machine (mirrors migration
 * 20260509150000). Returns the statuses that the given current status
 * can legally transition INTO. Same-status is implicit (no-op).
 *
 * Keep this in sync with the DB allowlist — the trigger is the final
 * defense, but the UI uses this to disable forbidden options upfront.
 */
const ALLOWED_STATUS_TRANSITIONS: Record<ContractStatus, ContractStatus[]> = {
  draft: ['generated', 'cancelled'],
  generated: ['draft', 'trimis', 'cancelled'],
  trimis: ['signed', 'cancelled', 'reziliat'],
  signed: ['cancelled', 'reziliat'],
  cancelled: [],
  reziliat: [],
};

export function getAllowedStatusTransitions(current: ContractStatus): ContractStatus[] {
  return ALLOWED_STATUS_TRANSITIONS[current] ?? [];
}

export function isValidStatusTransition(from: ContractStatus, to: ContractStatus): boolean {
  if (from === to) return true;
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Tranziţiile pe care le poate face DOAR ecranul lor, nu un selector generic de
 * status (lista de documente, antetul paginii de detaliu).
 *
 * `draft → generated` nu e o schimbare de coloană: îngheaţă valorile chip-urilor
 * în `body_json`/`body_html` şi randează PDF-ul — `DocumentActions.handleGenerate`
 * (DocumentActions.tsx:153, singurul apelant al lui `freezeChips`). Un selector
 * generic n-are rezolvatorul de chip-uri (`DocumentVariablesProvider` trăieşte
 * doar în editor), deci ar comuta doar statusul; `contractVariable.renderHTML`
 * (variableNode.ts:88-103) cade atunci pe ETICHETĂ, iar `api/generate-pdf.ts`
 * tipăreşte `body_html` verbatim. Pe hârtia clientului: „Marca", „Model" în loc
 * de „BMW", „X5".
 *
 * Derivată din `ALLOWED_STATUS_TRANSITIONS` — nu o a doua listă scrisă de mână,
 * ci aceeaşi listă minus tranziţiile cu efecte laterale. Trigger-ul
 * `trg_contracts_chipuri_inghetate` (migrarea 20260728025452) respinge oricum
 * scrierea; asta e doar partea de UI care nu o mai propune.
 */
const EDITOR_ONLY_TRANSITIONS: ReadonlySet<string> = new Set(['draft→generated']);

/** Sub-linie scurtă, în opţiunea dezactivată din selector. */
export const EDITOR_ONLY_TRANSITION_HINT = 'Se face din editor';

/** Explicaţia completă, afişată o singură dată sub selectorul de status. */
export const EDITOR_ONLY_TRANSITION_REASON =
  'Deschide documentul și apasă „Marchează generat" în editor: abia acolo valorile se fixează în text și se creează PDF-ul.';

export function isEditorOnlyTransition(from: ContractStatus, to: ContractStatus): boolean {
  return EDITOR_ONLY_TRANSITIONS.has(`${from}→${to}`);
}

export function getPickerStatusTransitions(current: ContractStatus): ContractStatus[] {
  return getAllowedStatusTransitions(current).filter((to) => !isEditorOnlyTransition(current, to));
}

/**
 * Formularul de DATE (`/documente/:id/editare`) scrie doar pe ciorne.
 *
 * Pe un document ne-ciornă textul e deja îngheţat în `body_json`; formularul
 * schimbă coloanele (`sale_price`, `discount`, `down_payment`, `payment_method`,
 * clientul, maşina) fără să poată rescrie corpul. Rezultatul trecea tăcut:
 * aplicaţia arăta o cifră, hârtia semnată alta. Iar RLS-ul e agnostic la status
 * (politica „Users can update contracts" filtrează doar dealership + plan), deci
 * nici măcar un contract SEMNAT nu era apărat.
 *
 * De ce nu „permitem şi re-îngheţăm": ar fi a doua implementare a îngheţării, în
 * afara editorului. Şi ar fi incoerentă — `prevent_snapshot_overwrite` refuză
 * deja modificarea lui `list_price_at_signing` după ciornă, iar
 * `prevent_fx_rate_overwrite` pe `fx_rate_at_signing`. O re-îngheţare parţială
 * ar produce un document cu preţul de listă vechi şi preţul final nou.
 *
 * Uşa înapoi există şi e atomică: `revert_contract_to_draft` (dezgheaţă
 * chip-urile, şterge PDF-ul, bumpează `version`). Mesajele de mai jos spun unde
 * e butonul, fiindcă stă în meniul „Trimite ▾" şi nu se vede de la sine.
 *
 * `Record<ContractStatus, …>` intenţionat, NU un `switch`: proiectul are
 * `strict: false`, deci un `switch` neexhaustiv ar returna tăcut `undefined` la
 * adăugarea unui status nou. Cu `Record`, compilatorul cere cheia.
 */
const DOCUMENT_DATA_EDIT_BLOCK_REASONS: Record<ContractStatus, string | null> = {
  draft: null,
  generated:
    'Documentul e generat: textul lui e deja fixat, așa că o modificare aici ar schimba doar cifrele din aplicație, nu și hârtia primită de client. Deschide documentul și apasă „Editează din nou" (în meniul „Trimite") ca să-l readuci la ciornă, modifică, apoi marchează-l din nou generat.',
  trimis:
    'Documentul a fost trimis cumpărătorului și nu mai poate fi modificat. Dacă e nevoie de altceva, anulează-l și creează unul nou.',
  signed:
    'Documentul este semnat și nu poate fi modificat. Modificarea cifrelor aici nu ar schimba hârtia semnată de client.',
  cancelled: 'Documentul este anulat și nu mai poate fi editat. Creează unul nou dacă e necesar.',
  reziliat: 'Documentul este reziliat și nu mai poate fi editat. Creează unul nou dacă e necesar.',
};

export function isDocumentDataEditable(status: ContractStatus): boolean {
  return DOCUMENT_DATA_EDIT_BLOCK_REASONS[status] === null;
}

/** `null` din tabel devine `undefined` la graniţă — prop-urile de UI cer `string | undefined`. */
export function documentDataEditBlockedReason(status: ContractStatus): string | undefined {
  return DOCUMENT_DATA_EDIT_BLOCK_REASONS[status] ?? undefined;
}

// Helper functions

/** `getContractTypeInfo` result — `value` widens to `string` because the
 * input slug may be a per-dealer custom type or a pre-wipe legacy row. */
export interface ResolvedContractTypeInfo extends Omit<ContractTypeInfo, 'value'> {
  value: string;
}

/**
 * Resolves a slug to its static metadata. Unknown slugs (per-dealer custom
 * types, pre-wipe legacy rows) get a SYNTHESIZED fallback — raw slug as
 * label beats showing the wrong built-in label (the old `CONTRACT_TYPES[0]`
 * fallback rendered every custom type as „Ofertă Autorulat").
 * Better future path: resolve labels from the `document_types` registry
 * (useDocumentTypes/findDocumentType) wherever a query context exists.
 */
export const getContractTypeInfo = (type: string): ResolvedContractTypeInfo => {
  return (
    CONTRACT_TYPES.find((t) => t.value === type) ?? {
      value: type,
      label: type,
      description: '',
      icon: FileText,
      requiresCar: false,
      requiresCustomer: false,
    }
  );
};

export const getContractStatusInfo = (status: ContractStatus) => {
  return CONTRACT_STATUSES.find((s) => s.value === status) || CONTRACT_STATUSES[0];
};

// Hooks
export const useContracts = (filters?: ContractFilters) => {
  const { profile } = useAuth();

  return useQuery({
    placeholderData: keepPreviousData,
    // D-M16: queryKey uses the shared `queryKeys.contracts` prefix so
    // mutations invalidating with the same factory key match this query.
    queryKey: [...queryKeys.contracts, profile?.dealership_id, filters],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      let query = supabase
        .from('contracts')
        .select(`
          *,
          customer:customers!contracts_customer_id_fkey(
            id, first_name, last_name, company_name, customer_type, email, phone
          ),
          car:cars!contracts_car_id_fkey(
            id, make, model, year, vin, stock_number
          ),
          creator:profiles!contracts_created_by_fkey(full_name),
          agent:profiles!contracts_assigned_agent_id_fkey(full_name)
        `)
        .eq('dealership_id', profile.dealership_id)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false, nullsFirst: false });

      if (filters?.documentTypes && filters.documentTypes.length > 0) {
        query = query.in('document_type', filters.documentTypes);
      }
      if (filters?.statuses && filters.statuses.length > 0) {
        query = query.in('status', filters.statuses);
      }
      if (filters?.agentIds && filters.agentIds.length > 0) {
        // Agentul de pe dosar, nu cine a tastat — vezi `useContractsPaginated`.
        query = query.in('assigned_agent_id', filters.agentIds);
      }
      if (filters?.customerId) {
        query = query.eq('customer_id', filters.customerId);
      }
      if (filters?.carId) {
        query = query.eq('car_id', filters.carId);
      }
      if (filters?.dateFrom) {
        query = query.gte('created_at', filters.dateFrom);
      }
      if (filters?.dateTo) {
        const endOfDay = filters.dateTo.includes('T')
          ? filters.dateTo
          : `${filters.dateTo}T23:59:59.999Z`;
        query = query.lte('created_at', endOfDay);
      }
      // Search filtering is done client-side to also match customer name and car

      const { data, error } = await query;
      if (error) throw error;
      return data as Contract[];
    },
    enabled: !!profile?.dealership_id,
  });
};

export const useContract = (id: string) => {
  const { profile } = useAuth();

  return useQuery({
    // D-M16: extend `queryKeys.contract(id)` with dealership_id so cache
    // evicts on tenant switch but `invalidateQueries({ queryKey:
    // queryKeys.contract(id) })` still matches via prefix.
    queryKey: [...queryKeys.contract(id), profile?.dealership_id],
    queryFn: async () => {
      // D-M6: defense-in-depth tenant filter + soft-delete filter.
      // RLS already gates this query, but explicit dealership_id makes the
      // query intent loud at the call site and protects future refactors.
      // `deleted_at IS NULL` matches the list query's filter — soft-deleted
      // contracts must not surface to the detail page either.
      const { data, error } = await supabase
        .from('contracts')
        .select(`
          *,
          customer:customers!contracts_customer_id_fkey(
            id, first_name, last_name, company_name, customer_type, email, phone,
            city, county, street, street_number, building, staircase, floor, apartment,
            postal_code, country, cnp, cui, representative_cnp, representative_id_series, representative_id_number, id_series, id_number, id_issued_by, reg_commerce, legal_form, representative_first_name, representative_last_name, representative_position, representative_driving_license,
            iban, bank, driving_license_number, birth_date
          ),
          car:cars!contracts_car_id_fkey(
            id, make, model, year, vin, stock_number, color_exterior, color_type, engine,
            transmission, mileage, list_price, horsepower, drivetrain, fuel_type, body_type, battery,
            engine_serial, engine_capacity_cc, emission_standard, co2_emissions,
            civ_series, features, documents, num_keys, trim, doors, generation,
            fabrication_date, first_registration_date, itp_expiry_date, registration_number,
            vat_deductible, tva_la_marja, registered_in_romania,
            certificat_autenticitate_seria, certificat_autenticitate_numar
          )
        `)
        .eq('id', id)
        .eq('dealership_id', profile?.dealership_id ?? '')
        .is('deleted_at', null)
        .maybeSingle();

      if (error) throw error;
      return data as Contract | null;
    },
    enabled: !!id && !!profile?.dealership_id,
  });
};

export const useContractSnapshot = (contractId: string) => {
  const { profile } = useAuth();

  return useQuery({
    // D-M16: factory key + dealership tail; invalidation via
    // `queryKeys.contractSnapshot(id)` matches as prefix.
    queryKey: [...queryKeys.contractSnapshot(contractId), profile?.dealership_id],
    queryFn: async () => {
      // D-M7: defense-in-depth tenant filter on the snapshot query.
      const { data, error } = await supabase
        .from('contract_party_snapshots')
        .select('*')
        .eq('contract_id', contractId)
        .eq('dealership_id', profile?.dealership_id ?? '')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
    enabled: !!contractId && !!profile?.dealership_id,
  });
};

// ──────────────── Annex ↔ parent contract linking (Task 17) ────────────────

/** Slim child row for the detail page „Anexe" section + delete-impact list.
 *  `document_type` mirrors Contract's compile-time union — annexes are only
 *  ever created as anexa_spec/gdpr/pvr (package + auto-link paths). */
export interface ContractAnnexSummary {
  id: string;
  document_type: ContractType;
  contract_number: string;
  status: ContractStatus;
}

/** Annexes linked to a parent contract (cvc_cadru), soft-deleted excluded. */
export const useContractAnnexes = (contractId: string) => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: [...queryKeys.contractAnnexes(contractId), profile?.dealership_id],
    queryFn: async (): Promise<ContractAnnexSummary[]> => {
      const { data, error } = await supabase
        .from('contracts')
        .select('id, document_type, contract_number, status')
        .eq('parent_contract_id', contractId)
        .eq('dealership_id', profile?.dealership_id ?? '')
        .is('deleted_at', null)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return (data ?? []) as ContractAnnexSummary[];
    },
    enabled: !!contractId && !!profile?.dealership_id,
  });
};

/** Parent contract summary for an annex's „Anexă la contractul {nr}" line. */
export const useContractParent = (parentContractId: string | null | undefined) => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: [...queryKeys.contractParent(parentContractId), profile?.dealership_id],
    queryFn: async (): Promise<ContractAnnexSummary | null> => {
      if (!parentContractId) return null;
      const { data, error } = await supabase
        .from('contracts')
        .select('id, document_type, contract_number, status')
        .eq('id', parentContractId)
        .eq('dealership_id', profile?.dealership_id ?? '')
        .is('deleted_at', null)
        .maybeSingle();

      if (error) throw error;
      return data as ContractAnnexSummary | null;
    },
    enabled: !!parentContractId && !!profile?.dealership_id,
  });
};

export interface AnnexParentRef {
  id: string;
  contract_number: string;
}

/**
 * Toate contractele cadru VII ale unui client, cu locurile deja ocupate pe
 * fiecare.
 *
 * Nu filtrează pe mașină dinadins: acordul GDPR e o hârtie despre client, nu
 * despre mașină, deci are voie să se lege de orice contract al lui. Cine se
 * potrivește cu ce decide `potriveste` din `annexMatching` — o funcție pură,
 * testabilă, aceeași pentru toate cele trei ecrane care întreabă.
 *
 * Două interogări, nu un join încorporat: `contracts` are cheie străină spre
 * ea însăși, iar numele relației încorporate în PostgREST e o sursă de
 * surprize. Numerele sunt mici (cel mai încărcat client din bază are 37 de
 * contracte cadru), deci al doilea drum nu costă nimic.
 */
export async function fetchCandidatiParinte(params: {
  dealershipId: string;
  customerId: string;
}): Promise<CandidatParinte[]> {
  const { data: parinti, error } = await supabase
    .from('contracts')
    .select('id, contract_number, customer_id, car_id, status, created_at')
    .eq('dealership_id', params.dealershipId)
    .eq('document_type', PARENT_CONTRACT_TYPE)
    .eq('customer_id', params.customerId)
    .is('deleted_at', null)
    .not('status', 'in', '(cancelled,reziliat)');
  if (error) throw error;
  const randuri = parinti ?? [];
  if (randuri.length === 0) return [];

  // Locurile ocupate — oglindesc predicatul indexului unic
  // `contracts_parent_annex_uniq`, ca lista să spună exact ce ar accepta baza.
  const { data: copii, error: eroareCopii } = await supabase
    .from('contracts')
    .select('parent_contract_id, document_type')
    .eq('dealership_id', params.dealershipId)
    .in(
      'parent_contract_id',
      randuri.map((p) => p.id)
    )
    .is('deleted_at', null)
    .not('status', 'in', '(cancelled,reziliat)');
  if (eroareCopii) throw eroareCopii;

  const ocupatePe = new Map<string, string[]>();
  for (const c of copii ?? []) {
    if (!c.parent_contract_id) continue;
    const lista = ocupatePe.get(c.parent_contract_id) ?? [];
    lista.push(c.document_type);
    ocupatePe.set(c.parent_contract_id, lista);
  }

  return randuri.map((p) => ({
    id: p.id,
    contract_number: p.contract_number,
    customer_id: p.customer_id,
    car_id: p.car_id,
    status: p.status,
    created_at: p.created_at,
    tipuriOcupate: ocupatePe.get(p.id) ?? [],
  }));
}

/** O anexă rămasă fără contract cadru, cu ce-i trebuie ca s-o putem potrivi. */
export interface AnexaOrfana {
  id: string;
  contract_number: string;
  /**
   * Tipat ca `ContractType`, la fel ca pe `Contract` — coloana din bază e text
   * liber (validat față de registrul `document_types`), dar interogarea de mai
   * jos cere explicit doar tipurile de anexă, deci mulțimea e închisă aici.
   */
  document_type: ContractType;
  customer_id: string | null;
  car_id: string | null;
  status: string;
  created_at: string;
}

/**
 * Anexele clientului care n-au contract cadru.
 *
 * Se recalculează la fiecare deschidere de ecran, nu se memorează nicăieri:
 * așa nu există „moment ratat". Un contract cadru creat oricând, din orice
 * drum — inclusiv de aplicație singură, la câștigarea unei vânzări — își
 * găsește anexele fără ca cineva să fi apăsat ceva la momentul potrivit.
 */
export async function fetchAnexeOrfaneAleClientului(params: {
  dealershipId: string;
  customerId: string;
}): Promise<AnexaOrfana[]> {
  const { data, error } = await supabase
    .from('contracts')
    .select('id, contract_number, document_type, customer_id, car_id, status, created_at')
    .eq('dealership_id', params.dealershipId)
    .eq('customer_id', params.customerId)
    .in('document_type', ANNEX_TYPES)
    .is('parent_contract_id', null)
    .is('deleted_at', null)
    .not('status', 'in', '(cancelled,reziliat)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as AnexaOrfana[];
}

/**
 * The annex of `documentType` that ALREADY hangs off this parent contract
 * (2026-07-25).
 *
 * The unique index `contracts_parent_annex_uniq` rejects a second annex of the
 * same type, and `translateDbError` turns that into „Există deja o anexă de
 * acest tip pentru contractul selectat." — true, but a dead end: the agent is
 * told the document exists and given no way to reach it. This resolves the one
 * it collided with so the message can carry a link.
 *
 * Deliberately runs AFTER the write fails rather than as a pre-check: the DB
 * constraint stays the single source of truth (a pre-check races), and this
 * costs one query only on the error path.
 *
 * The filter MIRRORS the index predicate exactly — verified against
 * `pg_indexes`, not assumed. Predicatul de azi (migrația
 * `20260728203000_contracte_garda_parinte`):
 *
 *   UNIQUE (parent_contract_id, document_type)
 *   WHERE parent_contract_id IS NOT NULL
 *     AND deleted_at IS NULL
 *     AND status NOT IN ('cancelled', 'reziliat')
 *
 * Până la migrația aia, predicatul era doar `status <> 'cancelled'`: o anexă
 * ștearsă ținea locul ocupat PENTRU TOTDEAUNA (ștergerea din aplicație e
 * moale — `delete_contract_with_cascade` face `SET deleted_at = now()`), iar
 * `reziliat` bloca deși e la fel de terminal ca `cancelled`. Comentariul de
 * aici o spunea onest și o numea „looks like a constraint bug"; acum e
 * reparată în bază, deci filtrul de mai jos o urmează.
 *
 * Dacă cele două divergează, funcția întoarce `null` exact pentru rândurile
 * care au provocat eroarea, iar agentul primește iar mesajul fără ieșire.
 *
 * `.limit(1).maybeSingle()` is safe for the same reason as the siblings above —
 * LIMIT 1 caps the result at one row.
 */
export async function findExistingAnnex(params: {
  dealershipId: string;
  parentContractId: string;
  documentType: string;
}): Promise<AnnexParentRef | null> {
  const { data, error } = await supabase
    .from('contracts')
    .select('id, contract_number')
    .eq('dealership_id', params.dealershipId)
    .eq('parent_contract_id', params.parentContractId)
    .eq('document_type', params.documentType)
    .is('deleted_at', null)
    .not('status', 'in', '(cancelled,reziliat)')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export interface UploadedTypedDocRef {
  /** Which entity the tagged upload lives on — drives the block message. */
  source: 'customer' | 'car';
  fileName: string;
}

/**
 * A previously UPLOADED file tagged as `documentType` for this customer or
 * car (flexible-document model #2 — the dealer signed it on paper and
 * uploaded a scan). When one exists, generating a NEW in-app document of the
 * same type is blocked, since the dealer already has it. Checks
 * customer_documents (by customer) and car_documents (by car, excluding
 * soft-deleted) — the two entities the generation form reasons about, matching
 * the user's „pentru acel client / acea mașină" mental model. This is a
 * client-side workflow guard, not a DB invariant (see
 * docs/superpowers/specs/2026-06-16-flexible-document-model-design.md).
 *
 * NOTE (verified 2026-06-16): `customer_documents` has NO soft-delete column
 * (hard-delete only — confirmed in information_schema), so it needs no
 * `deleted_at` filter; only `car_documents` carries `deleted_at`. NOTE:
 * `sale_documents` is intentionally OUT of scope for this phase-1 gate — the
 * generation form reasons about customer_id + car_id, not a bound sale_id; a
 * sale-scoped gate is a documented follow-up.
 * `.limit(1).maybeSingle()` is safe here: LIMIT 1 caps the result to ≤1 row,
 * so PostgREST's multi-row maybeSingle footgun cannot fire (matches the
 * sibling lookup pattern).
 */
export async function findUploadedTypedDoc(params: {
  dealershipId: string;
  customerId: string;
  carId?: string | null;
  documentType: string;
}): Promise<UploadedTypedDocRef | null> {
  const { dealershipId, customerId, carId, documentType } = params;

  // customer_documents: hard-delete only → no deleted_at filter (see NOTE above).
  const { data: customerHit, error: customerErr } = await supabase
    .from('customer_documents')
    .select('file_name')
    .eq('dealership_id', dealershipId)
    .eq('customer_id', customerId)
    .eq('crm_document_type', documentType)
    .limit(1)
    .maybeSingle();
  if (customerErr) throw customerErr;
  if (customerHit) return { source: 'customer', fileName: customerHit.file_name };

  if (carId) {
    const { data: carHit, error: carErr } = await supabase
      .from('car_documents')
      .select('file_name')
      .eq('dealership_id', dealershipId)
      .eq('car_id', carId)
      .eq('crm_document_type', documentType)
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle();
    if (carErr) throw carErr;
    if (carHit) return { source: 'car', fileName: carHit.file_name };
  }

  return null;
}
