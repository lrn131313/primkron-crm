import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminStateBlock } from '../AdminStateBlock';

describe('AdminStateBlock', () => {
  it('renders loading variant with skeleton', () => {
    render(<AdminStateBlock variant="loading" />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders empty variant with title + description', () => {
    render(<AdminStateBlock variant="empty" title="Nimic aici" description="Începe prin..." />);
    expect(screen.getByText('Nimic aici')).toBeInTheDocument();
    expect(screen.getByText('Începe prin...')).toBeInTheDocument();
  });

  it('renders error variant with retry button when onRetry is provided', () => {
    const onRetry = vi.fn();
    render(<AdminStateBlock variant="error" message="Eroare" onRetry={onRetry} />);
    expect(screen.getByText('Eroare')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reîncearcă/i })).toBeInTheDocument();
  });
});
