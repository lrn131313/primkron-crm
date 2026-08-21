import { describe, expect, it } from 'vitest';
import type { AdminDealerRow } from '@/hooks/useAdminData';
import { filterDealers, pageSlice, sortDealers } from '../dealerListFilter';

function row(p: Partial<AdminDealerRow>): AdminDealerRow {
  return {
    id: p.id ?? 'id',
    company_name: p.company_name ?? 'Acme SRL',
    cui: p.cui ?? 'RO1',
    email: p.email ?? 'a@b.ro',
    is_active: p.is_active ?? false,
    status: p.status ?? 'active',
    email_status: p.email_status ?? 'valid',
    created_at: p.created_at ?? '2026-01-01T00:00:00Z',
    current_plan_code: p.current_plan_code ?? null,
    subscription_status: p.subscription_status ?? null,
    proba_data_de_noi: p.proba_data_de_noi ?? false,
    period_end: p.period_end ?? null,
    users_count: 0,
    cars_count: 0,
  };
}

const ROWS: AdminDealerRow[] = [
  row({
    id: 'a',
    company_name: 'Alpha SRL',
    cui: 'RO100',
    email: 'alpha@x.ro',
    is_active: true,
    current_plan_code: 'basic',
    subscription_status: 'active',
    created_at: '2026-01-01T00:00:00Z',
  }),
  row({
    id: 'b',
    company_name: 'Bravo SA',
    cui: 'RO200',
    email: 'bravo@y.ro',
    is_active: false,
    current_plan_code: 'premium',
    subscription_status: 'active',
    proba_data_de_noi: true,
    email_status: 'bounced',
    created_at: '2026-02-01T00:00:00Z',
  }),
  row({
    id: 'c',
    company_name: 'Charlie SRL',
    cui: 'RO300',
    email: 'charlie@z.ro',
    is_active: false,
    current_plan_code: 'enterprise',
    subscription_status: null,
    created_at: '2026-03-01T00:00:00Z',
  }),
];

describe('filterDealers', () => {
  it('returns all rows when no filters', () => {
    expect(filterDealers(ROWS, {})).toHaveLength(3);
  });

  it('filters by plan (match-ANY)', () => {
    expect(filterDealers(ROWS, { plan: ['basic'] }).map((r) => r.id)).toEqual(['a']);
    expect(filterDealers(ROWS, { plan: ['basic', 'enterprise'] }).map((r) => r.id)).toEqual([
      'a',
      'c',
    ]);
  });

  it('filters by status: active=is_active, pending=!is_active, proba=plan dat de noi', () => {
    expect(filterDealers(ROWS, { status: ['active'] }).map((r) => r.id)).toEqual(['a']);
    expect(filterDealers(ROWS, { status: ['pending'] }).map((r) => r.id)).toEqual(['b', 'c']);
    expect(filterDealers(ROWS, { status: ['proba'] }).map((r) => r.id)).toEqual(['b']);
  });

  /* 🟥 „trial" nu mai e un filtru — e o valoare pe care baza n-o scrie
     niciodată. Un filtru pe ea întorcea listă goală de fiecare dată, iar
     cardul din tabloul de bord ducea fix în el. Măsurat 21 aug 2026: ZERO
     rânduri cu `status = 'trial'` în toată baza. */
  it('🟥 filtrul vechi „trial" nu mai prinde nimic — nu era o stare reală', () => {
    expect(filterDealers(ROWS, { status: ['trial'] })).toEqual([]);
  });

  it('filters by email_status', () => {
    expect(filterDealers(ROWS, { email_status: ['bounced'] }).map((r) => r.id)).toEqual(['b']);
  });

  it('searches company_name / cui / email case-insensitively, comma-safe', () => {
    expect(filterDealers(ROWS, { q: 'bravo' }).map((r) => r.id)).toEqual(['b']);
    expect(filterDealers(ROWS, { q: 'RO300' }).map((r) => r.id)).toEqual(['c']);
    expect(filterDealers(ROWS, { q: 'a,b' })).toHaveLength(0); // a literal comma never throws
  });

  it('combines filters (AND across dimensions)', () => {
    expect(filterDealers(ROWS, { plan: ['premium'], status: ['proba'] }).map((r) => r.id)).toEqual([
      'b',
    ]);
    expect(filterDealers(ROWS, { plan: ['basic'], status: ['pending'] })).toHaveLength(0);
  });

  it('total reflects the full filtered set (not just one page)', () => {
    const many = Array.from({ length: 45 }, (_, i) =>
      row({ id: `d${i}`, current_plan_code: 'basic' })
    );
    expect(filterDealers(many, { plan: ['basic'] })).toHaveLength(45);
  });
});

describe('sortDealers', () => {
  it('sorts by created_at desc by default', () => {
    expect(sortDealers(ROWS).map((r) => r.id)).toEqual(['c', 'b', 'a']);
  });
  it('sorts by company_name asc', () => {
    expect(sortDealers(ROWS, 'company_name', 'asc').map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });
  it('does not mutate the input', () => {
    const copy = [...ROWS];
    sortDealers(ROWS, 'company_name', 'asc');
    expect(ROWS).toEqual(copy);
  });
});

describe('pageSlice', () => {
  it('slices by 0-based page', () => {
    const xs = [1, 2, 3, 4, 5];
    expect(pageSlice(xs, 0, 2)).toEqual([1, 2]);
    expect(pageSlice(xs, 1, 2)).toEqual([3, 4]);
    expect(pageSlice(xs, 2, 2)).toEqual([5]);
  });
});
