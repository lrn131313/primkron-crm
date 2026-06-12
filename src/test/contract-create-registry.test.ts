import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from '@/integrations/supabase/types';

// =============================================================================
// Extensibility fix (387eea8): useCreateContract validates document_type
// against the ACTIVE `document_types` registry (replacing the static
// CONTRACT_TYPES lookup) so per-dealer custom slugs are creatable and
// unknown/inactive slugs are rejected — no fallback to a built-in type's
// requires-flags. Dealer-scoped row wins over a global row with the same slug.
//
// The local DB still carries pre-wipe registry rows until the migrations
// ship, so EVERY registry interaction here is mocked (repo convention for
// unit tests anyway — never hit the live DB).
// =============================================================================

// Generated-types anchors — if a migration renames/drops one of these
// columns and types are regenerated, tsc fails here instead of the mock
// silently drifting from the production shape.
type DocumentTypeRegistryRow = Pick<
  Database['public']['Tables']['document_types']['Row'],
  'requires_customer' | 'requires_car' | 'dealership_id'
>;
type ContractRow = Database['public']['Tables']['contracts']['Row'];
type ContractInsert = Database['public']['Tables']['contracts']['Insert'];

// ---------------------------------------------------------------------------
// Supabase mock — per-table FIFO result queues. useCreateContract touches:
//   - document_types  READ  (.select().eq().eq().or() — awaited directly;
//     the mock's `.or()` returns the staged result Promise, see below)
//   - dealership_document_templates READ (.select().eq().eq().or() —
//     Task 16 two-row resolution: dealer override OR global default)
//   - contracts INSERT (.insert().select().single())
// ---------------------------------------------------------------------------
type ChainResult = { data: unknown; error: Error | null };

interface TableState {
  queue: ChainResult[];
  lastInsert: Record<string, unknown> | null;
  orFilters: string[];
}

const tableState: Record<string, TableState> = {};

