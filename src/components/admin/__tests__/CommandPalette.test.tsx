import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '../CommandPalette';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: vi.fn().mockResolvedValue({
      data: {
        dealers: [],
        users: [],
        pages: [{ label: 'Dealeri', path: '/administrare/dealeri' }],
        auditLog: [],
      },
      error: null,
    }),
  },
}));

function Wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('CommandPalette', () => {
  it('renders dialog when open=true and shows results matching the query', async () => {
    const onOpenChange = vi.fn();
    render(
      <Wrapper>
        <CommandPalette open onOpenChange={onOpenChange} />
      </Wrapper>
    );
    const input = screen.getByPlaceholderText(/Caută dealer/i);
    fireEvent.change(input, { target: { value: 'Deal' } });
    await waitFor(() => expect(screen.getByText('Dealeri')).toBeInTheDocument(), {
      timeout: 1500,
    });
  });

  it('shows the empty-query hint when no input has been typed', () => {
    render(
      <Wrapper>
        <CommandPalette open onOpenChange={() => {}} />
      </Wrapper>
    );
    expect(screen.getByText(/Începe să tastezi/i)).toBeInTheDocument();
  });
});
