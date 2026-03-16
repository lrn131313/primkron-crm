import { describe, expect, it } from 'vitest';
import {
  MESSAGE_TYPE_LABELS,
  RECEIVED_STATUS_COLORS,
  RECEIVED_STATUS_LABELS,
} from '@/hooks/useReceivedInvoices';

describe('useReceivedInvoices — pure exports', () => {
  // ---------------------------------------------------------------------------
  // RECEIVED_STATUS_LABELS
  // ---------------------------------------------------------------------------
  describe('RECEIVED_STATUS_LABELS', () => {
    it('defines Romanian labels for all statuses', () => {
      expect(RECEIVED_STATUS_LABELS.new).toBe('Nou');
      expect(RECEIVED_STATUS_LABELS.downloaded).toBe('Descărcat');
      expect(RECEIVED_STATUS_LABELS.processed).toBe('Procesat');
      expect(RECEIVED_STATUS_LABELS.ignored).toBe('Ignorat');
      expect(RECEIVED_STATUS_LABELS.error).toBe('Eroare');
    });

    it('has exactly 5 statuses', () => {
      expect(Object.keys(RECEIVED_STATUS_LABELS).length).toBe(5);
    });
  });

  // ---------------------------------------------------------------------------
  // RECEIVED_STATUS_COLORS
  // ---------------------------------------------------------------------------
  describe('RECEIVED_STATUS_COLORS', () => {
    it('has a color defined for every status', () => {
      const statusKeys = Object.keys(RECEIVED_STATUS_LABELS);
      for (const key of statusKeys) {
        expect(RECEIVED_STATUS_COLORS[key]).toBeDefined();
        expect(typeof RECEIVED_STATUS_COLORS[key]).toBe('string');
        expect(RECEIVED_STATUS_COLORS[key].length).toBeGreaterThan(0);
      }
    });

    it('status colors and labels have matching keys', () => {
      const labelKeys = Object.keys(RECEIVED_STATUS_LABELS).sort();
      const colorKeys = Object.keys(RECEIVED_STATUS_COLORS).sort();
      expect(colorKeys).toEqual(labelKeys);
    });

    it('each color contains Tailwind classes', () => {
      for (const color of Object.values(RECEIVED_STATUS_COLORS)) {
        expect(color).toMatch(/bg-\w+/);
        expect(color).toMatch(/text-\w+/);
        expect(color).toMatch(/border-\w+/);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // MESSAGE_TYPE_LABELS
  // ---------------------------------------------------------------------------
  describe('MESSAGE_TYPE_LABELS', () => {
    it('maps ANAF message types to Romanian labels', () => {
      expect(MESSAGE_TYPE_LABELS['FACTURA PRIMITA']).toBe('Factură primită');
      expect(MESSAGE_TYPE_LABELS['FACTURA TRIMISA']).toBe('Factură trimisă');
      expect(MESSAGE_TYPE_LABELS['ERORI FACTURA']).toBe('Erori factură');
      expect(MESSAGE_TYPE_LABELS['MESAJ CUMPARATOR PRIMIT']).toBe('Mesaj cumpărător primit');
      expect(MESSAGE_TYPE_LABELS['MESAJ CUMPARATOR TRANSMIS']).toBe('Mesaj cumpărător transmis');
    });

    it('has exactly 5 message types', () => {
      expect(Object.keys(MESSAGE_TYPE_LABELS).length).toBe(5);
    });

    it('all keys are uppercase ANAF format', () => {
      for (const key of Object.keys(MESSAGE_TYPE_LABELS)) {
        expect(key).toBe(key.toUpperCase());
      }
    });

    it('all labels are non-empty strings', () => {
      for (const label of Object.values(MESSAGE_TYPE_LABELS)) {
        expect(typeof label).toBe('string');
        expect(label.length).toBeGreaterThan(0);
      }
    });
  });
});
