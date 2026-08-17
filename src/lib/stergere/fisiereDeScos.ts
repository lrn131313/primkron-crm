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
/**
 * Fişierele sarcinilor care CHIAR au plecat.
 *
 * ## De ce e nevoie de filtrul ăsta tocmai la sarcini
 *
 * La mașini, clienți sau vânzări, funcția din bază face și ștergerea, deci știe
 * exact ce a plecat. La sarcini nu se poate: dreptul de ștergere nu e „firma
 * ta", ci „ce-ai făcut TU, sau ești patronul". O funcție care ar șterge ar rula
 * ca proprietarul bazei și ar ocoli regula asta — deci ștergerea rămâne în
 * ecran, sub RLS, care judecă rând cu rând.
 *
 * Urmarea: baza spune ce fișiere atârnă (`fisierele_sarcinilor`) ÎNAINTE de
 * ștergere, iar ștergerea spune care rânduri au plecat de-adevărat. Un agent
 * care cere zece sarcini și primește trei nu trebuie să piardă fișierele
 * celorlalte șapte, care au rămas în listă cu tot cu ele.
 *
 * De asta răspunsul bazei poartă și `sarcina` — fără ea, cele două liste n-ar
 * avea cum să fie puse una peste alta.
 */
export function doarAleSarcinilorSterse(fisiere: unknown, idsSterse: string[]): FisierDeScos[] {
  if (!Array.isArray(fisiere)) return [];
  const sterse = new Set(idsSterse);

  const alese: FisierDeScos[] = [];
  for (const f of fisiere) {
    if (!f || typeof f !== 'object') continue;
    const { sarcina, galeata, cale } = f as Partial<FisierDeScos & { sarcina: string }>;
    if (typeof sarcina !== 'string' || !sterse.has(sarcina)) continue;
    if (typeof galeata !== 'string' || typeof cale !== 'string') continue;
    if (!galeata || !cale) continue;
    alese.push({ galeata, cale });
  }
  return alese;
}

export async function scoateFisiereleDinDepozit(
  fisiere: unknown,
  faza: string,
  context: Record<string, unknown> = {}
): Promise<number> {
  let scoase = 0;

  for (const [galeata, cai] of grupeazaPeGaleti(fisiere)) {
    const { data, error } = await supabase.storage.from(galeata).remove(cai);

    if (error) {
      raporteaza(error, faza, galeata, context);
      continue;
    }

    // 🟥 „Fără eroare" NU înseamnă „s-a șters". Măsurat 17 aug 2026: ștergerea
    // unei sarcini a cerut scoaterea anexei, depozitul a răspuns `200 success`
    // — și fișierul a rămas acolo. Politica găleții `task-attachments` cerea ca
    // ștergătorul să fie chiar cel care a urcat fișierul; patronul nu era.
    // Supabase nu se plânge în cazul ăsta: întoarce lista celor șterse, iar
    // lista e goală.
    //
    // E ca un coș de gunoi cu fund fals: arunci hârtia, capacul se închide
    // frumos, dar hârtia n-a plecat nicăieri. Dacă te uiți doar la capac, juri
    // că merge.
    //
    // Deci adevărul se numără, nu se presupune.
    const plecate = Array.isArray(data) ? data.length : 0;
    scoase += plecate;

    if (plecate < cai.length) {
      raporteaza(
        new Error(
          `Depozitul a răspuns „ok" dar a scos ${plecate} din ${cai.length} fișiere — ` +
            `politica găleții „${galeata}" nu lasă contul ăsta să le șteargă.`
        ),
        faza,
        galeata,
        { ...context, cerute: cai.length, plecate, cai }
      );
    }
  }

  return scoase;
}

/** Trimite necazul la Sentry, cu numele fazei şi cu ce ştim despre rând.
 *
 *  `Error` şi atât: `StorageError` de la Supabase e tot un `Error`, iar refuzul
 *  tăcut îl construim noi. Fără uniuni largi — dacă mâine ajunge aici altceva,
 *  vrem să crape verificatorul de tipuri, nu Sentry la rulare. */
function raporteaza(
  eroare: Error,
  faza: string,
  galeata: string,
  context: Record<string, unknown>
) {
  if (typeof window !== 'undefined' && window.Sentry?.captureException) {
    window.Sentry.captureException(eroare, { extra: { phase: faza, galeata, ...context } });
  }
}
