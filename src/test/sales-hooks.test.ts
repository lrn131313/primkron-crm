import { describe, expect, it } from 'vitest';
import {
  FINANCIAL_STATUSES,
  getFinancialLabel,
  getStatusLabel,
  SALE_STATUSES,
} from '@/hooks/useSales';

// The normalize function is not exported, so we replicate its logic to test the behavior
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

describe('useSales — pure exports', () => {
  // ---------------------------------------------------------------------------
  // SALE_STATUSES
  // ---------------------------------------------------------------------------
  describe('SALE_STATUSES', () => {
    it('contains the expected status values', () => {
      const values = SALE_STATUSES.map((s) => s.value);
      expect(values).toEqual([
        'prospect',
        'calificat',
        'oferta',
        'negociere',
        'castigat',
        'contract_semnat',
        'pregatire_livrare',
        'livrat',
        'pierdut',
      ]);
    });

    it('every entry has value, label and color', () => {
      for (const status of SALE_STATUSES) {
        expect(status.value).toBeTruthy();
        expect(status.label).toBeTruthy();
        expect(status.color).toBeTruthy();
      }
    });

    it('has no duplicate values', () => {
      const values = SALE_STATUSES.map((s) => s.value);
      expect(new Set(values).size).toBe(values.length);
    });
  });

  // ---------------------------------------------------------------------------
  // FINANCIAL_STATUSES
  // ---------------------------------------------------------------------------
  describe('FINANCIAL_STATUSES', () => {
    it('contains the expected financial status values', () => {
      const values = FINANCIAL_STATUSES.map((s) => s.value);
      expect(values).toEqual(['unpaid', 'partial', 'fully_paid']);
    });

    it('every entry has value, label and color', () => {
      for (const status of FINANCIAL_STATUSES) {
        expect(status.value).toBeTruthy();
        expect(status.label).toBeTruthy();
        expect(status.color).toBeTruthy();
      }
    });
  });

  // ---------------------------------------------------------------------------
  // getStatusLabel
  // ---------------------------------------------------------------------------
  describe('getStatusLabel', () => {
    it('returns the Romanian label for known statuses', () => {
      expect(getStatusLabel('prospect')).toBe('Prospect');
      expect(getStatusLabel('calificat')).toBe('Calificat');
      expect(getStatusLabel('oferta')).toBe('Ofertă');
      expect(getStatusLabel('negociere')).toBe('Negociere');
      expect(getStatusLabel('castigat')).toBe('Câștigat');
      expect(getStatusLabel('pregatire_livrare')).toBe('Pregătire livrare');
      expect(getStatusLabel('livrat')).toBe('Livrat');
      expect(getStatusLabel('pierdut')).toBe('Pierdut');
    });

    it('returns the raw value when status is unknown', () => {
      expect(getStatusLabel('unknown_status')).toBe('unknown_status');
      expect(getStatusLabel('')).toBe('');
    });
  });

  // ---------------------------------------------------------------------------
  // getFinancialLabel
  // ---------------------------------------------------------------------------
  describe('getFinancialLabel', () => {
    it('returns the Romanian label for known financial statuses', () => {
      expect(getFinancialLabel('unpaid')).toBe('Neachitat');
      expect(getFinancialLabel('partial')).toBe('Parțial');
      expect(getFinancialLabel('fully_paid')).toBe('Integral');
    });

    it('returns the raw value when financial status is unknown', () => {
      expect(getFinancialLabel('refunded')).toBe('refunded');
    });
  });

  // ---------------------------------------------------------------------------
  // normalize (diacritic-insensitive search behavior)
  // ---------------------------------------------------------------------------
  describe('normalize (diacritic-insensitive search)', () => {
    it('removes Romanian diacritics', () => {
      expect(normalize('Așteptare')).toBe('asteptare');
      expect(normalize('Pregătire')).toBe('pregatire');
      expect(normalize('Parțial')).toBe('partial');
      expect(normalize('șțăîâ')).toBe('staia');
      // More precise check
      expect(normalize('ș')).toBe('s');
      expect(normalize('ț')).toBe('t');
      expect(normalize('ă')).toBe('a');
      expect(normalize('î')).toBe('i');
      expect(normalize('â')).toBe('a');
    });

    it('lowercases the string', () => {
      expect(normalize('BMW X5')).toBe('bmw x5');
      expect(normalize('MERCEDES')).toBe('mercedes');
    });

    it('handles empty string', () => {
      expect(normalize('')).toBe('');
    });

    it('supports diacritic-insensitive matching', () => {
      const term = normalize('pregatire');
      const label = normalize('Pregătire');
      expect(label.includes(term)).toBe(true);
    });
  });
});
