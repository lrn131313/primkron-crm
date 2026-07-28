import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from '@/integrations/supabase/types';

// =============================================================================
// Task 17 — annex ↔ contract linking + package generation.
//
//   * useCreateContractPackage creates the cvc_cadru parent then each selected
//     annex SEQUENTIALLY, inheriting customer/car/sale_price from the parent
//     (gdpr WITHOUT car — requires_car=false in the registry).
//   * Partial-failure policy: created rows are KEPT; the caller receives a
//     ContractPackageError listing every failed annex with its translated
//     reason (e.g. the contracts_parent_annex_uniq duplicate).
//   * findMostRecentAnnexParent picks the NEWEST active cvc_cadru for the
//     same customer (+ car when the annex requires one).
//
// Supabase fully mocked (repo convention) — per-table FIFO result queues,
// extended from contract-create-registry.test.ts with: ALL inserts tracked
// (not just the last one) + filter-call tracking for the parent resolver.
// =============================================================================

type DocumentTypeRegistryRow = Pick<
  Database['public']['Tables']['document_types']['Row'],
  'requires_customer' | 'requires_car' | 'dealership_id'
>;
type ContractRow = Database['public']['Tables']['contracts']['Row'];
type ContractInsert = Database['public']['Tables']['contracts']['Insert'];

type ChainResult = { data: unknown; error: Error | null };

interface TableState {
  queue: ChainResult[];
  inserts: Record<string, unknown>[];
  filters: [string, ...unknown[]][];
}

const tableState: Record<string, TableState> = {};

function ensure(table: string): TableState {
  if (!tableState[table]) {
    tableState[table] = { queue: [], inserts: [], filters: [] };
  }
  return tableState[table];
}

function queueResult(table: string, result: ChainResult) {
  ensure(table).queue.push(result);
}

function resetSupabaseMock() {
  for (const k of Object.keys(tableState)) delete tableState[k];
}

vi.mock('@/integrations/supabase/client', () => {
  // Fail LOUD when a query fires without a staged result.
  const takeResult = (table: string): Promise<ChainResult> => {
    const next = ensure(table).queue.shift();
    if (!next) {
      return Promise.reject(new Error(`[test] no queued result for table "${table}"`));
    }
    return Promise.resolve(next);
  };

  const makeChain = (table: string) => {
    const chain: Record<string, unknown> = {};
    const track =
      (method: string) =>
      (...args: unknown[]) => {
        ensure(table).filters.push([method, ...args]);
        return chain;
      };
    chain.select = vi.fn(() => chain);
    chain.insert = vi.fn((row: Record<string, unknown>) => {
      ensure(table).inserts.push(row);
      return chain;
    });
    chain.eq = vi.fn(track('eq'));
    chain.neq = vi.fn(track('neq'));
    chain.not = vi.fn(track('not'));
    chain.is = vi.fn(track('is'));
    chain.order = vi.fn(track('order'));
    chain.limit = vi.fn(track('limit'));
    // Registry/template lookups await the builder right after `.or(...)`.
    chain.or = vi.fn(() => takeResult(table));
    chain.maybeSingle = vi.fn(() => takeResult(table));
    chain.single = vi.fn(() => takeResult(table));
    return chain;
  };

  return {
    supabase: {
      from: vi.fn((table: string) => makeChain(table)),
    },
  };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    profile: {
      id: 'user-1',
      dealership_id: 'dealer-1',
      full_name: 'Test User',
      role: 'owner',
    },
    role: 'owner',
    user: { id: 'user-1' },
    isLoading: false,
  })),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@/lib/activityLogger', () => ({
  logActivity: vi.fn().mockResolvedValue(undefined),
}));

// Imports MUST come after vi.mock calls
import { toast } from 'sonner';
import { ContractPackageError, useCreateContractPackage } from '@/hooks/useContractMutations';
import {
  findExistingAnnex,
  findMostRecentAnnexParent,
  findUploadedTypedDoc,
} from '@/hooks/useContracts';

const DEALERSHIP_ID = 'dealer-1';

function makeClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

function renderCreatePackage() {
  const client = makeClient();
  return renderHook(() => useCreateContractPackage(), { wrapper: wrapper(client) });
}

const registryRow = (
  overrides: Partial<DocumentTypeRegistryRow> = {}
): DocumentTypeRegistryRow => ({
  requires_customer: true,
  requires_car: true,
  dealership_id: null,
  ...overrides,
});

