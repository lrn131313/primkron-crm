import { describe, expect, it } from 'vitest';
import { showBatteryField, showEngineCapacityField } from '@/features/car-form/fieldVisibility';

describe('showBatteryField', () => {
  it('hides the battery on a combustion car', () => {
    expect(showBatteryField('Diesel', '')).toBe(false);
    expect(showBatteryField('Benzină', null)).toBe(false);
    expect(showBatteryField('GPL', undefined)).toBe(false);
  });

  it('shows it on anything electrified — a hybrid HAS a traction battery', () => {
    expect(showBatteryField('Electric', '')).toBe(true);
    expect(showBatteryField('Hybrid', '')).toBe(true);
    expect(showBatteryField('Plug-in Hybrid', '')).toBe(true);
  });

  it('shows it when the fuel type is unknown or empty — never hide an unanswerable question', () => {
    // `fuel_type` is free text in the schema, so an unrecognized value must not
    // make the form silently drop a field the car might actually have.
    expect(showBatteryField('Hidrogen', '')).toBe(true);
    expect(showBatteryField('', '')).toBe(true);
    expect(showBatteryField(null, '')).toBe(true);
  });

  it('shows it on a combustion car that ALREADY has a value — data must stay visible', () => {
    // Editing a car whose fuel type was mistyped: hiding the field would strand
    // a value the agent can neither see nor clear, and the save would keep it.
    expect(showBatteryField('Diesel', 'LFP 55 kWh')).toBe(true);
  });

  it('treats whitespace as empty', () => {
    expect(showBatteryField('Diesel', '   ')).toBe(false);
  });
});

describe('showEngineCapacityField', () => {
  it('hides cylinder capacity only on a pure EV', () => {
    expect(showEngineCapacityField('Electric', null)).toBe(false);
  });

  it('keeps it for a PHEV — it still has an engine', () => {
    expect(showEngineCapacityField('Plug-in Hybrid', null)).toBe(true);
    expect(showEngineCapacityField('Hybrid', null)).toBe(true);
  });

  it('keeps it for combustion and for unknown fuel types', () => {
    expect(showEngineCapacityField('Diesel', null)).toBe(true);
    expect(showEngineCapacityField('Hidrogen', null)).toBe(true);
    expect(showEngineCapacityField(undefined, null)).toBe(true);
  });

  it('shows it on an EV that already has a value, including 0', () => {
    expect(showEngineCapacityField('Electric', 1998)).toBe(true);
    // 0 is a real stored value, not "absent" — it must stay visible to be fixed.
    expect(showEngineCapacityField('Electric', 0)).toBe(true);
  });
});
