import { describe, expect, it } from 'vitest';

import type { TestDrivePageFormValues } from '@/features/test-drives/form/schema';
import { getEmptyTestDriveFormValues } from '../emptyValues';
import { formValuesToTestDriveInsert, formValuesToTestDriveUpdate } from '../formValuesToInsert';

const baseForm: TestDrivePageFormValues = {
  ...getEmptyTestDriveFormValues('agent-1', 'cust-1', 'car-1'),
  test_drive_date: '2026-05-01T10:00',
  test_drive_route: 'Centru → Periferie',
  test_drive_duration: 30,
  test_drive_km_start: 12000,
  test_drive_km_end: 12030,
  status: 'scheduled',
  test_drive_interested: true,
  customer_feedback: 'Mers lin',
};

describe('formValuesToTestDriveInsert', () => {
  it('projects every form field onto the insert payload', () => {
    const out = formValuesToTestDriveInsert(baseForm);
    expect(out.customer_id).toBe('cust-1');
    expect(out.car_id).toBe('car-1');
    expect(out.test_drive_date).toBe('2026-05-01T10:00');
    expect(out.test_drive_route).toBe('Centru → Periferie');
    expect(out.test_drive_duration).toBe(30);
    expect(out.test_drive_km_start).toBe(12000);
    expect(out.test_drive_km_end).toBe(12030);
    expect(out.status).toBe('scheduled');
    expect(out.test_drive_interested).toBe(true);
    expect(out.customer_feedback).toBe('Mers lin');
  });

  it('drops empty strings to undefined (not the empty literal)', () => {
    const out = formValuesToTestDriveInsert({
      ...baseForm,
      test_drive_route: '',
      customer_feedback: '',
    });
    expect(out.test_drive_route).toBeUndefined();
    expect(out.customer_feedback).toBeUndefined();
  });

  it('preserves legitimate 0 on numeric fields (?? not ||)', () => {
    const out = formValuesToTestDriveInsert({
      ...baseForm,
      test_drive_duration: 0,
      test_drive_km_start: 0,
      test_drive_km_end: 0,
    });
    expect(out.test_drive_duration).toBe(0);
    expect(out.test_drive_km_start).toBe(0);
    expect(out.test_drive_km_end).toBe(0);
  });

  it('preserves legitimate `false` on test_drive_interested (?? not ||)', () => {
    const out = formValuesToTestDriveInsert({
      ...baseForm,
      test_drive_interested: false,
    });
    expect(out.test_drive_interested).toBe(false);
  });
});

describe('formValuesToTestDriveUpdate', () => {
  it('folds the row id into the payload', () => {
    const out = formValuesToTestDriveUpdate(baseForm, 'td-42');
    expect(out.id).toBe('td-42');
    expect(out.customer_id).toBe('cust-1');
    expect(out.car_id).toBe('car-1');
  });

  it('omits customer_feedback (created-only field)', () => {
    const out = formValuesToTestDriveUpdate(baseForm, 'td-42');
    expect(out).not.toHaveProperty('customer_feedback');
  });
});
