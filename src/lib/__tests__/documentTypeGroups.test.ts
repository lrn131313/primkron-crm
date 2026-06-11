import { describe, expect, it } from 'vitest';
import {
  ANNEX_TYPES,
  FINANCIAL_DOC_TYPES,
  isAnnexType,
  PARENT_CONTRACT_TYPE,
  SALES_CONTRACT_TYPES,
} from '@/lib/documentTypeGroups';

describe('documentTypeGroups', () => {
  it('sales contract types and annex types are disjoint', () => {
    const overlap = SALES_CONTRACT_TYPES.filter((t) => ANNEX_TYPES.includes(t));
    expect(overlap).toEqual([]);
  });

  it('isAnnexType matches exactly the annex members', () => {
    for (const t of ANNEX_TYPES) {
      expect(isAnnexType(t)).toBe(true);
    }
    for (const t of SALES_CONTRACT_TYPES) {
      expect(isAnnexType(t)).toBe(false);
    }
    expect(isAnnexType('oferta')).toBe(false);
    expect(isAnnexType('test_drive')).toBe(false);
  });

  it('parent contract type is a sales contract type, not an annex', () => {
    expect(SALES_CONTRACT_TYPES).toContain(PARENT_CONTRACT_TYPE);
    expect(isAnnexType(PARENT_CONTRACT_TYPE)).toBe(false);
  });

  it('financial types include oferta and anexa_spec (price entry without being a sale contract)', () => {
    expect(FINANCIAL_DOC_TYPES).toContain('oferta');
    expect(FINANCIAL_DOC_TYPES).toContain('anexa_spec');
    for (const t of SALES_CONTRACT_TYPES) {
      expect(FINANCIAL_DOC_TYPES).toContain(t);
    }
  });

  it('priceless types are not financial', () => {
    expect(FINANCIAL_DOC_TYPES).not.toContain('gdpr');
    expect(FINANCIAL_DOC_TYPES).not.toContain('pvr');
    expect(FINANCIAL_DOC_TYPES).not.toContain('test_drive');
  });
});
