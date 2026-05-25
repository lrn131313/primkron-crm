import { describe, expect, it } from 'vitest';
import { FEATURE_LABELS, type FeatureKey, PLAN_FEATURES, planGrantsFeature } from '../featurePlans';

describe('PLAN_FEATURES', () => {
  it('basic plan has zero gated features', () => {
    expect(PLAN_FEATURES.basic).toEqual([]);
  });

  it('premium plan has exactly 6 features', () => {
    expect(PLAN_FEATURES.premium).toHaveLength(6);
  });

  it('enterprise plan has all 9 features', () => {
    expect(PLAN_FEATURES.enterprise).toHaveLength(9);
  });

  it('enterprise is a superset of premium', () => {
    for (const f of PLAN_FEATURES.premium) {
      expect(PLAN_FEATURES.enterprise).toContain(f);
    }
  });

  it('enterprise contains all Platinum-only features', () => {
    const platinumOnly: FeatureKey[] = [
      'module.invoices',
      'module.automations',
      'module.integrations',
    ];
    for (const f of platinumOnly) {
      expect(PLAN_FEATURES.enterprise).toContain(f);
      expect(PLAN_FEATURES.premium).not.toContain(f);
    }
  });
});

describe('FEATURE_LABELS', () => {
  it('has a label entry for every FeatureKey', () => {
    for (const f of PLAN_FEATURES.enterprise) {
      expect(FEATURE_LABELS[f]).toBeDefined();
      expect(FEATURE_LABELS[f].title.length).toBeGreaterThan(0);
      expect(FEATURE_LABELS[f].description.length).toBeGreaterThan(0);
    }
  });

  it('marks Platinum-only features as minPlan=Platinum', () => {
    expect(FEATURE_LABELS['module.invoices'].minPlan).toBe('Platinum');
    expect(FEATURE_LABELS['module.automations'].minPlan).toBe('Platinum');
    expect(FEATURE_LABELS['module.integrations'].minPlan).toBe('Platinum');
  });

  it('marks Gold-tier features as minPlan=Gold', () => {
    expect(FEATURE_LABELS['module.tasks'].minPlan).toBe('Gold');
    expect(FEATURE_LABELS['module.sales'].minPlan).toBe('Gold');
    expect(FEATURE_LABELS['module.test_drive'].minPlan).toBe('Gold');
  });
});

describe('planGrantsFeature', () => {
  it('returns false for null plan', () => {
    expect(planGrantsFeature(null, 'module.tasks')).toBe(false);
  });

  it('returns false for undefined plan', () => {
    expect(planGrantsFeature(undefined, 'module.tasks')).toBe(false);
  });

  it('returns false for basic + any gated feature', () => {
    expect(planGrantsFeature('basic', 'module.tasks')).toBe(false);
    expect(planGrantsFeature('basic', 'module.invoices')).toBe(false);
  });

  it('returns true for premium + Gold feature', () => {
    expect(planGrantsFeature('premium', 'module.tasks')).toBe(true);
    expect(planGrantsFeature('premium', 'module.sales')).toBe(true);
  });

  it('returns false for premium + Platinum feature', () => {
    expect(planGrantsFeature('premium', 'module.invoices')).toBe(false);
    expect(planGrantsFeature('premium', 'module.automations')).toBe(false);
  });

  it('returns true for enterprise + any feature', () => {
    expect(planGrantsFeature('enterprise', 'module.tasks')).toBe(true);
    expect(planGrantsFeature('enterprise', 'module.invoices')).toBe(true);
    expect(planGrantsFeature('enterprise', 'module.integrations')).toBe(true);
  });
});
