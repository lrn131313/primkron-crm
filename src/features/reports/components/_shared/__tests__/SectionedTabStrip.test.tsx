import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Tabs } from '@/components/ui/tabs';
import { SectionedTabStrip } from '../SectionedTabStrip';

describe('SectionedTabStrip', () => {
  it('renders group labels above their tab clusters', () => {
    render(
      <Tabs defaultValue="a1">
        <SectionedTabStrip
          activeTab="a1"
          sections={[
            { group: 'Operațional', tabs: [{ id: 'a1', label: 'Inventar' }] },
            { group: 'Comercial', tabs: [{ id: 'b1', label: 'Vânzări' }] },
          ]}
        />
      </Tabs>
    );
    expect(screen.getByText('Operațional')).toBeInTheDocument();
    expect(screen.getByText('Comercial')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Inventar' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Vânzări' })).toBeInTheDocument();
  });

  it('flags the active tab via aria-selected', () => {
    render(
      <Tabs defaultValue="b1">
        <SectionedTabStrip
          activeTab="b1"
          sections={[
            { group: 'Operațional', tabs: [{ id: 'a1', label: 'Inventar' }] },
            { group: 'Comercial', tabs: [{ id: 'b1', label: 'Vânzări' }] },
          ]}
        />
      </Tabs>
    );
    expect(screen.getByRole('tab', { name: 'Vânzări' })).toHaveAttribute('aria-selected', 'true');
  });
});
