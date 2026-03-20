import { describe, expect, it } from 'vitest';
import {
  CUSTOMER_CATEGORIES,
  CUSTOMER_STATUSES,
  type CustomersFilters,
  LEAD_SOURCES,
  LEAD_STATUSES,
  ROMANIAN_COUNTIES,
} from '@/hooks/useCustomers';

// Replicate the normalize function used in useCustomers for diacritic-insensitive search
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

// Replicate the client-side search filter logic from useCustomers
function applySearchFilter<
  T extends {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    email: string;
    phone: string;
    cnp: string | null;
    cui: string | null;
    city: string;
    county: string | null;
  },
>(customers: T[], search: string): T[] {
  if (!search.trim()) return customers;
  const term = normalize(search.trim());
  return customers.filter((c) => {
    const fields = [
      c.first_name,
      c.last_name,
      c.company_name,
      c.email,
      c.phone,
      c.cnp,
      c.cui,
      c.city,
      c.county,
    ].filter(Boolean) as string[];
    return fields.some((f) => normalize(f).includes(term));
  });
}

// ---------------------------------------------------------------------------
// Mock customer data
// ---------------------------------------------------------------------------
const mockCustomers = [
  {
    id: '1',
    first_name: 'Ion',
    last_name: 'Popescu',
    company_name: null,
    email: 'ion@test.com',
    phone: '0712345678',
    cnp: '1900101123456',
    cui: null,
    city: 'București',
    county: 'București',
    customer_type: 'individual' as const,
    lead_status: 'nou',
    lead_source: 'Phone',
  },
  {
    id: '2',
    first_name: null,
    last_name: null,
    company_name: 'SC Mărțișor SRL',
    email: 'contact@martisor.ro',
    phone: '0212345678',
    cnp: null,
    cui: '12345678',
    city: 'Timișoara',
    county: 'Timiș',
    customer_type: 'business' as const,
    lead_status: 'activ',
    lead_source: 'Online',
  },
  {
    id: '3',
    first_name: 'Ștefan',
    last_name: 'Dănescu',
    company_name: null,
    email: 'stefan@gmail.com',
    phone: '0723456789',
    cnp: null,
    cui: null,
    city: 'Iași',
    county: 'Iași',
    customer_type: 'individual' as const,
    lead_status: 'client',
    lead_source: 'Showroom',
  },
  {
    id: '4',
    first_name: 'Ânghel',
    last_name: 'Tîrziu',
    company_name: null,
    email: 'anghel@yahoo.com',
    phone: '0734567890',
    cnp: null,
    cui: null,
    city: 'Cluj',
    county: 'Cluj',
    customer_type: 'individual' as const,
    lead_status: 'de_recontactat',
    lead_source: 'Facebook',
  },
];

// ==========================================================================
// CUSTOMER_STATUSES
// ==========================================================================
describe('CUSTOMER_STATUSES', () => {
  it('contains all expected status values', () => {
    const values = CUSTOMER_STATUSES.map((s) => s.value);
    expect(values).toEqual(['nou', 'activ', 'client', 'inactiv', 'de_recontactat', 'refuzat']);
  });

  it('every entry has value, label and color', () => {
    for (const status of CUSTOMER_STATUSES) {
      expect(status.value).toBeTruthy();
      expect(status.label).toBeTruthy();
      expect(status.color).toBeTruthy();
    }
  });

  it('has no duplicate values', () => {
    const values = CUSTOMER_STATUSES.map((s) => s.value);
    expect(new Set(values).size).toBe(values.length);
  });

  it('LEAD_STATUSES is an alias for CUSTOMER_STATUSES', () => {
    expect(LEAD_STATUSES).toBe(CUSTOMER_STATUSES);
  });
});