const contractRow = (overrides: Partial<ContractRow> = {}): ContractRow =>
  ({
    id: 'contract-1',
    dealership_id: DEALERSHIP_ID,
    contract_number: 'DOC-2026-0001',
    document_type: 'cvc_cadru',
    customer_id: 'cust-1',
    car_id: 'car-1',
    sale_price: 9900,
    status: 'draft',
    parent_contract_id: null,
    signed_date: '2026-07-25',
    ...overrides,
  }) as ContractRow;

/** Stages one full createContractRow round: registry + template + insert. */
function queueCreation(row: ContractRow, registry: DocumentTypeRegistryRow = registryRow()) {
  queueResult('document_types', { data: [registry], error: null });
  queueResult('dealership_document_templates', { data: [], error: null });
  queueResult('contracts', { data: row, error: null });
}

/** Stages a creation whose INSERT fails (registry + template still succeed). */
function queueFailedInsert(message: string, registry: DocumentTypeRegistryRow = registryRow()) {
  queueResult('document_types', { data: [registry], error: null });
  queueResult('dealership_document_templates', { data: [], error: null });
  queueResult('contracts', { data: null, error: new Error(message) });
}

beforeEach(() => {
  resetSupabaseMock();
  vi.clearAllMocks();
});

describe('useCreateContractPackage — parent + annexes with inheritance', () => {
  it('creates cvc_cadru then all 3 annexes sequentially; gdpr WITHOUT car', async () => {
    const parentRow = contractRow({ id: 'parent-1', contract_number: 'DOC-2026-0001' });
    queueCreation(parentRow);
    queueCreation(
      contractRow({ id: 'annex-1', document_type: 'anexa_spec', parent_contract_id: 'parent-1' })
    );
    queueCreation(
      contractRow({
        id: 'annex-2',
        document_type: 'gdpr',
        car_id: null,
        parent_contract_id: 'parent-1',
      }),
      registryRow({ requires_car: false })
    );
    queueCreation(
      contractRow({ id: 'annex-3', document_type: 'pvr', parent_contract_id: 'parent-1' })
    );

    const { result } = renderCreatePackage();
    const created = await result.current.mutateAsync({
      customer_id: 'cust-1',
      car_id: 'car-1',
      sale_price: 9900,
      signed_date: '2026-07-25',
      selection: { anexa_spec: true, gdpr: true, pvr: true },
    });

    expect(created.parent.id).toBe('parent-1');
    expect(created.annexes.map((a) => a.id)).toEqual(['annex-1', 'annex-2', 'annex-3']);

    const inserts = ensure('contracts').inserts as ContractInsert[];
    expect(inserts).toHaveLength(4);
    // Parent: standalone cvc_cadru.
    expect(inserts[0].document_type).toBe('cvc_cadru');
    expect(inserts[0].parent_contract_id).toBeNull();
    // Annexes: Anexa 1 → 3 order, linked + inherited customer/car/price.
    expect(inserts[1].document_type).toBe('anexa_spec');
    expect(inserts[1].parent_contract_id).toBe('parent-1');
    expect(inserts[1].customer_id).toBe('cust-1');
    expect(inserts[1].car_id).toBe('car-1');
    expect(inserts[1].sale_price).toBe(9900);
    // gdpr requires NO car — created without one.
    expect(inserts[2].document_type).toBe('gdpr');
    expect(inserts[2].car_id).toBeNull();
    expect(inserts[2].parent_contract_id).toBe('parent-1');
    expect(inserts[3].document_type).toBe('pvr');
    expect(inserts[3].car_id).toBe('car-1');

    // 2026-07-25: all three annex templates print a „Data:" line, and until now
    // they were created WITHOUT a date — every annex showed „—" next to a
    // contract that showed the real one. The date must come from the parent.
    expect(inserts[1].signed_date).toBe('2026-07-25');
    expect(inserts[2].signed_date).toBe('2026-07-25');
    expect(inserts[3].signed_date).toBe('2026-07-25');

    expect(toast.success).toHaveBeenCalledWith('Pachet generat: contract + 3 anexe');
  });

  it('creates only the selected annexes (singular toast for one annex)', async () => {
    queueCreation(contractRow({ id: 'parent-1' }));
    queueCreation(
      contractRow({
        id: 'annex-2',
        document_type: 'gdpr',
        car_id: null,
        parent_contract_id: 'parent-1',
      }),
      registryRow({ requires_car: false })
    );

    const { result } = renderCreatePackage();
    const created = await result.current.mutateAsync({
      customer_id: 'cust-1',
      car_id: 'car-1',
      sale_price: 9900,
      selection: { anexa_spec: false, gdpr: true, pvr: false },
    });

    expect(created.annexes.map((a) => a.document_type)).toEqual(['gdpr']);
    expect(ensure('contracts').inserts).toHaveLength(2);
    expect(toast.success).toHaveBeenCalledWith('Pachet generat: contract + 1 anexă');
  });

  it('reuses a provided parentId instead of creating a new cvc_cadru', async () => {
    // First contracts result = the parent FETCH (maybeSingle), then insert.
    queueResult('contracts', {
      data: {
        id: 'parent-9',
        document_type: 'cvc_cadru',
        contract_number: 'DOC-2026-0009',
        customer_id: 'cust-1',
        car_id: 'car-1',
        sale_price: 5000,
      },
      error: null,
    });
    queueResult('document_types', {
      data: [registryRow({ requires_car: false })],
      error: null,
    });
    queueResult('dealership_document_templates', { data: [], error: null });
    queueResult('contracts', {
      data: contractRow({
        id: 'annex-2',
        document_type: 'gdpr',
        car_id: null,
        parent_contract_id: 'parent-9',
      }),
      error: null,
    });

    const { result } = renderCreatePackage();
    const created = await result.current.mutateAsync({
      parentId: 'parent-9',
      selection: { anexa_spec: false, gdpr: true, pvr: false },
    });

    expect(created.parent.id).toBe('parent-9');
    const inserts = ensure('contracts').inserts as ContractInsert[];
    // Only the annex was inserted — no second parent.
    expect(inserts).toHaveLength(1);
    expect(inserts[0].document_type).toBe('gdpr');
    expect(inserts[0].parent_contract_id).toBe('parent-9');
    // Inherited from the FETCHED parent row.
    expect(inserts[0].customer_id).toBe('cust-1');
    expect(inserts[0].sale_price).toBe(5000);
    // Review fix: the fetch must assert the row IS a cvc_cadru — an
    // arbitrary contract id (even another annex) must not become a parent.
    expect(ensure('contracts').filters).toContainEqual(['eq', 'document_type', 'cvc_cadru']);
  });
});

