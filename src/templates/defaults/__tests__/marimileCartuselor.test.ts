import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '@/templates/defaults';

/**
 * Cartușele formularului ITL 054 nu sunt scrise toate cu aceeași literă.
 *
 * # Ce se vedea pe hârtie
 *
 * La partener, în caseta organului fiscal, „CIF/Cod SIRIUTA" e vizibil mai mare
 * decât „Adresa" de sub el, iar nota 7) de la picior e mărunțiș. La noi ieșeau
 * toate la fel — 10pt, mărimea de bază a formularului. Nota 7), scrisă cu literă
 * de aproape două ori mai mare decât la partener, împingea formularul pe a doua
 * pagină.
 *
 * # Cifrele, măsurate în draft
 *
 * Citite din OOXML cu stilurile rezolvate (`docDefaults → w:pStyle → w:rPr`,
 * altfel rulele fără `w:sz` par de mărimea implicită și minte):
 *
 *     caseta A: „CIF/Cod SIRIUTA" 12pt · „REMTII¹⁾" 12pt · restul 9pt
 *     litera „A" 8pt · literele „B" și „C" 9pt
 *     „Model 2016 ITL 054" 9pt · „Anexa nr. 2" 10pt
 *     „(Se semnează doar pe copii)" 8pt · restul casetei „Copie 1 – 4" 10pt
 *     tot cartușul C 9pt · notele 1)–6) 6pt · nota 7) 6pt
 *
 * # De ce contează
 *
 * Un formular de ghișeu se compară cu ochiul, rând cu rând, de către
 * funcționarul care-l primește. Mărimile astea sunt tiparul lui.
 */

const arbore = (tip: string): JSONContent => {
  const sablon = DEFAULT_TEMPLATES.find((t) => t.documentType === tip);
  if (!sablon) throw new Error(`n-am găsit șablonul ${tip}`);
  return sablon.body as JSONContent;
};

const textul = (nod: JSONContent): string =>
  nod.type === 'text' ? (nod.text ?? '') : (nod.content ?? []).map(textul).join('');

/** Toate paragrafele documentului, oriunde ar sta — și în celule de tabel. */
const paragrafele = (nod: JSONContent, out: JSONContent[] = []): JSONContent[] => {
  if (nod.type === 'paragraph') out.push(nod);
  for (const copil of nod.content ?? []) paragrafele(copil, out);
  return out;
};

describe('mărimile cartușelor ITL 054', () => {
  const toate = paragrafele(arbore('cvc_national'));

  /**
   * Mărimile TUTUROR rândurilor cu textul cerut.
   *
   * `undefined` = fără abatere, adică 10pt din rețeta paginii. Unele rânduri
   * apar de două ori („Prenumele" e și în caseta B, și în caseta
   * funcționarului), de-aia se cere lista întreagă: dacă unul dintre ele scapă
   * nemarcat, se vede aici.
   */
  const marimile = (exact: string): Array<number | undefined> => {
    const gasite = toate.filter((par) => textul(par).trim() === exact);
    if (gasite.length === 0) throw new Error(`n-am găsit rândul „${exact}"`);
    return gasite.map((par) => (par.attrs as { fontSize?: number })?.fontSize);
  };

  const MASURATE: ReadonlyArray<readonly [string, Array<number | undefined>]> = [
    ['A', [8]],
    ['CIF/Cod SIRIUTA', [12]],
    // „Adresa" e și în caseta A, și în cartușul C — 9pt în amândouă.
    ['Adresa', [9, 9]],
    ['Tel/fax.e-mail', [9]],
    ['REMTII1)', [12]],
    ['Nr. ............................/.....................2016', [9]],
    ['Rol nr.: ..........................................', [9]],
    ['□ Original             □ Copie', [9]],
    ['B', [9]],
    ['Model 2016 ITL 054', [9]],
    ['(Se semnează doar pe copii)', [8]],
    ['C     Denumirea organului fiscal local', [9]],
    ['CIF/Cod SIRUTA', [9]],
    // 10pt e mărimea de BAZĂ a formularului: se lasă nescrisă, ca să vină din
    // rețeta paginii. `undefined` aici înseamnă „nicio abatere", nu „uitat".
    ['Anexa nr. 2', [undefined]],
    ['Semnătură', [undefined]],
    ['Prenumele …………………...', [undefined, undefined]],
    ['LS.', [undefined, undefined]],
  ];

  for (const [exact, pt] of MASURATE) {
    it(`„${exact.slice(0, 34)}" se scrie cu ${pt.map((x) => x ?? 10).join('/')}pt`, () => {
      expect(marimile(exact)).toEqual(pt);
    });
  }

  it('nota 7) e mărunțiș de 6pt — altfel curge pe a doua pagină', () => {
    const nota = toate.filter((par) => textul(par).startsWith('7)  REMTII'));
    expect(nota.length).toBe(1);
    expect((nota[0].attrs as { fontSize?: number })?.fontSize).toBe(6);
  });
});