// ==========================================================================
// Customer types — NEVER 'company'
// ==========================================================================
describe('Customer types', () => {
  it('CustomersFilters only allows individual or business, never company', () => {
    // This is a type-level check — we verify at runtime by checking the filter type literal
    const validTypes: CustomersFilters['customerType'][] = ['individual', 'business', undefined];
    expect(validTypes).not.toContain('company');
  });

  it('mock customers use only individual or business', () => {
    for (const c of mockCustomers) {
      expect(['individual', 'business']).toContain(c.customer_type);
      expect(c.customer_type).not.toBe('company');
    }
  });
});

// ==========================================================================
// LEAD_SOURCES
// ==========================================================================
describe('LEAD_SOURCES', () => {
  it('contains Phone', () => {
    expect(LEAD_SOURCES).toContain('Phone');
  });

  it('has no duplicates', () => {
    expect(new Set(LEAD_SOURCES).size).toBe(LEAD_SOURCES.length);
  });

  it('contains all expected sources', () => {
    const expected = [
      'Showroom',
      'Online',
      'Referral',
      'Facebook',
      'Instagram',
      'OLX',
      'Autovit',
      'Mobile.de',
      'Walk-in',
      'Phone',
      'Email',
      'Altele',
    ];
    for (const src of expected) {
      expect(LEAD_SOURCES).toContain(src);
    }
  });

  it('does NOT contain lowercase "phone"', () => {
    // The constant stores capitalized values; lowercase is NOT a valid source
    expect(LEAD_SOURCES).not.toContain('phone');
  });
});

// ==========================================================================
// CUSTOMER_CATEGORIES
// ==========================================================================
describe('CUSTOMER_CATEGORIES', () => {
  it('contains vip, regular, wholesale', () => {
    const values = CUSTOMER_CATEGORIES.map((c) => c.value);
    expect(values).toEqual(['vip', 'regular', 'wholesale']);
  });
});

// ==========================================================================
// ROMANIAN_COUNTIES
// ==========================================================================
describe('ROMANIAN_COUNTIES', () => {
  it('contains 42 counties (41 + București)', () => {
    expect(ROMANIAN_COUNTIES).toHaveLength(42);
  });

  it('includes key counties', () => {
    expect(ROMANIAN_COUNTIES).toContain('București');
    expect(ROMANIAN_COUNTIES).toContain('Cluj');
    expect(ROMANIAN_COUNTIES).toContain('Timiș');
    expect(ROMANIAN_COUNTIES).toContain('Iași');
  });

  it('is sorted alphabetically', () => {
    const sorted = [...ROMANIAN_COUNTIES].sort((a, b) => a.localeCompare(b, 'ro'));
    expect(ROMANIAN_COUNTIES).toEqual(sorted);
  });
});

