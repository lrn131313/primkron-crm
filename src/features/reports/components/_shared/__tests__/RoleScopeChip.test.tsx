import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RoleScopeChip } from '../RoleScopeChip';

describe('RoleScopeChip', () => {
  it('renders the locked label and is non-interactive', () => {
    render(<RoleScopeChip label="Doar datele tale" />);
    const chip = screen.getByText('Doar datele tale');
    expect(chip).toBeInTheDocument();
    const interactive = chip.closest('button');
    expect(interactive).toBeNull();
  });
});
