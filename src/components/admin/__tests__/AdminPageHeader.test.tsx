import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminPageHeader } from '../AdminPageHeader';

describe('AdminPageHeader', () => {
  it('renders title + description', () => {
    render(<AdminPageHeader title="Test" description="Subtitle here" />);
    expect(screen.getByRole('heading', { name: 'Test', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Subtitle here')).toBeInTheDocument();
  });

  it('renders action slot', () => {
    render(<AdminPageHeader title="X" action={<button type="button">Acțiune</button>} />);
    expect(screen.getByRole('button', { name: 'Acțiune' })).toBeInTheDocument();
  });
});
