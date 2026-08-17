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