describe('useCreateContractPackage — partial failure (duplicate annex)', () => {
  it('keeps created rows, surfaces the translated RO duplicate error', async () => {
    queueCreation(contractRow({ id: 'parent-1' }));
    // Anexa 1 hits the partial unique index → translated duplicate error.
    queueFailedInsert(
      'duplicate key value violates unique constraint "contracts_parent_annex_uniq"'
    );
    // The remaining annexes still get created — no silent rollback.
    queueCreation(
      contractRow({
        id: 'annex-2',
        document_type: 'gdpr',
        car_id: null,
        parent_contract_id: 'parent-1',
      }),
      registryRow({ requires_car: false })
    );
    queueCreation(
      contractRow({ id: 'annex-3', document_type: 'pvr', parent_contract_id: 'parent-1' })
    );

    const { result } = renderCreatePackage();

    let thrown: unknown;
    try {
      await result.current.mutateAsync({
        customer_id: 'cust-1',
        car_id: 'car-1',
        sale_price: 9900,
        selection: { anexa_spec: true, gdpr: true, pvr: true },
      });
    } catch (e) {
      thrown = e;
    }

    expect(thrown).toBeInstanceOf(ContractPackageError);
    const packageError = thrown as ContractPackageError;
    expect(packageError.parent.id).toBe('parent-1');
    // Created annexes are KEPT and reported.
    expect(packageError.createdAnnexes.map((a) => a.id)).toEqual(['annex-2', 'annex-3']);
    expect(packageError.failures).toHaveLength(1);
    expect(packageError.failures[0].type).toBe('anexa_spec');
    expect(packageError.failures[0].message).toBe(
      'Există deja o anexă de acest tip pentru contractul selectat.'
    );
    // The user-facing toast carries the per-annex detail.
    expect(toast.error).toHaveBeenCalledWith(packageError.message);
    expect(packageError.message).toContain('Anexa 1 — Specificație');
    // Review fix (punctuation): the reason's trailing period is stripped so
    // the sentence boundary is exactly one '. ' — no run-on, no '..'.
    expect(packageError.message).toContain(
      'pentru contractul selectat. Documentele deja create au fost păstrate.'
    );
  });
});

