import { describe, expect, it } from 'vitest';
import { FEATURE_LABELS, type FeatureKey, PLAN_FEATURES, planGrantsFeature } from '../featurePlans';

describe('PLAN_FEATURES', () => {
  it('basic plan has zero gated features', () => {
    expect(PLAN_FEATURES.basic).toEqual([]);
  });

  // Lista, nu numărul. Testul vechi cerea „exact 6" — a trecut liniştit cât
  // timp Service stătea greşit pe Gold, fiindcă numărul era corect. Un număr
  // nu spune CE conţine planul, iar aici tocmai conţinutul e vândut.
  it('planul Gold conţine exact funcţiile promise pe primkron.ro/planuri', () => {
    expect([...PLAN_FEATURES.premium].sort()).toEqual([
      'module.documents',
      'module.messages',
      'module.sales',
      'module.tasks',
      'module.test_drive',
    ]);
  });

  it('enterprise plan has all 8 features', () => {
    expect(PLAN_FEATURES.enterprise).toHaveLength(8);
  });

  it('enterprise is a superset of premium', () => {
    for (const f of PLAN_FEATURES.premium) {
      expect(PLAN_FEATURES.enterprise).toContain(f);
    }
  });

  it('enterprise contains all Platinum-only features', () => {
    const platinumOnly: FeatureKey[] = ['module.invoices', 'module.integrations'];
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
    expect(planGrantsFeature('premium', 'module.integrations')).toBe(false);
  });

  it('returns true for enterprise + any feature', () => {
    expect(planGrantsFeature('enterprise', 'module.tasks')).toBe(true);
    expect(planGrantsFeature('enterprise', 'module.invoices')).toBe(true);
    expect(planGrantsFeature('enterprise', 'module.integrations')).toBe(true);
  });
});

// =============================================================================
// Eticheta ↔ poarta.
//
// 🟥 Pe 7 aug 2026 s-a schimbat doar eticheta lui Service („minPlan: Platinum")
// fără lista care dă accesul (`premiumExtras`). Ecranul promitea Platinum, iar
// poarta deschidea pentru Gold — adică Gold primea gratis fix motivul pentru
// care ai trece pe Platinum.
//
// `tsc` nu prinde aşa ceva: ambele sunt TypeScript valid, doar că spun lucruri
// diferite. Testul de mai jos le leagă, pentru TOATE funcţiile, nu doar Service.
// =============================================================================
describe('eticheta promite exact ce dă poarta', () => {
  it('fiecare funcţie marcată „Gold" e chiar în planul Gold', () => {
    for (const [cheie, eticheta] of Object.entries(FEATURE_LABELS)) {
      const functie = cheie as FeatureKey;
      if (eticheta.minPlan !== 'Gold') continue;
      expect(planGrantsFeature('premium', functie), `${functie} scrie Gold`).toBe(true);
    }
  });

  it('fiecare funcţie marcată „Platinum" NU se deschide pe Gold', () => {
    for (const [cheie, eticheta] of Object.entries(FEATURE_LABELS)) {
      const functie = cheie as FeatureKey;
      if (eticheta.minPlan !== 'Platinum') continue;
      expect(planGrantsFeature('premium', functie), `${functie} scrie Platinum`).toBe(false);
      expect(planGrantsFeature('enterprise', functie), `${functie} pe Platinum`).toBe(true);
    }
  });

  it('Service e doar pe Platinum — decizie owner, confirmată de 2 ori', () => {
    expect(FEATURE_LABELS['module.service'].minPlan).toBe('Platinum');
    expect(planGrantsFeature('basic', 'module.service')).toBe(false);
    expect(planGrantsFeature('premium', 'module.service')).toBe(false);
    expect(planGrantsFeature('enterprise', 'module.service')).toBe(true);
  });
});