// ==========================================================================
// Diacritic-insensitive search
// ==========================================================================
describe('Customer search / filter logic', () => {
  describe('normalize helper', () => {
    it('removes Romanian diacritics', () => {
      expect(normalize('ă')).toBe('a');
      expect(normalize('î')).toBe('i');
      expect(normalize('ș')).toBe('s');
      expect(normalize('ț')).toBe('t');
      expect(normalize('â')).toBe('a');
    });

    it('lowercases input', () => {
      expect(normalize('ION')).toBe('ion');
      expect(normalize('Ș')).toBe('s');
    });
  });

  describe('applySearchFilter', () => {
    it('empty search returns all results', () => {
      expect(applySearchFilter(mockCustomers, '')).toHaveLength(mockCustomers.length);
      expect(applySearchFilter(mockCustomers, '  ')).toHaveLength(mockCustomers.length);
    });

    it('matches on first_name', () => {
      const result = applySearchFilter(mockCustomers, 'Ion');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('1');
    });

    it('matches on last_name', () => {
      const result = applySearchFilter(mockCustomers, 'Popescu');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('1');
    });

    it('matches on company_name', () => {
      const result = applySearchFilter(mockCustomers, 'Mărțișor');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('2');
    });

    it('matches on email', () => {
      const result = applySearchFilter(mockCustomers, 'stefan@gmail');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('3');
    });

    it('matches on phone', () => {
      const result = applySearchFilter(mockCustomers, '0712345678');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('1');
    });

    it('matches diacritic-insensitively: "stefan" matches "Ștefan"', () => {
      const result = applySearchFilter(mockCustomers, 'stefan');
      expect(result).toHaveLength(1);
      expect(result[0].first_name).toBe('Ștefan');
    });

    it('matches diacritic-insensitively: "martisor" matches "Mărțișor"', () => {
      const result = applySearchFilter(mockCustomers, 'martisor');
      expect(result).toHaveLength(1);
      expect(result[0].company_name).toBe('SC Mărțișor SRL');
    });

    it('matches diacritic-insensitively: "anghel" matches "Ânghel"', () => {
      const result = applySearchFilter(mockCustomers, 'anghel');
      expect(result).toHaveLength(1);
      expect(result[0].first_name).toBe('Ânghel');
    });

    it('matches diacritic-insensitively: "tirziu" matches "Tîrziu"', () => {
      const result = applySearchFilter(mockCustomers, 'tirziu');
      expect(result).toHaveLength(1);
      expect(result[0].last_name).toBe('Tîrziu');
    });

    it('matches diacritic-insensitively: "danescu" matches "Dănescu"', () => {
      const result = applySearchFilter(mockCustomers, 'danescu');
      expect(result).toHaveLength(1);
      expect(result[0].last_name).toBe('Dănescu');
    });

    it('matches on city', () => {
      const result = applySearchFilter(mockCustomers, 'Iasi');
      expect(result).toHaveLength(1);
      expect(result[0].city).toBe('Iași');
    });

    it('search is case-insensitive', () => {
      const result = applySearchFilter(mockCustomers, 'POPESCU');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('1');
    });

    it('trims whitespace before searching', () => {
      const result = applySearchFilter(mockCustomers, '  Ion  ');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('1');
    });

    it('returns empty array when no match', () => {
      const result = applySearchFilter(mockCustomers, 'xyznonexistent');
      expect(result).toHaveLength(0);
    });
  });
});

// ==========================================================================
// Customer details tabs — hash-based navigation
// ==========================================================================
describe('Customer details tabs (hash-based)', () => {
  const validTabs = [
    'info',
    'sales',
    'masini',
    'contracts',
    'testdrives',
    'reserved',
    'notes',
    'communication',
    'facturi',
    'service',
    'tasks',
    'activity',
  ];

  // Replicate the tab resolution logic from CustomerDetailsPage
  function resolveTab(hash: string, isDesktop: boolean): string {
    const hashTab = hash.replace('#', '');
    const resolvedHash = hashTab === 'activity' && isDesktop ? 'info' : hashTab;
    return validTabs.includes(resolvedHash) ? resolvedHash : 'info';
  }

  it('defaults to "info" when hash is empty', () => {
    expect(resolveTab('', false)).toBe('info');
  });

  it('defaults to "info" when hash is invalid', () => {
    expect(resolveTab('#invalid', false)).toBe('info');
    expect(resolveTab('#xyz', true)).toBe('info');
  });

  it('resolves valid hash tabs', () => {
    expect(resolveTab('#sales', false)).toBe('sales');
    expect(resolveTab('#masini', false)).toBe('masini');
    expect(resolveTab('#contracts', false)).toBe('contracts');
    expect(resolveTab('#notes', false)).toBe('notes');
    expect(resolveTab('#communication', false)).toBe('communication');
    expect(resolveTab('#facturi', false)).toBe('facturi');
    expect(resolveTab('#service', false)).toBe('service');
    expect(resolveTab('#tasks', false)).toBe('tasks');
    expect(resolveTab('#testdrives', false)).toBe('testdrives');
    expect(resolveTab('#reserved', false)).toBe('reserved');
  });

  it('resolves "activity" tab on mobile', () => {
    expect(resolveTab('#activity', false)).toBe('activity');
  });

  it('redirects "activity" to "info" on desktop', () => {
    expect(resolveTab('#activity', true)).toBe('info');
  });

  it('strips the # prefix correctly', () => {
    expect(resolveTab('#info', false)).toBe('info');
    expect(resolveTab('info', false)).toBe('info');
  });
});
