import { FileText, Tag } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { CONTRACT_TYPES, getContractTypeInfo } from '@/hooks/useContracts';

// =============================================================================
// Extensibility fix (387eea8): getContractTypeInfo no longer falls back to
// CONTRACT_TYPES[0] (oferta) for unknown slugs — it synthesizes a neutral
// info object so per-dealer custom types / pre-wipe legacy rows display
// their raw slug instead of the wrong built-in label.
// =============================================================================

describe('getContractTypeInfo', () => {
  it('unknown slug → synthesized fallback (slug as label, FileText, no requires)', () => {
    const info = getContractTypeInfo('custom_dealer_doc');

    expect(info).toEqual({
      value: 'custom_dealer_doc',
      label: 'custom_dealer_doc',
      description: '',
      icon: FileText,
      requiresCar: false,
      requiresCustomer: false,
    });
  });

  it("unknown slug does NOT inherit oferta's info (old CONTRACT_TYPES[0] fallback)", () => {
    const info = getContractTypeInfo('custom_dealer_doc');

    expect(info.label).not.toBe('Ofertă Autorulat');
    expect(info.icon).not.toBe(Tag);
    expect(info.requiresCar).toBe(false);
    expect(info.requiresCustomer).toBe(false);
  });

  it('known slug → the exact static CONTRACT_TYPES entry', () => {
    const oferta = CONTRACT_TYPES.find((t) => t.value === 'oferta');
    expect(oferta).toBeDefined();
    expect(getContractTypeInfo('oferta')).toBe(oferta);
  });

  it('resolves every one of the 7 default types from the static map', () => {
    for (const entry of CONTRACT_TYPES) {
      expect(getContractTypeInfo(entry.value)).toBe(entry);
    }
  });
});
