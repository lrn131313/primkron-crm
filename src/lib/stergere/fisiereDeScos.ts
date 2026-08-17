/** Fișierele pe care baza cere să le scoatem din depozit după o ștergere.
 *
 * De ce există: baza NU poate șterge din depozit — asta se face doar prin
 * API-ul de Storage, adică din browser. Deci funcțiile `delete_*_cascade`
 * adună căile ÎNAINTE să șteargă rândurile și ni le întorc. Dacă nu le
 * scoatem noi, fișierul rămâne pe disc pentru totdeauna — cu CNP-ul omului
 * în el.
 *
 * Comparație: baza e magazia, depozitul e un seif la altă adresă. Magazinerul
 * poate rupe fișa de inventar, dar n-are cheia de la seif. Îți dă lista.
 *
 * Forma întoarsă e `{galeata, cale}` — găleata NU e scrisă de mână nicăieri,
 * baza o citește din `storage.objects`, unde fișierul chiar stă.
 */

import { supabase } from '@/integrations/supabase/client';

export interface FisierDeScos {
  galeata: string;
  cale: string;
}

/** Grupează căile pe găleți, fiindcă `.remove()` merge pe câte o găleată.
 *
 * Rândurile care nu arată a fișier (fără găleată, fără cale) se lasă deoparte
 * în tăcere: sunt zgomot, nu treabă. O găleată care ajunge cu zero căi n-are
 * ce cere, deci nici ea nu intră în rezultat.
 */
export function grupeazaPeGaleti(fisiere: unknown): Map<string, string[]> {
  const pe_galeti = new Map<string, string[]>();
  if (!Array.isArray(fisiere)) return pe_galeti;

  for (const f of fisiere) {
    if (!f || typeof f !== 'object') continue;
    const { galeata, cale } = f as Partial<FisierDeScos>;
    if (typeof galeata !== 'string' || typeof cale !== 'string') continue;
    if (!galeata || !cale) continue;

    const cai = pe_galeti.get(galeata);
    if (cai) {
      if (!cai.includes(cale)) cai.push(cale);
    } else {
      pe_galeti.set(galeata, [cale]);
    }
  }

  return pe_galeti;
}

/**
 * Scoate din depozit fișierele pe care le-a cerut baza. Întoarce câte au plecat.
 *
 * ## De ce e o funcție, nu cinci copii
 *
 * Aceleași șapte rânduri erau scrise identic la client, mașină, vânzare și test
 * drive, și urmau încă două — factura și sarcina. Fiecare copie e o șansă să
 * uite cineva raportarea, sau să arunce eroarea în sus și să sperie omul cu o
 * ștergere care de fapt a reușit. Șase copii ale unei reguli înseamnă șase
 * variante ale ei, în ziua în care regula se schimbă.
 *
 * ## De ce nu aruncă eroarea mai departe
 *
 * Când ajunge aici, rândul e DEJA șters din bază. Dacă depozitul refuză, paguba
 * e un fișier orfan — pe care nu-l vede decât adminul. Dacă am arunca eroarea,
 * omul ar citi „ștergerea a eșuat" despre o ștergere care a reușit, s-ar duce să
 * verifice, ar găsi rândul dispărut, și n-ar mai avea încredere în ce scrie pe
 * ecran. Așa că se raportează la Sentry și se merge mai departe.
 *
 * `faza` și `context` ajung în raport, ca să se știe CARE ștergere a lăsat
 * fișierul: „delete_car.storage_remove" cu `carId`.
 */
export async function scoateFisiereleDinDepozit(
  fisiere: unknown,
  faza: string,
  context: Record<string, unknown> = {}
): Promise<number> {
  let scoase = 0;

  for (const [galeata, cai] of grupeazaPeGaleti(fisiere)) {
    const { error } = await supabase.storage.from(galeata).remove(cai);
    if (error) {
      if (typeof window !== 'undefined' && window.Sentry?.captureException) {
        window.Sentry.captureException(error, { extra: { phase: faza, galeata, ...context } });
      }
      continue;
    }
    scoase += cai.length;
  }

  return scoase;
}
