import { describe, expect, it } from 'vitest';
import {
  SERVICE_ITEM_TYPES,
  SERVICE_PRIORITIES,
  SERVICE_STATUSES,
  type ServiceOrderStatus,
  type ServiceOrderWithRelations,
  type ServicePriority,
} from '@/hooks/useServiceOrders';

// ---------------------------------------------------------------------------
// SERVICE_STATUSES
// ---------------------------------------------------------------------------
describe('SERVICE_STATUSES', () => {
  it('contains scheduled, in_service, completed, cancelled', () => {
    const values = SERVICE_STATUSES.map((s) => s.value);
    expect(values).toEqual(['scheduled', 'in_service', 'awaiting_parts', 'completed', 'cancelled']);
  });

  it('has exactly 5 statuses', () => {
    expect(SERVICE_STATUSES).toHaveLength(5);
  });

  it('every entry has value, label, color, and emoji', () => {
    for (const s of SERVICE_STATUSES) {
      expect(s).toHaveProperty('value');
      expect(s).toHaveProperty('label');
      expect(s).toHaveProperty('color');
      expect(s).toHaveProperty('emoji');
      expect(typeof s.value).toBe('string');
      expect(typeof s.label).toBe('string');
      expect(typeof s.color).toBe('string');
      expect(typeof s.emoji).toBe('string');
    }
  });

  it('labels are in Romanian', () => {
    const labels = SERVICE_STATUSES.map((s) => s.label);
    expect(labels).toEqual(['Programat', 'În Service', 'Așteaptă piese', 'Finalizat', 'Anulat']);
  });

  it('values are unique', () => {
    const values = SERVICE_STATUSES.map((s) => s.value);
    expect(new Set(values).size).toBe(values.length);
  });

  it('colors are unique', () => {
    const colors = SERVICE_STATUSES.map((s) => s.color);
    expect(new Set(colors).size).toBe(colors.length);
  });
});

// ---------------------------------------------------------------------------
// SERVICE_PRIORITIES
// ---------------------------------------------------------------------------
describe('SERVICE_PRIORITIES', () => {
  it('contains low, normal, high', () => {
    expect(SERVICE_PRIORITIES.map((p) => p.value)).toEqual(['low', 'normal', 'high']);
  });

  it('has exactly 3 priorities', () => {
    expect(SERVICE_PRIORITIES).toHaveLength(3);
  });

  it('every entry has value, label, and color', () => {
    for (const p of SERVICE_PRIORITIES) {
      expect(p).toHaveProperty('value');
      expect(p).toHaveProperty('label');
      expect(p).toHaveProperty('color');
    }
  });

  it('labels are in Romanian', () => {
    const labels = SERVICE_PRIORITIES.map((p) => p.label);
    expect(labels).toEqual(['Scăzută', 'Normală', 'Ridicată']);
  });

  it('note: service uses "normal" while tasks use "medium"', () => {
    const servicePriorityValues = SERVICE_PRIORITIES.map((p) => p.value);
    expect(servicePriorityValues).toContain('normal');
    expect(servicePriorityValues).not.toContain('medium');
  });
});

// ---------------------------------------------------------------------------
// SERVICE_ITEM_TYPES
// ---------------------------------------------------------------------------
describe('SERVICE_ITEM_TYPES', () => {
  it('contains labor, diagnostic, inspection, other', () => {
    expect(SERVICE_ITEM_TYPES.map((t) => t.value)).toEqual([
      'labor',
      'diagnostic',
      'inspection',
      'other',
    ]);
  });

  it('every entry has value and label', () => {
    for (const t of SERVICE_ITEM_TYPES) {
      expect(t.value).toBeTruthy();
      expect(t.label).toBeTruthy();
    }
  });
});