describe('findMostRecentAnnexParent — auto-link resolution', () => {
  it('orders by created_at DESC (most recent active parent wins) with car filter', async () => {
    queueResult('contracts', {
      data: { id: 'parent-newest', contract_number: 'DOC-2026-0042' },
      error: null,
    });

    const parent = await findMostRecentAnnexParent({
      dealershipId: DEALERSHIP_ID,
      customerId: 'cust-1',
      carId: 'car-1',
      requiresCar: true,
    });

    expect(parent).toEqual({ id: 'parent-newest', contract_number: 'DOC-2026-0042' });
    const filters = ensure('contracts').filters;
    expect(filters).toContainEqual(['eq', 'document_type', 'cvc_cadru']);
    expect(filters).toContainEqual(['eq', 'customer_id', 'cust-1']);
    expect(filters).toContainEqual(['eq', 'car_id', 'car-1']);
    expect(filters).toContainEqual(['not', 'status', 'in', '(cancelled,reziliat)']);
    expect(filters).toContainEqual(['is', 'deleted_at', null]);
    expect(filters).toContainEqual(['order', 'created_at', { ascending: false }]);
    expect(filters).toContainEqual(['limit', 1]);
  });

  it('excludes terminated parents — a reziliat-only cvc_cadru is no match', async () => {
    // Review fix: cancelled AND reziliat are filtered DB-side — a customer
    // whose only framework contract is terminated gets NO auto-link (the
    // dialog fallback offers a fresh contract instead of silently attaching
    // annexes to a dead one).
    queueResult('contracts', { data: null, error: null });

    const parent = await findMostRecentAnnexParent({
      dealershipId: DEALERSHIP_ID,
      customerId: 'cust-1',
      carId: 'car-1',
      requiresCar: true,
    });

    expect(parent).toBeNull();
    expect(ensure('contracts').filters).toContainEqual([
      'not',
      'status',
      'in',
      '(cancelled,reziliat)',
    ]);
  });

  it('gdpr (requiresCar=false) matches by customer only — no car filter', async () => {
    queueResult('contracts', {
      data: { id: 'parent-1', contract_number: 'DOC-2026-0001' },
      error: null,
    });

    await findMostRecentAnnexParent({
      dealershipId: DEALERSHIP_ID,
      customerId: 'cust-1',
      carId: 'car-1',
      requiresCar: false,
    });

    const carFilter = ensure('contracts').filters.find((f) => f[0] === 'eq' && f[1] === 'car_id');
    expect(carFilter).toBeUndefined();
  });

  it('returns null when no active parent exists (dialog path trigger)', async () => {
    queueResult('contracts', { data: null, error: null });

    const parent = await findMostRecentAnnexParent({
      dealershipId: DEALERSHIP_ID,
      customerId: 'cust-1',
      carId: null,
      requiresCar: true,
    });

    expect(parent).toBeNull();
  });
});

