import { describe, expect, it } from 'vitest';

import type { TestDriveDetail } from '@/features/test-drives/hooks/useTestDriveById';
import { testDriveToFormValues } from '../testDriveToFormValues';

// Minimal partial used by the mapper — cast through unknown so we don't
// have to pin the full TestDriveDetail shape (relations etc.) for unit tests.
function detailFixture(overrides: Partial<TestDriveDetail> = {}): TestDriveDetail {
  return {
    id: 'td-1',
    customer_id: 'cust-1',
    car_id: 'car-1',
    assigned_agent_id: 'agent-1',
    test_drive_date: '2026-05-01T10:00:00.000Z',
    test_drive_route: 'Tur lung',
    test_drive_duration: 45,
    test_drive_km_start: 12000,
    test_drive_km_end: 12050,
    status: 'completed',
    test_drive_interested: true,
    customer_feedback: 'Foarte mulțumit',
    notes: null,
    test_drive_checklist: null,
    ...overrides,
  } as unknown as TestDriveDetail;
}

describe('testDriveToFormValues', () => {
  it('hydrates every field from a saved test drive', () => {
    const out = testDriveToFormValues(detailFixture());
    expect(out.customer_id).toBe('cust-1');
    expect(out.car_id).toBe('car-1');
    expect(out.assigned_agent_id).toBe('agent-1');
    expect(out.test_drive_route).toBe('Tur lung');
    expect(out.test_drive_duration).toBe(45);
    expect(out.test_drive_km_start).toBe(12000);
    expect(out.test_drive_km_end).toBe(12050);
    expect(out.status).toBe('completed');
    expect(out.test_drive_interested).toBe(true);
    // customer_feedback always resets — lives in test_drive_notes table
    expect(out.customer_feedback).toBe('');
  });

  it('normalises the date to local YYYY-MM-DDTHH:mm for DateTimePicker', () => {
    const out = testDriveToFormValues(
      detailFixture({ test_drive_date: '2026-05-01T10:00:00.000Z' })
    );
    expect(out.test_drive_date).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it('returns empty string when test_drive_date is null', () => {
    const out = testDriveToFormValues(detailFixture({ test_drive_date: null }));
    expect(out.test_drive_date).toBe('');
  });

  it('preserves legitimate `false` on test_drive_interested', () => {
    const out = testDriveToFormValues(detailFixture({ test_drive_interested: false }));
    expect(out.test_drive_interested).toBe(false);
  });

  it('preserves legitimate 0 on numeric fields', () => {
    const out = testDriveToFormValues(
      detailFixture({
        test_drive_km_start: 0,
        test_drive_km_end: 0,
      })
    );
    expect(out.test_drive_km_start).toBe(0);
    expect(out.test_drive_km_end).toBe(0);
  });

  it('falls back to profile id for assigned_agent_id when missing on the row', () => {
    const out = testDriveToFormValues(detailFixture({ assigned_agent_id: null }), 'profile-99');
    expect(out.assigned_agent_id).toBe('profile-99');
  });

  it('always resets the form `notes` and `customer_feedback` fields — both live in test_drive_notes table', () => {
    const out = testDriveToFormValues(detailFixture());
    expect(out.notes).toBe('');
    expect(out.customer_feedback).toBe('');
  });

  it('defaults status to "scheduled" when missing', () => {
    const out = testDriveToFormValues(detailFixture({ status: null }));
    expect(out.status).toBe('scheduled');
  });
});