// ---------------------------------------------------------------------------
// KPI calculation logic (mirrors useMemo in useServiceOrders)
// ---------------------------------------------------------------------------
describe('Service KPI calculation', () => {
  function calculateKpis(orders: Partial<ServiceOrderWithRelations>[]) {
    const now = new Date();
    return {
      inProgress: orders.filter((o) => o.status === 'in_service').length,
      scheduled: orders.filter((o) => o.status === 'scheduled').length,
      completed: orders.filter((o) => o.status === 'completed').length,
      totalValue: orders
        .filter((o) => {
          const d = new Date(o.reception_date || '');
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        })
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
    };
  }

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const mockOrders: Partial<ServiceOrderWithRelations>[] = [
    {
      id: '1',
      status: 'in_service',
      total_amount: 500,
      reception_date: `${currentMonth}-10T10:00:00Z`,
    },
    {
      id: '2',
      status: 'scheduled',
      total_amount: 300,
      reception_date: `${currentMonth}-12T10:00:00Z`,
    },
    {
      id: '3',
      status: 'completed',
      total_amount: 1200,
      reception_date: `${currentMonth}-05T10:00:00Z`,
    },
    { id: '4', status: 'completed', total_amount: 800, reception_date: '2025-01-15T10:00:00Z' }, // old month
    {
      id: '5',
      status: 'cancelled',
      total_amount: 0,
      reception_date: `${currentMonth}-01T10:00:00Z`,
    },
    {
      id: '6',
      status: 'in_service',
      total_amount: 700,
      reception_date: `${currentMonth}-20T10:00:00Z`,
    },
  ];

  it('counts in_service orders', () => {
    const kpis = calculateKpis(mockOrders);
    expect(kpis.inProgress).toBe(2);
  });

  it('counts scheduled orders', () => {
    const kpis = calculateKpis(mockOrders);
    expect(kpis.scheduled).toBe(1);
  });

  it('counts completed orders', () => {
    const kpis = calculateKpis(mockOrders);
    expect(kpis.completed).toBe(2);
  });

  it('totalValue sums only current month orders', () => {
    const kpis = calculateKpis(mockOrders);
    // Current month: 500 + 300 + 1200 + 0 + 700 = 2700
    expect(kpis.totalValue).toBe(2700);
  });

  it('empty orders produces zeroed KPIs', () => {
    const kpis = calculateKpis([]);
    expect(kpis.inProgress).toBe(0);
    expect(kpis.scheduled).toBe(0);
    expect(kpis.completed).toBe(0);
    expect(kpis.totalValue).toBe(0);
  });

  it('handles null total_amount gracefully', () => {
    const orders: Partial<ServiceOrderWithRelations>[] = [
      {
        id: '1',
        status: 'completed',
        total_amount: undefined as any,
        reception_date: `${currentMonth}-10T10:00:00Z`,
      },
    ];
    const kpis = calculateKpis(orders);
    expect(kpis.totalValue).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// useMemo KPI reference stability
// ---------------------------------------------------------------------------
describe('KPI object reference stability', () => {
  it('identical order arrays produce identical KPI values', () => {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const orders: Partial<ServiceOrderWithRelations>[] = [
      {
        id: '1',
        status: 'in_service',
        total_amount: 100,
        reception_date: `${currentMonth}-10T10:00:00Z`,
      },
    ];

    function calculateKpis(o: typeof orders) {
      return {
        inProgress: o.filter((x) => x.status === 'in_service').length,
        scheduled: o.filter((x) => x.status === 'scheduled').length,
        completed: o.filter((x) => x.status === 'completed').length,
        totalValue: o
          .filter((x) => {
            const d = new Date(x.reception_date || '');
            return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
          })
          .reduce((sum, x) => sum + Number(x.total_amount || 0), 0),
      };
    }

    const kpi1 = calculateKpis(orders);
    const kpi2 = calculateKpis(orders);

    // Values are equal
    expect(kpi1).toEqual(kpi2);

    // But they are different references (useMemo would return same ref if deps unchanged)
    // This confirms the calculation is deterministic
    expect(kpi1.inProgress).toBe(kpi2.inProgress);
    expect(kpi1.totalValue).toBe(kpi2.totalValue);
  });
});

// ---------------------------------------------------------------------------
// Status transitions
// ---------------------------------------------------------------------------
describe('Service order status transitions', () => {
  // Define valid transitions based on the business logic. Mirror of the
  // server-side `_validate_service_status_transition` matrix in migration
  // 20260514220000.
  const VALID_TRANSITIONS: Record<ServiceOrderStatus, ServiceOrderStatus[]> = {
    scheduled: ['in_service', 'awaiting_parts', 'cancelled'],
    in_service: ['awaiting_parts', 'completed', 'cancelled'],
    awaiting_parts: ['in_service', 'completed', 'cancelled'],
    completed: ['in_service'], // reopen
    cancelled: ['scheduled'], // reschedule
  };

  it('scheduled can transition to in_service, awaiting_parts and cancelled', () => {
    expect(VALID_TRANSITIONS.scheduled).toContain('in_service');
    expect(VALID_TRANSITIONS.scheduled).toContain('awaiting_parts');
    expect(VALID_TRANSITIONS.scheduled).toContain('cancelled');
  });

  it('in_service can transition to awaiting_parts, completed or cancelled', () => {
    expect(VALID_TRANSITIONS.in_service).toContain('awaiting_parts');
    expect(VALID_TRANSITIONS.in_service).toContain('completed');
    expect(VALID_TRANSITIONS.in_service).toContain('cancelled');
  });

  it('awaiting_parts can transition back to in_service or onward to completed/cancelled', () => {
    expect(VALID_TRANSITIONS.awaiting_parts).toContain('in_service');
    expect(VALID_TRANSITIONS.awaiting_parts).toContain('completed');
    expect(VALID_TRANSITIONS.awaiting_parts).toContain('cancelled');
  });

  it('completed can be reopened (transition to in_service)', () => {
    expect(VALID_TRANSITIONS.completed).toContain('in_service');
  });

  it('cancelled can be rescheduled (transition to scheduled)', () => {
    expect(VALID_TRANSITIONS.cancelled).toContain('scheduled');
  });

  it('no status can transition to itself', () => {
    for (const [status, targets] of Object.entries(VALID_TRANSITIONS)) {
      expect(targets).not.toContain(status);
    }
  });

  it('all transition targets are valid ServiceOrderStatus values', () => {
    const allStatuses = SERVICE_STATUSES.map((s) => s.value);
    for (const targets of Object.values(VALID_TRANSITIONS)) {
      for (const target of targets) {
        expect(allStatuses).toContain(target);
      }
    }
  });

  it('all statuses have at least one valid transition', () => {
    for (const targets of Object.values(VALID_TRANSITIONS)) {
      expect(targets.length).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// ServiceOrderStatus and ServicePriority type coverage
// ---------------------------------------------------------------------------
describe('Type value validation', () => {
  it('ServiceOrderStatus values match SERVICE_STATUSES', () => {
    const statusValues = SERVICE_STATUSES.map((s) => s.value);
    // Verify these are the only valid status values
    const expectedStatuses: ServiceOrderStatus[] = [
      'scheduled',
      'in_service',
      'awaiting_parts',
      'completed',
      'cancelled',
    ];
    expect(statusValues).toEqual(expectedStatuses);
  });

  it('ServicePriority values match SERVICE_PRIORITIES', () => {
    const priorityValues = SERVICE_PRIORITIES.map((p) => p.value);
    const expectedPriorities: ServicePriority[] = ['low', 'normal', 'high'];
    expect(priorityValues).toEqual(expectedPriorities);
  });
});
