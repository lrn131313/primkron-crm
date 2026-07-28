import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '../index';
import literaliInterzisi from './literali-interzisi.json';

/**
 * Niciun șablon nu are voie să tipărească identitatea unei firme sau a unui om
 * anume.
 *
 * # De ce e nevoie de o poartă, nu de atenție
 *
 * Șabloanele sunt GLOBALE: `scripts/seed-default-templates.ts` le scrie cu
 * `dealership_id: null`, deci nu aparțin niciunui dealer — se folosesc la toți.
 * Un singur CUI rămas betonat aici se tipărește pe actele fiecăruia. E ca și
 * cum ai scrie adresa vecinului cu pixul pe formularele din tot orașul.
 *
 * # De ce ACUM, înainte de reparațiile de fidelitate
 *
 * Fiindcă munca de fidelitate PREMIAZĂ exact greșeala asta. Drafturile
 * partenerului conțin datele lui reale — „HARDTECH MOTORS SRL", „RO49548767",
 * „0723114114" — și un CNP valid al unui om real. Cu cât copiezi mai fidel din
 * draft, cu atât „arată mai 1:1" dacă lași valoarea acolo. Un test de
 * fidelitate ar da verde. Ăsta dă roșu.
 *
 * # De ce lista nu e scrisă de mână
 *
 * `literali-interzisi.json` se generează cu
 * `python3 scripts/fidelitate/extrage-literali.py`, care caută în cele 6
 * drafturi după FORMĂ (cod fiscal, IBAN, telefon, email, nr. reg. com., CNP,
 * serie de șasiu, nume cu SRL/SA, numere de act). O listă bătută la tastatură
 * ar rata exact ce ratează listele bătute la tastatură — proiectul ăsta a
 * plătit deja de mai multe ori pentru asta.
 *
 * NU ne luăm după evidențierea galbenă din drafturi, deși e convenția
 * partenerului pentru „aici e o rubrică": măsurat, acordul GDPR are ZERO zone
 * galbene, iar preambulul cu CUI și telefon din Contractul Cadru nu e marcat
 * deloc. Convenția ratează tocmai identitățile periculoase.
 */

/**
 * 13 cifre cu o dată calendaristică validă la mijloc.
 *
 * Fără verificarea cifrei de control, dinadins: un CNP scris greșit sunt tot
 * datele cuiva și tot n-are ce căuta într-un șablon.
 */
const TIPAR_CNP = /[1-8]\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{6}/;

/**
 * Doar textul FIX din șablon.
 *
 * Un chip (căsuța care se completează singură din baza de date) se sare: el
 * are voie să conțină orice, fiindcă valoarea nu e scrisă în șablon, ci adusă
 * la tipărire. Așa dispare nevoia unei liste de iertări — adică dispare gaura
 * tăcută de mâine, când cineva ar adăuga o iertare „doar pentru cazul ăsta".
 */
function texteStatice(nod: JSONContent, adunate: string[] = []): string[] {
  if (nod.type === 'contractVariable') return adunate;
  if (nod.type === 'text' && nod.text) adunate.push(nod.text);
  for (const copil of nod.content ?? []) texteStatice(copil, adunate);
  return adunate;
}

describe('niciun șablon nu betonează identitatea cuiva', () => {
  it('lista de interziceri chiar are conținut', () => {
    // Dacă extractorul dă greș și scrie o listă goală, testele de mai jos ar
    // trece toate — verzi și inutile. Un test care nu poate eșua e mai rău
    // decât niciun test, pentru că te face să crezi că ești păzit.
    expect(literaliInterzisi.length).toBeGreaterThan(10);
    expect(literaliInterzisi).toContain('RO49548767');
    expect(literaliInterzisi).toContain('2970108132805');
  });

  for (const sablon of DEFAULT_TEMPLATES) {
    it(`${sablon.documentType}: fără date betonate`, () => {
      const gasite: string[] = [];
      for (const text of texteStatice(sablon.body as JSONContent)) {
        const cnp = text.match(TIPAR_CNP);
        if (cnp) gasite.push(`CNP betonat: ${cnp[0]}`);
        for (const literal of literaliInterzisi) {
          if (text.includes(literal)) {
            gasite.push(`identitate din draft: ${JSON.stringify(literal)}`);
          }
        }
      }
      expect(
        gasite,
        `\n${sablon.documentType} tipărește date care aparțin cuiva anume:\n` +
          `${gasite.map((g) => `  • ${g}`).join('\n')}\n\n` +
          'Șabloanele sunt globale — asta ar apărea pe actele TUTUROR dealerilor.\n' +
          'Folosește un chip (căsuță care se completează din baza de date).\n'
      ).toHaveLength(0);
    });
  }
});
