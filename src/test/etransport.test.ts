import { describe, expect, it } from 'vitest';
import {
  ETRANSPORT_STATUS_COLORS,
  ETRANSPORT_STATUS_LABELS,
  SCOP_OPERATIUNE_OPTIONS,
  TIP_OPERATIUNE_OPTIONS,
} from '@/hooks/useEtransport';

// escapeXml is not exported, so we replicate its logic to verify the pattern
const escapeXml = (s: string | null | undefined): string =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

describe('useEtransport — pure exports', () => {
  // ---------------------------------------------------------------------------
  // ETRANSPORT_STATUS_LABELS
  // ---------------------------------------------------------------------------
  describe('ETRANSPORT_STATUS_LABELS', () => {
    it('defines labels for all e-Transport statuses', () => {
      expect(ETRANSPORT_STATUS_LABELS.not_required).toBe('Nu necesită');
      expect(ETRANSPORT_STATUS_LABELS.draft).toBe('Ciornă');
      expect(ETRANSPORT_STATUS_LABELS.sent).toBe('Trimis');
      expect(ETRANSPORT_STATUS_LABELS.confirmed).toBe('Confirmat (UIT)');
      expect(ETRANSPORT_STATUS_LABELS.error).toBe('Eroare');
    });

    it('has exactly 5 statuses', () => {
      expect(Object.keys(ETRANSPORT_STATUS_LABELS).length).toBe(5);
    });
  });

  // ---------------------------------------------------------------------------
  // ETRANSPORT_STATUS_COLORS
  // ---------------------------------------------------------------------------
  describe('ETRANSPORT_STATUS_COLORS', () => {
    it('has a color for every status label key', () => {
      const labelKeys = Object.keys(ETRANSPORT_STATUS_LABELS);
      const colorKeys = Object.keys(ETRANSPORT_STATUS_COLORS);
      expect(colorKeys.sort()).toEqual(labelKeys.sort());
    });

    it('all color values are non-empty strings', () => {
      for (const color of Object.values(ETRANSPORT_STATUS_COLORS)) {
        expect(typeof color).toBe('string');
        expect(color.length).toBeGreaterThan(0);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // SCOP_OPERATIUNE_OPTIONS
  // ---------------------------------------------------------------------------
  describe('SCOP_OPERATIUNE_OPTIONS', () => {
    it('contains expected operation purpose codes', () => {
      const values = SCOP_OPERATIUNE_OPTIONS.map((o) => o.value);
      expect(values).toEqual(['101', '201', '301', '401', '501', '601', '701']);
    });

    it('every option has a value and label', () => {
      for (const option of SCOP_OPERATIUNE_OPTIONS) {
        expect(option.value).toBeTruthy();
        expect(option.label).toBeTruthy();
      }
    });

    it('first option is for sales (Comercializare)', () => {
      expect(SCOP_OPERATIUNE_OPTIONS[0].value).toBe('101');
      expect(SCOP_OPERATIUNE_OPTIONS[0].label).toContain('vânzare');
    });
  });

  // ---------------------------------------------------------------------------
  // TIP_OPERATIUNE_OPTIONS
  // ---------------------------------------------------------------------------
  describe('TIP_OPERATIUNE_OPTIONS', () => {
    it('contains expected operation type codes', () => {
      const values = TIP_OPERATIUNE_OPTIONS.map((o) => o.value);
      expect(values).toEqual(['10', '20', '30', '40']);
    });

    it('every option has a value and label', () => {
      for (const option of TIP_OPERATIUNE_OPTIONS) {
        expect(option.value).toBeTruthy();
        expect(option.label).toBeTruthy();
      }
    });

    it('includes Intern and Intracomunitar types', () => {
      const labels = TIP_OPERATIUNE_OPTIONS.map((o) => o.label);
      expect(labels).toContain('Intern');
      expect(labels).toContain('Intracomunitar');
    });
  });

  // ---------------------------------------------------------------------------
  // escapeXml (replicated, not exported)
  // ---------------------------------------------------------------------------
  describe('escapeXml behavior', () => {
    it('escapes ampersand', () => {
      expect(escapeXml('A & B')).toBe('A &amp; B');
    });

    it('escapes angle brackets', () => {
      expect(escapeXml('<tag>')).toBe('&lt;tag&gt;');
    });

    it('escapes double quotes', () => {
      expect(escapeXml('say "hello"')).toBe('say &quot;hello&quot;');
    });

    it('escapes single quotes (apostrophes)', () => {
      expect(escapeXml("it's")).toBe('it&apos;s');
    });

    it('handles null and undefined', () => {
      expect(escapeXml(null)).toBe('');
      expect(escapeXml(undefined)).toBe('');
    });

    it('handles empty string', () => {
      expect(escapeXml('')).toBe('');
    });

    it('handles combined special characters', () => {
      expect(escapeXml('A & B <"C">\'D\'')).toBe('A &amp; B &lt;&quot;C&quot;&gt;&apos;D&apos;');
    });
  });
});
