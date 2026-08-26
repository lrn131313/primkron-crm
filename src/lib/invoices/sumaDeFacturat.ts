import { COTA_TVA_STANDARD, COTE_TVA, descompuneDinTotal, linieNoua } from '@/lib/fiscal/cotaTva';

/**
 * Suma de pe o factură de abonament, socotită din ce scrie omul în fereastră.
 *
 * # De ce există
 *
 * 🟥 Prețul trăiește doar pe PLAN, în `subscription_plans.price_ron` — același
 * pentru toți. Dar dealerii se aduc bătând la ușă, iar acolo se negociază: un
 * Gold dat cu 350 în loc de 414 ar fi primit o factură pe 414, adică pe altă
 * sumă decât cea din bancă.
 *
 * # Ce scrie omul, ce iese
 *
 * Un singur preț, plus un răspuns la o singură întrebare: **suma asta e cu TVA
 * înăuntru, sau fără?** Din cele două iese perechea pe care o cere baza —
 * bază și TVA, amândouă în lei.
 *
 * Comparație: la magazin, 100 de lei „cu TVA" și 100 de lei „fără TVA" sunt
 * două prețuri diferite. Bifa spune care dintre ele ai încasat.
 *
 * TVA-ul se poate și scrie de mână, în lei, pentru cazul în care extrasul de
 * cont arată un ban în plus sau în minus față de socoteală — actul trebuie să
 * spună ce s-a încasat, nu ce ar fi trebuit.
 *
 * # Gol înseamnă „prețul din raft"
 *
 * Câmpul lăsat gol NU e o eroare: e cazul obișnuit, în care dealerul plătește
 * prețul plin al planului. Baza cade atunci pe `price_ron`, exact ca înainte.
 */

/** Rotunjire la ban. Fără ea, sumele nu mai închid la a doua zecimală. */
const laBani = (x: number): number => Math.round(x * 100) / 100;

/**
 * Un număr scris pentru OM, pe românește: zecimalele cu virgulă.
 *
 * JavaScript scrie `289.26`. Într-un mesaj românesc punctul e separator de mii,
 * deci „289.26 lei" se citește greșit din prima privire. Aceleași cifre, altă
 * punctuație — dar mesajul îl citește cineva care caută o greșeală de tastare,
 * iar acolo fiecare semn contează.
 */
const caPentruOm = (x: number): string =>
  x.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Un număr scris de un om, pe românește.
 *
 * Zecimalele se scriu cu VIRGULĂ în România, iar tastatura numerică de pe
 * laptop dă punct. Se primesc amândouă — altfel „350,50" ar fi ieșit `NaN`, iar
 * omul ar fi văzut o fereastră care refuză fără să spună de ce.
 */
export function numarScrisDeOm(text: string): number | null {
  const curat = text.trim().replace(/\s/g, '').replace(',', '.');
  if (curat === '') return null;
  const n = Number(curat);
  return Number.isFinite(n) ? n : Number.NaN;
}

export interface SumaSocotita {
  baza: number;
  tva: number;
  total: number;
  /** Cota care va scrie pe act, socotită din cele două sume. */
  cota: number;
  /** De ce nu se poate emite așa. `null` = e bună. */
  problema: string | null;
}

export interface SumaScrisa {
  /** Prețul, așa cum l-a tastat omul. Gol = prețul planului. */
  pret: string;
  /** Bifa: prețul de mai sus are TVA-ul înăuntru? */
  cuTvaInclus: boolean;
  /** TVA scris de mână, în lei. `null` sau gol = socotit automat. */
  tvaManual: string | null;
}

/**
 * `null` = omul n-a scris nicio sumă, deci se folosește prețul planului.
 *
 * Altfel se întoarce mereu un rezultat, chiar și când e greșit: fereastra
 * trebuie să poată ARĂTA de ce nu merge, nu doar să refuze.
 */
export function socotesteSuma(scris: SumaScrisa): SumaSocotita | null {
  const pret = numarScrisDeOm(scris.pret);
  if (pret === null) return null;

  const gresit = (problema: string): SumaSocotita => ({
    baza: 0,
    tva: 0,
    total: 0,
    cota: COTA_TVA_STANDARD,
    problema,
  });

  if (Number.isNaN(pret)) return gresit('Prețul nu e un număr.');
  if (pret <= 0) {
    return gresit(
      'Prețul trebuie să fie mai mare ca zero. O probă gratuită nu se facturează, iar un credit se stornează.'
    );
  }

  /* Cele două socoteli stau în `@/lib/fiscal/cotaTva`, unde stau și cele ale
     facturilor de mașini. Scrise a doua oară aici, s-ar fi despărțit tăcut la
     prima schimbare de cotă. */
  const { baza, tva: tvaAuto } = scris.cuTvaInclus
    ? descompuneDinTotal(pret, COTA_TVA_STANDARD)
    : (() => {
        const l = linieNoua({ cantitate: 1, pretUnitar: pret, cota: COTA_TVA_STANDARD });
        return { baza: l.line_total, tva: l.vat_amount };
      })();

  let tva = tvaAuto;
  if (scris.tvaManual !== null && scris.tvaManual.trim() !== '') {
    const scrisDeMana = numarScrisDeOm(scris.tvaManual);
    if (scrisDeMana === null || Number.isNaN(scrisDeMana)) {
      return gresit('TVA-ul scris de mână nu e un număr.');
    }
    tva = laBani(scrisDeMana);
  }

  const total = laBani(baza + tva);
  const cota = laBani((tva / baza) * 100);

  if (tva <= 0) {
    return {
      baza,
      tva,
      total,
      cota,
      /* Un client român plătitor de TVA nu poate primi o factură cu TVA zero.
         Baza refuză oricum — dar mai bine o afli înainte de a apăsa. */
      problema: 'TVA-ul trebuie să fie mai mare ca zero pe o factură cu TVA.',
    };
  }

  /* 🟥 Cota care iese din cele două sume trebuie să EXISTE în lege. 350 de lei
     bază și 50 de lei TVA dau 14,29% — un procent care nu se găsește în Codul
     fiscal. Aceeași regulă trăiește și în bază (`cotele_tva_legale`), fiindcă
     ecranul nu e singurul drum către un act. Aici e doar ca omul s-o vadă
     ÎNAINTE de apăsare, nu ca eroare după. */
  if (!COTE_TVA.some((c) => c.valoare === cota)) {
    return {
      baza,
      tva,
      total,
      cota,
      problema: `Din ${caPentruOm(baza)} lei și ${caPentruOm(tva)} lei TVA iese o cotă de ${caPentruOm(cota)}%, care nu există în Codul fiscal.`,
    };
  }

  return { baza, tva, total, cota, problema: null };
}