describe('findUploadedTypedDoc — flexible-document generation gate (#2)', () => {
  it('customer-tagged upload → blocks (source: customer), car table not queried', async () => {
    queueResult('customer_documents', { data: { file_name: 'cvc-semnat.pdf' }, error: null });

    const hit = await findUploadedTypedDoc({
      dealershipId: DEALERSHIP_ID,
      customerId: 'cust-1',
      carId: 'car-1',
      documentType: 'cvc_cadru',
    });

    expect(hit).toEqual({ source: 'customer', fileName: 'cvc-semnat.pdf' });
    const filters = ensure('customer_documents').filters;
    expect(filters).toContainEqual(['eq', 'dealership_id', DEALERSHIP_ID]);
    expect(filters).toContainEqual(['eq', 'customer_id', 'cust-1']);
    expect(filters).toContainEqual(['eq', 'crm_document_type', 'cvc_cadru']);
    // A customer hit short-circuits before car_documents is ever queried.
    expect(ensure('car_documents').filters).toHaveLength(0);
  });

  it('no customer match, car-tagged upload → blocks (source: car) excluding soft-deleted', async () => {
    queueResult('customer_documents', { data: null, error: null });
    queueResult('car_documents', { data: { file_name: 'pvr-scan.pdf' }, error: null });

    const hit = await findUploadedTypedDoc({
      dealershipId: DEALERSHIP_ID,
      customerId: 'cust-1',
      carId: 'car-1',
      documentType: 'pvr',
    });

    expect(hit).toEqual({ source: 'car', fileName: 'pvr-scan.pdf' });
    const filters = ensure('car_documents').filters;
    expect(filters).toContainEqual(['eq', 'car_id', 'car-1']);
    expect(filters).toContainEqual(['eq', 'crm_document_type', 'pvr']);
    expect(filters).toContainEqual(['is', 'deleted_at', null]);
  });

  it('no tagged upload on customer or car → returns null (generation allowed)', async () => {
    queueResult('customer_documents', { data: null, error: null });
    queueResult('car_documents', { data: null, error: null });

    const hit = await findUploadedTypedDoc({
      dealershipId: DEALERSHIP_ID,
      customerId: 'cust-1',
      carId: 'car-1',
      documentType: 'oferta',
    });

    expect(hit).toBeNull();
  });

  it('no carId (car-less type e.g. gdpr) → only customer_documents queried', async () => {
    queueResult('customer_documents', { data: null, error: null });

    const hit = await findUploadedTypedDoc({
      dealershipId: DEALERSHIP_ID,
      customerId: 'cust-1',
      carId: null,
      documentType: 'gdpr',
    });

    expect(hit).toBeNull();
    expect(ensure('car_documents').filters).toHaveLength(0);
  });
});

describe('findExistingAnnex — resolving the annex a duplicate collided with', () => {
  it('mirrors the unique index predicate: cancelled AND reziliat are exempt', async () => {
    // `contracts_parent_annex_uniq`, după migrația 20260728203000:
    //   UNIQUE (parent_contract_id, document_type)
    //   WHERE parent_contract_id IS NOT NULL
    //     AND deleted_at IS NULL
    //     AND status NOT IN ('cancelled', 'reziliat')
    // Filtrul de aici trebuie să descrie EXACT indexul: dacă filtrează mai
    // mult, întoarce null pentru rândul care chiar a provocat eroarea și
    // agentul rămâne cu mesajul fără ieșire; dacă filtrează mai puțin,
    // trimite agentul spre un document care nu blochează nimic.
    queueResult('contracts', {
      data: { id: 'annex-1', contract_number: 'GDPR-2026-0007' },
      error: null,
    });

    const existing = await findExistingAnnex({
      dealershipId: DEALERSHIP_ID,
      parentContractId: 'parent-1',
      documentType: 'gdpr',
    });

    expect(existing).toEqual({ id: 'annex-1', contract_number: 'GDPR-2026-0007' });
    const filters = ensure('contracts').filters;
    expect(filters).toContainEqual(['eq', 'parent_contract_id', 'parent-1']);
    expect(filters).toContainEqual(['eq', 'document_type', 'gdpr']);
    expect(filters).toContainEqual(['not', 'status', 'in', '(cancelled,reziliat)']);
    expect(filters).toContainEqual(['limit', 1]);
  });

  it('filtrează pe deleted_at — o anexă ștearsă nu mai ține locul ocupat', async () => {
    // Înainte de 20260728203000 indexul n-avea clauză `deleted_at`, deci o
    // anexă ștearsă bloca recrearea la nesfârșit: ștergerea din aplicație e
    // MOALE (`delete_contract_with_cascade` face `SET deleted_at = now()`),
    // deci rândul rămânea în index deși dispăruse de pe toate ecranele.
    queueResult('contracts', {
      data: { id: 'annex-2', contract_number: 'GDPR-2026-0008' },
      error: null,
    });

    await findExistingAnnex({
      dealershipId: DEALERSHIP_ID,
      parentContractId: 'parent-1',
      documentType: 'gdpr',
    });

    expect(ensure('contracts').filters).toContainEqual(['is', 'deleted_at', null]);
  });

  it('stays tenant-scoped', async () => {
    queueResult('contracts', { data: null, error: null });

    const existing = await findExistingAnnex({
      dealershipId: DEALERSHIP_ID,
      parentContractId: 'parent-1',
      documentType: 'pvr',
    });

    expect(existing).toBeNull();
    expect(ensure('contracts').filters).toContainEqual(['eq', 'dealership_id', DEALERSHIP_ID]);
  });
});
