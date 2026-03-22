import {
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfQuarter,
  endOfQuarter,
  startOfYear,
  endOfYear,
} from 'date-fns';

export type GamificationPeriod = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export const PERIOD_LABELS: Record<GamificationPeriod, string> = {
  weekly: 'Săptămânal',
  monthly: 'Lunar',
  quarterly: 'Trimestrial',
  yearly: 'Anual',
};

export function getPeriodBounds(
  period: GamificationPeriod,
  referenceDate: Date = new Date()
): { start: string; end: string; label: string } {
  let start: Date;
  let end: Date;
  let label: string;

  switch (period) {
    case 'weekly':
      start = startOfWeek(referenceDate, { weekStartsOn: 1 });
      end = endOfWeek(referenceDate, { weekStartsOn: 1 });
      label = `Săpt. ${start.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })} - ${end.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' })}`;
      break;
    case 'monthly':
      start = startOfMonth(referenceDate);
      end = endOfMonth(referenceDate);
      label = referenceDate.toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
      break;
    case 'quarterly':
      start = startOfQuarter(referenceDate);
      end = endOfQuarter(referenceDate);
      label = `T${Math.ceil((referenceDate.getMonth() + 1) / 3)} ${referenceDate.getFullYear()}`;
      break;
    case 'yearly':
      start = startOfYear(referenceDate);
      end = endOfYear(referenceDate);
      label = `${referenceDate.getFullYear()}`;
      break;
  }

  return {
    start: start.toISOString().split('T')[0],
    end: end.toISOString().split('T')[0],
    label,
  };
}
