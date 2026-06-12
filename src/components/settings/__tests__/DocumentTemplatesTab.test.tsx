import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentTemplate } from '@/hooks/useDocumentTemplates';

// =============================================================================
// Task 16 — „Restaurează la default" (restore-to-default) on the templates
// tab. The button deletes the dealer's OVERRIDE row so new documents fall
// back to the global Primkron default. saas_admin only — dealers get the
// read-only "Vezi șablon" / "Solicită modificare" pair instead.
// =============================================================================

const mockUseAuth = vi.fn();
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

// The hook module imports the supabase client at module scope — stub it so
// importOriginal (needed for the real isTemplateOverride) stays side-effect
// free in jsdom.
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

const mockUseDocumentTemplates = vi.fn();
const deleteMutateAsync = vi.fn();
vi.mock('@/hooks/useDocumentTemplates', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useDocumentTemplates')>();
  return {
    ...actual,
    useDocumentTemplates: () => mockUseDocumentTemplates(),
    useDeleteDocumentTemplate: () => ({ mutateAsync: deleteMutateAsync, isPending: false }),
  };
});

// Registry empty → DisplayTypes falls back to the static CONTRACT_TYPES,
// keeping the fixture independent of the document_types registry.
vi.mock('@/hooks/useDocumentTypes', () => ({
  useDocumentTypes: () => ({ data: [], isLoading: false }),
  getDocumentTypeIcon: () => () => null,
}));

// Import AFTER vi.mock calls.
import { DocumentTemplatesTab } from '../DocumentTemplatesTab';

const DEALERSHIP_ID = 'dealer-1';

const templateRow = (overrides: Partial<DocumentTemplate>): DocumentTemplate => ({
  id: 'tpl-1',
  dealership_id: DEALERSHIP_ID,
  document_type: 'oferta',
  body_json: { type: 'doc', content: [] },
  body_html: '<p>x</p>',
  version: 2,
  is_active: true,
  created_at: '2026-06-01T10:00:00Z',
  updated_at: '2026-06-10T10:00:00Z',
  ...overrides,
});

/** One dealer override (oferta) + two globals (oferta + cvc_cadru). */
const FIXTURE: DocumentTemplate[] = [
  templateRow({ id: 'tpl-override-1', document_type: 'oferta', dealership_id: DEALERSHIP_ID }),
  templateRow({ id: 'tpl-global-1', document_type: 'oferta', dealership_id: null }),
  templateRow({ id: 'tpl-global-2', document_type: 'cvc_cadru', dealership_id: null }),
];

function renderTab() {
  return render(
    <MemoryRouter>
      <DocumentTemplatesTab />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseDocumentTemplates.mockReturnValue({ data: FIXTURE, isLoading: false });
});

describe('DocumentTemplatesTab — restore to default (Task 16)', () => {
  it('admin sees „Restaurează la default" ONLY on types with a dealer override', () => {
    mockUseAuth.mockReturnValue({ role: 'saas_admin' });
    renderTab();

    // Exactly one override in the fixture (oferta) → exactly one button.
    const buttons = screen.getAllByRole('button', { name: 'Restaurează la default' });
    expect(buttons).toHaveLength(1);

    // The override type carries the "Personalizat" badge; globals show "Default".
    expect(screen.getByText('Personalizat')).toBeInTheDocument();
  });

  it('non-admin (dealer) never sees the restore button', () => {
    mockUseAuth.mockReturnValue({ role: 'owner' });
    renderTab();

    expect(
      screen.queryByRole('button', { name: 'Restaurează la default' })
    ).not.toBeInTheDocument();
    // Dealer read-only affordances render instead.
    expect(screen.getAllByRole('button', { name: /Solicită modificare/ }).length).toBeGreaterThan(
      0
    );
  });

  it('confirming the dialog deletes the OVERRIDE row (not the global)', async () => {
    mockUseAuth.mockReturnValue({ role: 'saas_admin' });
    deleteMutateAsync.mockResolvedValue(undefined);
    renderTab();

    fireEvent.click(screen.getByRole('button', { name: 'Restaurează la default' }));

    // AlertDialog copy (plan-mandated wording).
    expect(
      screen.getByText(
        'Șablonul personalizat al dealerului va fi șters; documentele noi vor folosi șablonul standard Primkron. Continui?'
      )
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Restaurează' }));

    await waitFor(() => {
      expect(deleteMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(deleteMutateAsync).toHaveBeenCalledWith('tpl-override-1');
  });

  it('cancelling the dialog does not delete anything', async () => {
    mockUseAuth.mockReturnValue({ role: 'saas_admin' });
    renderTab();

    fireEvent.click(screen.getByRole('button', { name: 'Restaurează la default' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anulează' }));

    await waitFor(() => {
      expect(
        screen.queryByText(
          'Șablonul personalizat al dealerului va fi șters; documentele noi vor folosi șablonul standard Primkron. Continui?'
        )
      ).not.toBeInTheDocument();
    });
    expect(deleteMutateAsync).not.toHaveBeenCalled();
  });
});
