// Small display helpers shared by the Cars list surfaces (CarsList table,
// CarsMobileCards, CarsGridView, CarsBatchBar). Kept in one tiny module so
// the STATUS_OPTIONS label set and the age-in-stock color ramp don't drift
// between views.

import { zileInStoc } from '@/lib/documenteMasinii/expirare';

export const STATUS_OPTIONS = [
  { value: 'available', label: 'Disponibil' },
  { value: 'reserved', label: 'Rezervat' },
  { value: 'in_compliance', label: 'Conformizare' },
  { value: 'in_transit', label: 'Pe drum' },
  { value: 'sold_pending', label: 'Vânzare în curs' },
  { value: 'sold', label: 'Vândut' },
];

/** Tailwind class string for the per-row status <SelectTrigger> background. */
export function statusTriggerClass(status: string | null): string {
  switch (status) {
    case 'available':
      return 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'reserved':
      return 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800';
    case 'sold_pending':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800';
    case 'sold':
      return 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    case 'in_transit':
      return 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800';
    case 'in_compliance':
      return 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800';
    default:
      return 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
  }
}

/**
 * Câte zile stă maşina în stoc — numărul de sub coloana „STOC".
 *
 * 🟥 Socotea `Date.now() - new Date('2026-07-16')`, adică de la miezul nopţii
 * GREENWICH al facturii până acum. Până la ora 3 dimineaţa ora României, o
 * maşină facturată acum zece zile arăta „9 zile" — şi stătea chiar lângă
 * filtrul „În stoc de", care de azi taie pe server, cu zile de calendar
 * româneşti. Două numere alăturate care nu se potrivesc.
 *
 * Acum foloseşte acelaşi ajutor ca restul: zile de calendar, ora României,
 * probat că dă exact acelaşi răspuns ca `public.vechime_zile(cars)` din bază.
 * Negativul se turteşte la 0, ca în bază (factură cu dată în viitor).
 */
export function getDaysInStock(invoiceDate: string | null): { days: number; label: string } {
  if (!invoiceDate) return { days: 0, label: '—' };
  const days = zileInStoc(invoiceDate) ?? 0;
  return { days, label: `${days} zile` };
}

/**
 * Culoarea numărului de zile în stoc: verde → galben → portocaliu → roşu.
 *
 * ⚠️ Nu are nicio legătură cu pragul de 30 de zile al alertelor ITP/RCA —
 * doar se nimereşte acelaşi număr. Ăsta e un semafor pentru cât stă marfa în
 * curte, ăla e un termen legal.
 *
 * 🟥 Exista în DOUĂ locuri şi deja se despărţiseră: lista scria `orange-500`
 * şi n-avea culori pentru modul întunecat, fişa maşinii scria `orange-600` şi
 * avea. Aceeaşi maşină, la 75 de zile, arăta altfel pe două ecrane — iar pe
 * întuneric, în listă rămâneau culorile de zi.
 */
export function getAgeColorClass(days: number): string {
  if (days <= 30) return 'text-green-600 dark:text-green-400';
  if (days <= 60) return 'text-yellow-600 dark:text-yellow-400';
  if (days <= 90) return 'text-orange-600 dark:text-orange-400';
  return 'text-red-600 dark:text-red-400';
}
