import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '../ProtectedRoute';

// The subscription gate (mirrors Index.tsx): expired / no_subscription blocks
// the CRM and redirects to '/'; trial/active/grace/suspended keep access;
// saas_admin bypasses. We drive each scenario through the mocked hooks.

const authState = {
  user: { id: 'u1' } as { id: string } | null,
  role: 'owner' as string | null,
  isLoading: false,
  isEmailConfirmed: true,
  mfaRequired: false,
  signOut: vi.fn(),
};
const onboardingState = {
  onboardingStatus: { isComplete: true } as { isComplete: boolean } | null,
  isLoading: false,
  refetch: vi.fn(),
};
const subState = {
  data: { state: 'active' } as { state: string } | null,
  isLoading: false,
};

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => authState }));
vi.mock('@/hooks/useOnboarding', () => ({ useOnboarding: () => onboardingState }));
vi.mock('@/hooks/useSubscriptionStatus', () => ({ useSubscriptionStatus: () => subState }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }),
      }),
    }),
  },
}));

function renderGuard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/app']}>
        <Routes>
          <Route path="/" element={<div>ROOT PAGE</div>} />
          <Route
            path="/app"
            element={
              <ProtectedRoute>
                <div>CRM CONTENT</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('ProtectedRoute — subscription gate', () => {
  beforeEach(() => {
    authState.role = 'owner';
    authState.user = { id: 'u1' };
    onboardingState.onboardingStatus = { isComplete: true };
    subState.data = { state: 'active' };
    subState.isLoading = false;
  });

  it('renders the CRM for an active subscription', () => {
    subState.data = { state: 'active' };
    renderGuard();
    expect(screen.getByText('CRM CONTENT')).toBeInTheDocument();
  });

  it('keeps access for trial / grace / suspended', () => {
    for (const state of ['trial', 'grace', 'suspended']) {
      subState.data = { state };
      const { unmount } = renderGuard();
      expect(screen.getByText('CRM CONTENT')).toBeInTheDocument();
      unmount();
    }
  });

  it('blocks an EXPIRED subscription and redirects to /', () => {
    subState.data = { state: 'expired' };
    renderGuard();
    expect(screen.queryByText('CRM CONTENT')).not.toBeInTheDocument();
    expect(screen.getByText('ROOT PAGE')).toBeInTheDocument();
  });

  it('blocks no_subscription and a null subscription', () => {
    subState.data = { state: 'no_subscription' };
    const first = renderGuard();
    expect(screen.getByText('ROOT PAGE')).toBeInTheDocument();
    first.unmount();

    subState.data = null;
    renderGuard();
    expect(screen.getByText('ROOT PAGE')).toBeInTheDocument();
  });

  it('lets a saas_admin bypass the gate even with no subscription', () => {
    authState.role = 'saas_admin';
    subState.data = { state: 'no_subscription' };
    renderGuard();
    expect(screen.getByText('CRM CONTENT')).toBeInTheDocument();
  });
});