function ensure(table: string): TableState {
  if (!tableState[table]) {
    tableState[table] = { queue: [], lastInsert: null, orFilters: [] };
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
  // Fail LOUD when a query fires without a staged result — a silent
  // `{ data: null }` would mask a test setup mistake.
  const takeResult = (table: string): Promise<ChainResult> => {
    const next = ensure(table).queue.shift();
    if (!next) {
      return Promise.reject(new Error(`[test] no queued result for table "${table}"`));
    }
    return Promise.resolve(next);
  };

  const makeChain = (table: string) => {
    const chain: Record<string, unknown> = {};
    chain.select = vi.fn(() => chain);
    chain.insert = vi.fn((row: Record<string, unknown>) => {
      ensure(table).lastInsert = row;
      return chain;
    });
    chain.eq = vi.fn(() => chain);
    // The registry lookup awaits the builder right after `.or(...)` (real
    // supabase-js builders are thenables). Returning the staged result
    // Promise here keeps the await working without giving the chain a
    // literal `then` member (biome noThenProperty). If a future query
    // chains past `.or()`, this mock must grow with it.
    chain.or = vi.fn((filter: string) => {
      ensure(table).orFilters.push(filter);
      return takeResult(table);
    });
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
import { useCreateContract } from '@/hooks/useContractMutations';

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

function renderCreateContract() {
  const client = makeClient();
  return renderHook(() => useCreateContract(), { wrapper: wrapper(client) });
}

const registryRow = (
  overrides: Partial<DocumentTypeRegistryRow> = {}
): DocumentTypeRegistryRow => ({
  requires_customer: true,
  requires_car: true,
  dealership_id: null,
  ...overrides,
});

// `contracts` has ~40 columns; the mutation only reads id / document_type /
// contract_number / customer_id / car_id from the INSERT result. Minimal
// cast mirrors customer-mutations.test.ts's baseRow pattern.
const contractRow = (overrides: Partial<ContractRow> = {}): ContractRow =>
  ({
    id: 'contract-1',
    dealership_id: DEALERSHIP_ID,
    contract_number: 'DOC-2026-0001',
    document_type: 'custom_dealer_doc',
    customer_id: 'cust-1',
    car_id: null,
    status: 'draft',
    ...overrides,
  }) as ContractRow;

/** Stages the post-validation happy path: no template rows + INSERT result. */
function queueTemplateAndInsert(row: ContractRow) {
  queueResult('dealership_document_templates', { data: [], error: null });
  queueResult('contracts', { data: row, error: null });
}

beforeEach(() => {
  resetSupabaseMock();
  vi.clearAllMocks();
});

describe('useCreateContract — registry-validated document_type', () => {
  it('rejects an unknown/inactive slug with the Romanian registry error', async () => {
    // Registry returns no active row for the slug (covers both "never
    // existed" and "is_active = false" — the query filters on is_active).
    queueResult('document_types', { data: [], error: null });

    const { result } = renderCreateContract();

    await expect(
      result.current.mutateAsync({ document_type: 'nu_exista', customer_id: 'cust-1' })
    ).rejects.toThrow('Tip de document necunoscut sau inactiv');

    // Validation failed → no INSERT must have been attempted.
    expect(ensure('contracts').lastInsert).toBeNull();
  });

  it('custom slug with requires_car=false: creating WITHOUT car succeeds', async () => {
    queueResult('document_types', {
      data: [registryRow({ requires_car: false, dealership_id: DEALERSHIP_ID })],
      error: null,
    });
    queueTemplateAndInsert(contractRow());

    const { result } = renderCreateContract();

    const created = await result.current.mutateAsync({
      document_type: 'custom_dealer_doc',
      customer_id: 'cust-1',
    });

    expect(created.id).toBe('contract-1');
    const inserted = ensure('contracts').lastInsert as ContractInsert;
    expect(inserted.document_type).toBe('custom_dealer_doc');
    expect(inserted.car_id).toBeNull();
    expect(inserted.customer_id).toBe('cust-1');
  });

  it('custom slug with requires_customer=true: creating WITHOUT customer rejects', async () => {
    queueResult('document_types', {
      data: [registryRow({ requires_car: false, dealership_id: DEALERSHIP_ID })],
      error: null,
    });

    const { result } = renderCreateContract();

    await expect(
      result.current.mutateAsync({ document_type: 'custom_dealer_doc' })
    ).rejects.toThrow('Clientul este obligatoriu pentru acest tip de document');

    expect(ensure('contracts').lastInsert).toBeNull();
  });

  it('dealer-scoped registry row wins over the global row with the same slug', async () => {
    // Global says requires_car=true, dealer override says false. Global row
    // FIRST in the result set on purpose: a naive rows[0] pick would fail
    // this test — only an explicit dealer-preference resolves it.
    queueResult('document_types', {
      data: [
        registryRow({ requires_car: true, dealership_id: null }),
        registryRow({ requires_car: false, dealership_id: DEALERSHIP_ID }),
      ],
      error: null,
    });
    queueTemplateAndInsert(contractRow());

    const { result } = renderCreateContract();

    const created = await result.current.mutateAsync({
      document_type: 'custom_dealer_doc',
      customer_id: 'cust-1',
    });

    expect(created.id).toBe('contract-1');
    // Tenant scoping on the registry lookup itself: own dealership OR global.
    expect(ensure('document_types').orFilters).toEqual([
      `dealership_id.eq.${DEALERSHIP_ID},dealership_id.is.null`,
    ]);
  });

  it('known default type (oferta, requires both): missing car rejects via the registry flags', async () => {
    queueResult('document_types', {
      data: [registryRow({ requires_customer: true, requires_car: true })],
      error: null,
    });

    const { result } = renderCreateContract();

    await expect(
      result.current.mutateAsync({ document_type: 'oferta', customer_id: 'cust-1' })
    ).rejects.toThrow('Mașina este obligatorie pentru acest tip de document');

    expect(ensure('contracts').lastInsert).toBeNull();
  });

  it('known default type with both parties present creates the contract', async () => {
    queueResult('document_types', {
      data: [registryRow({ requires_customer: true, requires_car: true })],
      error: null,
    });
    queueTemplateAndInsert(contractRow({ document_type: 'oferta', car_id: 'car-1' }));

    const { result } = renderCreateContract();

    const created = await result.current.mutateAsync({
      document_type: 'oferta',
      customer_id: 'cust-1',
      car_id: 'car-1',
    });

    expect(created.document_type).toBe('oferta');
    const inserted = ensure('contracts').lastInsert as ContractInsert;
    expect(inserted.car_id).toBe('car-1');
  });
});

// =============================================================================
// Task 16 — template resolution with global fallback. Rows with
// dealership_id NULL are the GLOBAL Primkron defaults; a dealer-specific
// override row wins. Neither → body_json/body_html stay NULL.
// =============================================================================

type TemplateLookupRow = Pick<
  Database['public']['Tables']['dealership_document_templates']['Row'],
  'body_json' | 'body_html' | 'dealership_id'
>;

const DEALER_TEMPLATE: TemplateLookupRow = {
  body_json: { type: 'doc', content: [{ type: 'paragraph' }] },
  body_html: '<p>dealer override</p>',
  dealership_id: DEALERSHIP_ID,
};

const GLOBAL_TEMPLATE: TemplateLookupRow = {
  body_json: { type: 'doc', content: [] },
  body_html: '<p>global default</p>',
  dealership_id: null,
};

/** Stages a passing registry validation for an oferta-like type. */
function queueValidRegistry() {
  queueResult('document_types', {
    data: [registryRow({ requires_customer: true, requires_car: true })],
    error: null,
  });
}

describe('useCreateContract — template resolution (dealer → global → null)', () => {
  it('prefers the dealer override over the global default (global listed first)', async () => {
    queueValidRegistry();
    // Global FIRST on purpose — a naive rows[0] pick would fail this test.
    queueResult('dealership_document_templates', {
      data: [GLOBAL_TEMPLATE, DEALER_TEMPLATE],
      error: null,
    });
    queueResult('contracts', { data: contractRow({ document_type: 'oferta' }), error: null });

    const { result } = renderCreateContract();
    await result.current.mutateAsync({
      document_type: 'oferta',
      customer_id: 'cust-1',
      car_id: 'car-1',
    });

    const inserted = ensure('contracts').lastInsert as ContractInsert;
    expect(inserted.body_html).toBe('<p>dealer override</p>');
    expect(inserted.body_json).toEqual(DEALER_TEMPLATE.body_json);
    // Tenant scoping on the template lookup itself: own dealership OR global.
    expect(ensure('dealership_document_templates').orFilters).toEqual([
      `dealership_id.eq.${DEALERSHIP_ID},dealership_id.is.null`,
    ]);
  });

  it('uses the global default when no dealer override exists', async () => {
    queueValidRegistry();
    queueResult('dealership_document_templates', { data: [GLOBAL_TEMPLATE], error: null });
    queueResult('contracts', { data: contractRow({ document_type: 'oferta' }), error: null });

    const { result } = renderCreateContract();
    await result.current.mutateAsync({
      document_type: 'oferta',
      customer_id: 'cust-1',
      car_id: 'car-1',
    });

    const inserted = ensure('contracts').lastInsert as ContractInsert;
    expect(inserted.body_html).toBe('<p>global default</p>');
    expect(inserted.body_json).toEqual(GLOBAL_TEMPLATE.body_json);
  });

  it('inserts NULL body when neither override nor global exists', async () => {
    queueValidRegistry();
    queueResult('dealership_document_templates', { data: [], error: null });
    queueResult('contracts', { data: contractRow({ document_type: 'oferta' }), error: null });

    const { result } = renderCreateContract();
    await result.current.mutateAsync({
      document_type: 'oferta',
      customer_id: 'cust-1',
      car_id: 'car-1',
    });

    const inserted = ensure('contracts').lastInsert as ContractInsert;
    expect(inserted.body_json).toBeNull();
    expect(inserted.body_html).toBeNull();
  });

  it('surfaces a template lookup error instead of silently inserting NULL body', async () => {
    queueValidRegistry();
    queueResult('dealership_document_templates', {
      data: null,
      error: new Error('lookup failed'),
    });

    const { result } = renderCreateContract();
    await expect(
      result.current.mutateAsync({
        document_type: 'oferta',
        customer_id: 'cust-1',
        car_id: 'car-1',
      })
    ).rejects.toThrow('lookup failed');

    expect(ensure('contracts').lastInsert).toBeNull();
  });
});
