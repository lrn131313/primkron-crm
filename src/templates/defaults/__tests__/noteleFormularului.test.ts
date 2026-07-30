import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '@/templates/defaults';

/**
 * Notele 1)–6) ale formularului ITL 054 sunt o listă numerotată adevărată.
 *
 * # Ce se vedea
 *
 * Numărul era scris de mână în text („1) REMTII - …"), deci rândurile care se
 * rupeau începeau sub NUMĂR, nu sub text — pe un formular de ghișeu, unde nota 2
 * are trei rânduri, se citea ca o înșiruire fără cap.
 *
 * # Cifrele, măsurate în draft
 *
 * Lista `numId=7`: `numFmt=decimal`, semnul `%1)` — cifră cu PARANTEZĂ. Pe
 * paragrafe, tiparul e rescris: text la 0,25 cm, agățare 0,385 cm, adică prima
 * linie iese în afară. Rulele sunt `sz=12` = 6pt, toate îngroșate, și fără
 * `w:jc` — deci aliniate la stânga, nu justificate.
 *
 * # Două capcane măsurate pe hârtie
 *
 * 1. **Mărimea trebuie să stea pe LISTĂ, nu pe paragraful dinăuntru.** Semnul
 *    „1)" îl desenează browserul din litera rândului de listă; cu 6pt doar pe
 *    paragraf, numărul ieșea la 10pt deasupra unui text de 6pt.
 * 2. **`list-style-position: inside` cu text-indent negativ NU merge**, deși e
 *    exact modelul din Word: rândul de listă are înăuntru un paragraf (un bloc),
 *    iar semnul primește atunci un rând numai al lui — cele șase note ieșeau pe
 *    douăsprezece rânduri. Retragerea o dă doar umplutura listei, cu semnul
 *    lăsat în afara ei.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (relativ: string) => readFileSync(path.join(RADACINA, relativ), 'utf-8');
const HARTIA = citeste('api/_pdf/utils/template-engine.ts');
const FOAIA = citeste('src/index.css');

const arbore = (tip: string): JSONContent => {
  const sablon = DEFAULT_TEMPLATES.find((t) => t.documentType === tip);
  if (!sablon) throw new Error(`n-am găsit șablonul ${tip}`);
  return sablon.body as JSONContent;
};

function listeleNumerotate(nod: JSONContent, out: JSONContent[] = []): JSONContent[] {
  if (nod.type === 'orderedList') out.push(nod);
  for (const copil of nod.content ?? []) listeleNumerotate(copil, out);
  return out;
}

const textul = (nod: JSONContent): string =>
  nod.type === 'text' ? (nod.text ?? '') : (nod.content ?? []).map(textul).join('');

describe('notele formularului ITL 054', () => {
  it('sunt o singură listă cu cifre în paranteză, de șase rânduri', () => {
    const liste = listeleNumerotate(arbore('cvc_national'));
    expect(liste.length, 'formularul are exact o listă numerotată').toBe(1);
    const lista = liste[0];
    expect((lista.attrs as { type?: string }).type).toBe('1');
    expect(lista.content?.length).toBe(6);
  });

  it('mărimea de 6pt stă pe LISTĂ, ca s-o ia și semnul „1)"', () => {
    const lista = listeleNumerotate(arbore('cvc_national'))[0];
    expect((lista.attrs as { fontSize?: number }).fontSize).toBe(6);
  });

  it('numărul NU mai e scris în text — altfel s-ar tipări „1) 1) REMTII"', () => {
    const lista = listeleNumerotate(arbore('cvc_national'))[0];
    for (const rand of lista.content ?? []) {
      expect(textul(rand)).not.toMatch(/^\s*\d\)/);
    }
    // Control pozitiv: prima notă e chiar cea despre REMTII.
    expect(textul((lista.content ?? [])[0])).toContain('REMTII');
  });

  it('paranteza și agățarea sunt scrise la fel pe hârtie și pe ecran', () => {
    for (const [nume, sursa] of [
      ['hârtia', HARTIA],
      ['ecranul', FOAIA],
    ] as const) {
      expect(sursa, `${nume}: lipsește semnul cu paranteză`).toMatch(
        /ol\[type=['"]1['"]\][\s\S]{0,200}?content: counter\(list-item\) ['"]\) ['"]/
      );
      expect(sursa, `${nume}: lipsește agățarea de 0,385 cm`).toMatch(
        /ol\[type=['"]1['"]\][\s\S]{0,120}?padding-left: 0\.385cm/
      );
    }
    // Și NICIUNA nu are voie să pună semnul în rândul de text: măsurat pe
    // hârtie, așa cele șase note ies pe douăsprezece rânduri.
    expect(HARTIA).not.toMatch(/ol\[type="1"\][\s\S]{0,120}?list-style-position: inside/);
    expect(FOAIA).not.toMatch(/ol\[type='1'\][\s\S]{0,120}?list-style-position: inside/);
  });
});
