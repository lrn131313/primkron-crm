import { describe, expect, it } from 'vitest';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';
import { sumDealerRecords } from '../dealerRecords';

const makeCounts = (
  over: Partial<AdminDealerDetail['counts']> = {}
): AdminDealerDetail['counts'] => ({
  users: 3,
  cars: 10,
  customers: 20,
  sales: 5,
  ...over,
});

// Powers of two for the module fields so any wrong-field inclusion/exclusion
// shifts the total by a unique, detectable amount.
const makeModules = (
  over: Partial<AdminDealerDetail['module_stats']> = {}
): AdminDealerDetail['module_stats'] => ({
  leads: 1,
  test_drives: 2,
  contracts: 4,
  invoices: 8,
  tasks: 16,
  service_orders: 32,
  notifications: 64,
  features_enabled: 99,
  ...over,
});

describe('sumDealerRecords', () => {
  it('sums the data-record counts across counts + module_stats', () => {
    // cars 10 + customers 20 + sales 5 = 35
    // leads 1 + td 2 + contracts 4 + invoices 8 + tasks 16 + so 32 + notif 64 = 127
    expect(sumDealerRecords(makeModules(), makeCounts())).toBe(162);
  });

  it('excludes module_stats.features_enabled (a config count, not a data entry)', () => {
    const base = sumDealerRecords(makeModules({ features_enabled: 0 }), makeCounts());
    const bumped = sumDealerRecords(makeModules({ features_enabled: 1000 }), makeCounts());
    expect(bumped).toBe(base);
  });

  it('excludes counts.users (seats are not data records)', () => {
    const base = sumDealerRecords(makeModules(), makeCounts({ users: 0 }));
    const bumped = sumDealerRecords(makeModules(), makeCounts({ users: 1000 }));
    expect(bumped).toBe(base);
  });

  it('returns 0 when the dealer has created nothing', () => {
    expect(
      sumDealerRecords(
        {
          leads: 0,
          test_drives: 0,
          contracts: 0,
          invoices: 0,
          tasks: 0,
          service_orders: 0,
          notifications: 0,
          features_enabled: 0,
        },
        { users: 0, cars: 0, customers: 0, sales: 0 }
      )
    ).toBe(0);
  });
});
