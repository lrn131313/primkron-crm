import { describe, expect, it } from 'vitest';

import { testDriveFormSchema, testDrivePageFormSchema } from '../schema';

describe('testDriveFormSchema (dialog form)', () => {
  it('requires car_id', () => {
    const result = testDriveFormSchema.safeParse({});
    expect(result.success).toBe(false);
    if (!result.success) {
      const carIdIssue = result.error.issues.find((i) => i.path[0] === 'car_id');
      expect(carIdIssue).toBeDefined();
    }
  });

  it('accepts the minimum payload', () => {
    const result = testDriveFormSchema.safeParse({ car_id: 'car-1' });
    expect(result.success).toBe(true);
  });

  it('coerces string numerics on duration / km fields', () => {
    const result = testDriveFormSchema.safeParse({
      car_id: 'car-1',
      test_drive_duration: '30',
      test_drive_km_start: '12000',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.test_drive_duration).toBe(30);
      expect(result.data.test_drive_km_start).toBe(12000);
    }
  });

  it('rejects negative km / duration', () => {
    const result = testDriveFormSchema.safeParse({
      car_id: 'car-1',
      test_drive_km_start: -1,
    });
    expect(result.success).toBe(false);
  });
});

describe('testDrivePageFormSchema (page form)', () => {
  const validBase = {
    customer_id: 'cust-1',
    car_id: 'car-1',
  };

  it('requires both customer_id and car_id', () => {
    const result = testDrivePageFormSchema.safeParse({});
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path[0]);
      expect(paths).toContain('customer_id');
      expect(paths).toContain('car_id');
    }
  });

  it('accepts the minimum payload', () => {
    const result = testDrivePageFormSchema.safeParse(validBase);
    expect(result.success).toBe(true);
  });

  it('rejects km_end < km_start (cross-field superRefine)', () => {
    const result = testDrivePageFormSchema.safeParse({
      ...validBase,
      test_drive_km_start: 12000,
      test_drive_km_end: 11999,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'test_drive_km_end');
      expect(issue).toBeDefined();
      expect(issue?.message).toMatch(/KM final/i);
    }
  });

  it('accepts km_end == km_start', () => {
    const result = testDrivePageFormSchema.safeParse({
      ...validBase,
      test_drive_km_start: 12000,
      test_drive_km_end: 12000,
    });
    expect(result.success).toBe(true);
  });

  it('skips km validation when km_end is undefined', () => {
    const result = testDrivePageFormSchema.safeParse({
      ...validBase,
      test_drive_km_start: 12000,
    });
    expect(result.success).toBe(true);
  });
});
