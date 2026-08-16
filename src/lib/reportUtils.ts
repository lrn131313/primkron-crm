/**
 * Pure helpers shared by every report hook. Framework-agnostic — no React,
 * no Supabase. Anything stateful belongs in a hook; anything that can be
 * derived from arguments alone belongs here.
 */

import { zileDeCalendarIntre, ziuaDeAzi, ziuaRomaneasca } from '@/lib/documenteMasinii/expirare';

/**
 * Zile de calendar între două momente — pe calendarul ROMÂNESC.
 *
 * 🟥 Socotea pe fusul laptopului: lua ziua/luna/anul LOCALE ale fiecărei date.
 * Pe un calculator pus pe ora României ieşea corect; pe unul pus pe UTC, prin
 * VPN, sau al unui patron plecat în Spania, ieşea cu o zi mai puţin. Probat:
 * maşină facturată 16 iulie, vândută 16 august la 01:00 ora Bucureştiului →
 * scria **30 de zile** în loc de 31.
 *
 * Şi mai era ceva: `invoice_date` e o ZI din calendar, iar `sold_at` un
 * MOMENT. Trecute prin aceeaşi pâlnie, una dintre ele se muta mereu.
 * `ziuaRomaneasca` le tratează diferit, fiindcă sunt lucruri diferite.
 */
export function daysBetween(a: string, b: string): number {
  const zi1 = ziuaRomaneasca(a);
  const zi2 = ziuaRomaneasca(b);
  if (!zi1 || !zi2) return 0;
  return zileDeCalendarIntre(zi1, zi2);
}

/** Câte zile au trecut de la `date` până azi, pe calendarul românesc. */
export function daysAgo(date: string): number {
  const zi = ziuaRomaneasca(date);
  if (!zi) return 0;
  return zileDeCalendarIntre(zi, ziuaDeAzi());
}

/** Two-decimal banker-friendly rounding for derived metrics. */
export const fmt = (n: number): number => Math.round(n * 100) / 100;

/**
 * Inclusive ISO-string-in-range check. `from` snaps to 00:00 local, `to` snaps
 * to 23:59:59.999 local — matches the date-preset semantics in ReportsIndex.
 * Null `dateStr` is treated as out-of-range (excluded from filtered metrics).
 */
/**
 * Ziua pe care a ALES-O omul în calendarul din ecran.
 *
 * `from`/`to` vin din selectorul de dată ca obiecte `Date` puse pe miezul
 * nopţii locale. Ce contează e ziua bifată, nu clipa — deci se ia exact
 * ziua/luna/anul pe care le vede omul în faţă.
 */
function ziuaAleasa(d: Date): string {
  const luna = String(d.getMonth() + 1).padStart(2, '0');
  const zi = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${luna}-${zi}`;
}

/**
 * E rândul ăsta în intervalul cerut de raport?
 *
 * 🟥 Compara un MOMENT cu miezul nopţii local. Probat: un raport pe „1–31
 * iulie 2026" pierdea maşina facturată chiar pe 1 iulie, dacă omul deschidea
 * raportul de pe un laptop pus pe un fus în urma Greenwich-ului — fiindcă
 * `new Date('2026-07-01')` înseamnă miezul nopţii la GREENWICH, care acolo e
 * încă 30 iunie. Nicio eroare, niciun avertisment: pur şi simplu o maşină mai
 * puţin în raport.
 *
 * Acum se compară zile de calendar, ca text: ziua românească a rândului faţă
 * de ziua bifată în ecran. Marginile intră amândouă.
 */
export const inDateRange = (
  dateStr: string | null,
  from: Date | null,
  to: Date | null
): boolean => {
  const zi = ziuaRomaneasca(dateStr);
  if (!zi) return false;
  if (from && zi < ziuaAleasa(from)) return false;
  if (to && zi > ziuaAleasa(to)) return false;
  return true;
};

/**
 * Cap on Supabase report queries. A query that returns exactly this many rows
 * is almost certainly truncated; warnIfCapped surfaces it via Sentry so reports
 * stop silently dropping data once a dealership crosses the cap.
 */
export const LIMIT_CAP = 10000;

export const warnIfCapped = (table: string, data: unknown[] | null | undefined): void => {
  if (!data || data.length < LIMIT_CAP) return;
  const err = new Error(
    `Report query hit ${LIMIT_CAP}-row cap on ${table} — results truncated, paginate or filter`
  );
  if (typeof window !== 'undefined' && window.Sentry?.captureException) {
    window.Sentry.captureException(err, { extra: { table, cap: LIMIT_CAP } });
  }
  // RAPO-Q5: no console fallback. If Sentry isn't initialized (test env, SSR),
  // the warning is silently dropped — preferable to spamming stdout in CI/tests
  // and forbidden by the project's "no console.* in app code" rule.
};
