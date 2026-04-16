import { describe, expect, it } from 'vitest';
import {
  expandTaskStatusesForQuery,
  normalizeTaskStatus,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
} from '@/hooks/useTasks';

describe('useTasks — pure exports', () => {
  // ---------------------------------------------------------------------------
  // TASK_STATUSES
  // ---------------------------------------------------------------------------
  describe('TASK_STATUSES', () => {
    it('contains pending, completed, cancelled', () => {
      const values = TASK_STATUSES.map((s) => s.value);
      expect(values).toEqual(['pending', 'in_progress', 'completed', 'cancelled']);
    });

    it('every entry has value, label and color', () => {
      for (const status of TASK_STATUSES) {
        expect(status.value).toBeTruthy();
        expect(status.label).toBeTruthy();
        expect(status.color).toBeTruthy();
      }
    });
  });

  // ---------------------------------------------------------------------------
  // TASK_PRIORITIES
  // ---------------------------------------------------------------------------
  describe('TASK_PRIORITIES', () => {
    it('contains low, medium, high', () => {
      const values = TASK_PRIORITIES.map((p) => p.value);
      expect(values).toEqual(['low', 'medium', 'high']);
    });

    it('every entry has value, label and color', () => {
      for (const priority of TASK_PRIORITIES) {
        expect(priority.value).toBeTruthy();
        expect(priority.label).toBeTruthy();
        expect(priority.color).toBeTruthy();
      }
    });
  });

  // ---------------------------------------------------------------------------
  // TASK_TYPES
  // ---------------------------------------------------------------------------
  describe('TASK_TYPES', () => {
    it('contains expected task type values', () => {
      const values = TASK_TYPES.map((t) => t.value);
      expect(values).toEqual(['contact', 'documentation', 'delivery', 'offer', 'other']);
    });

    it('every entry has value and label', () => {
      for (const taskType of TASK_TYPES) {
        expect(taskType.value).toBeTruthy();
        expect(taskType.label).toBeTruthy();
      }
    });
  });

  // ---------------------------------------------------------------------------
  // normalizeTaskStatus
  // ---------------------------------------------------------------------------
  describe('normalizeTaskStatus', () => {
    it('returns "pending" for null', () => {
      expect(normalizeTaskStatus(null)).toBe('pending');
    });

    it('returns "pending" for undefined', () => {
      expect(normalizeTaskStatus(undefined)).toBe('pending');
    });

    it('returns "pending" for "overdue" (legacy status)', () => {
      expect(normalizeTaskStatus('overdue')).toBe('pending');
    });

    it('returns "in_progress" for in_progress', () => {
      expect(normalizeTaskStatus('in_progress')).toBe('in_progress');
    });

    it('returns "pending" for unknown strings', () => {
      expect(normalizeTaskStatus('')).toBe('pending');
    });

    it('returns "completed" when status is "completed"', () => {
      expect(normalizeTaskStatus('completed')).toBe('completed');
    });

    it('returns "cancelled" when status is "cancelled"', () => {
      expect(normalizeTaskStatus('cancelled')).toBe('cancelled');
    });
  });

  // ---------------------------------------------------------------------------
  // expandTaskStatusesForQuery
  // ---------------------------------------------------------------------------
  describe('expandTaskStatusesForQuery', () => {
    it('adds "overdue" when "pending" is in the array', () => {
      const result = expandTaskStatusesForQuery(['pending']);
      expect(result).toContain('pending');
      expect(result).toContain('overdue');
    });

    it('does not duplicate "overdue" if already present', () => {
      const result = expandTaskStatusesForQuery(['pending', 'overdue']);
      const overdueCount = result.filter((s) => s === 'overdue').length;
      expect(overdueCount).toBe(1);
    });

    it('does not add "overdue" when "pending" is absent', () => {
      const result = expandTaskStatusesForQuery(['completed', 'cancelled']);
      expect(result).not.toContain('overdue');
      expect(result).toEqual(['completed', 'cancelled']);
    });

    it('returns the same array reference content for non-pending input', () => {
      const input = ['completed'];
      const result = expandTaskStatusesForQuery(input);
      expect(result).toEqual(['completed']);
    });

    it('handles empty array', () => {
      const result = expandTaskStatusesForQuery([]);
      expect(result).toEqual([]);
    });

    it('passes through overdue as-is when pending is absent', () => {
      const result = expandTaskStatusesForQuery(['overdue']);
      expect(result).toEqual(['overdue']);
    });

    it('preserves other statuses alongside pending', () => {
      const result = expandTaskStatusesForQuery(['pending', 'completed']);
      expect(result).toContain('pending');
      expect(result).toContain('completed');
      expect(result).toContain('overdue');
      expect(result.length).toBe(3);
    });
  });
});
