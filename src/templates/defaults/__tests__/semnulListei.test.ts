import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '@/templates/defaults';

/**
 * Fiecare listă poartă semnul cerut de draftul ei.
 *
 * # Ce se vedea
 *
 * Pe oferta tipărită, bulinele de la „Pachet Beneficii" și de la „PREȚ FINAL"
 * ieșeau pline. În draft sunt cerculețe GOALE. Anexa 1 le avea corecte, oferta
 * nu — deși cele două împart același bloc de conținut.
 *
 * # Cum s-a dovedit, după două afirmații nedovedite
 *
 * În cod scria, ca fapt, „Anexa 1 și procesul-verbal cer cerculețul gol, acordul
 * GDPR bulina plină". Apoi o măsurătoare automată a contestat, cu „toate listele
 * din ambele drafturi folosesc același semn". Niciuna nu era dovedită: un
 * document DEFINEȘTE mai multe tipare de listă deodată (cerculeț, bulină plină,
 * pătrățel, „%1." în trei fonturi), iar că un semn e definit nu spune care listă
 * îl folosește.
 *
 * Dovada cere trei pași — paragraf → `w:numId` → tiparul (`abstractNumId`) și
 * nivelul lui — și e automatizată în
 * `scripts/fidelitate/masoara-semnul-listei.py`. Ce a ieșit, numărând doar
 * listele CHIAR folosite:
 *
 * | draft | liste folosite | semnul |
 * |---|---|---|
 * | Anexa 1 | 3 (5+2+1 ¶) | „o" în **Courier New** = cerculeț GOL |
 * | Ofertă | 3 (5+2+1 ¶) | „o" în **Courier New** = cerculeț GOL |
 * | Proces-verbal | 2 (4+2 ¶) | „o" în **Courier New** = cerculeț GOL |
 * | **Acordul GDPR** | 45 ¶ | **bulină PLINĂ** din fontul Symbol |
 * | GDPR, capitolele | 11 × 1 ¶ | zecimal „%1." |
 * | GDPR, scopurile | 11 ¶ | literă cu paranteză „%1)" |
 * | Contract cadru | 0 — definește 16 tipare, nu folosește niciunul | — |
 * | ITL 054 | 12 ¶ | zecimal cu PARANTEZĂ „%1)" |
 *
 * Deci afirmația din cod era adevărată, iar cea care o contesta greșită.
 *
 * ⚠️ Formularul ITL 054 lipsește dinadins din testul de mai jos: draftul lui cere
 * o listă NUMEROTATĂ cu „1)", pe care încă n-o putem produce (azi are buline).
 * E o rubrică deschisă, nu o valoare de betonat aici.
 */

const arbore = (tip: string): JSONContent => {
  const sablon = DEFAULT_TEMPLATES.find((t) => t.documentType === tip);
  if (!sablon) throw new Error(`n-am găsit șablonul ${tip}`);
  return sablon.body as JSONContent;
};

/** Toate listele cu buline din arbore, cu semnul lor. */
function listele(nod: JSONContent, out: JSONContent[] = []): JSONContent[] {
  if (nod.type === 'bulletList') out.push(nod);
  for (const copil of nod.content ?? []) listele(copil, out);
  return out;
}

const semnul = (lista: JSONContent): string | undefined =>
  (lista.attrs as { listStyle?: string } | undefined)?.listStyle;

describe('semnul listei, ca în draftul fiecărui document', () => {
  it('oferta și Anexa 1 cer cerculețul GOL pe TOATE listele', () => {
    for (const tip of ['oferta', 'anexa_spec']) {
      const l = listele(arbore(tip));
      // Control pozitiv: căutarea chiar a găsit liste.
      expect(l.length, `${tip} n-are nicio listă`).toBeGreaterThan(0);
      for (const lista of l) {
        expect(semnul(lista), `${tip}: o listă a rămas cu bulina plină`).toBe('circle');
      }
    }
  });

  it('acordul GDPR ține bulina PLINĂ — semnul implicit', () => {
    const l = listele(arbore('gdpr'));
    expect(l.length).toBeGreaterThan(0);
    for (const lista of l) {
      expect(semnul(lista), 'acordul GDPR nu vrea cerculeț').toBeUndefined();
    }
  });

  it('cele două semne nu se amestecă: sunt scrise pe listă, nu global', () => {
    // Poarta anume: cine „repară global pe cerculețe goale" strică acordul GDPR,
    // și invers. Testul cade dacă vreodată cele două documente ajung la același
    // semn.
    const alOfertei = semnul(listele(arbore('oferta'))[0]);
    const alAcordului = semnul(listele(arbore('gdpr'))[0]);
    expect(alOfertei).not.toBe(alAcordului);
  });
});
