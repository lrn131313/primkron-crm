import { describe, expect, it } from 'vitest';
import { FUEL_TYPES } from '@/features/car-form/schema';
import {
  batteryIsInapplicable,
  classifyPropulsion,
  cylinderCapacityIsInapplicable,
  NOT_APPLICABLE,
} from '@/lib/propulsion';

// =============================================================================
// Drives „Nu se aplică" vs „—" on generated documents (2026-07-25). Getting a
// classification wrong prints a false claim on a document handed to a client, so
// these tests cover the real live-data spellings, not just the canonical list.
// =============================================================================

describe('classifyPropulsion', () => {
  it('classifies every option the car form actually offers', () => {
    const byOption = FUEL_TYPES.map((fuel) => [fuel, classifyPropulsion(fuel)] as const);
    expect(Object.fromEntries(byOption)).toEqual({
      Benzină: 'combustion',
      Diesel: 'combustion',
      Hybrid: 'hybrid',
      Electric: 'electric',
      'Plug-in Hybrid': 'hybrid',
      GPL: 'combustion',
    });
  });

  it('handles the spellings present in live data (case + diacritics + Romanian)', () => {
    // All of these exist in the cars table today.
    expect(classifyPropulsion('diesel')).toBe('combustion');
    expect(classifyPropulsion('Benzina')).toBe('combustion');
    expect(classifyPropulsion('Benzină')).toBe('combustion');
    expect(classifyPropulsion('Hibrid')).toBe('hybrid');
    expect(classifyPropulsion('Hybrid')).toBe('hybrid');
    expect(classifyPropulsion('Plug-in Hybrid')).toBe('hybrid');
    expect(classifyPropulsion('Electric')).toBe('electric');
  });

  it('a plug-in hybrid is NOT a pure EV — it keeps both engine and battery', () => {
    expect(classifyPropulsion('Plug-in Hybrid')).toBe('hybrid');
    expect(cylinderCapacityIsInapplicable('Plug-in Hybrid')).toBe(false);
    expect(batteryIsInapplicable('Plug-in Hybrid')).toBe(false);
  });

  it('makes NO claim about an unknown or empty fuel type', () => {
    for (const value of [null, undefined, '', '   ', 'Hidrogen', 'ceva nou']) {
      expect(classifyPropulsion(value)).toBe('unknown');
      // The document must not state „Nu se aplică" for something we cannot
      // classify — an empty field stays a dash the completeness gate flags.
      // (An earlier draft inverted a `hasTractionBattery()` boolean here and
      // made „Hidrogen" print „Nu se aplică"; this assertion is what caught it.)
      expect(batteryIsInapplicable(value)).toBe(false);
      expect(cylinderCapacityIsInapplicable(value)).toBe(false);
    }
  });
});

describe('inapplicability predicates', () => {
  it('battery: only combustion is KNOWN to have none', () => {
    expect(batteryIsInapplicable('Diesel')).toBe(true);
    expect(batteryIsInapplicable('Benzină')).toBe(true);
    expect(batteryIsInapplicable('GPL')).toBe(true);
    expect(batteryIsInapplicable('Electric')).toBe(false);
    expect(batteryIsInapplicable('Hybrid')).toBe(false);
  });

  it('cylinders: only a pure EV is KNOWN to have none', () => {
    expect(cylinderCapacityIsInapplicable('Electric')).toBe(true);
    expect(cylinderCapacityIsInapplicable('Hybrid')).toBe(false);
    expect(cylinderCapacityIsInapplicable('Diesel')).toBe(false);
  });

  it('the document wording is Romanian, not the „N/A" jargon', () => {
    expect(NOT_APPLICABLE).toBe('Nu se aplică');
  });
});
