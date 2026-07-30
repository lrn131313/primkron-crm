import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '@/templates/defaults';

/**
 * Aceeași mașină se numește la fel pe ofertă și pe anexa ei.
 *
 * # Ce se vedea pe hârtie
 *
 * Oferta scria sub titlu „Tesla Model 3 Standard Range - RWD"; Anexa 1, care
 * merge la același client pentru aceeași mașină, scria doar „Tesla Model 3".
 * Versiunea lipsea — adică exact bucata care deosebește două mașini altfel
 * identice, și cea care justifică diferența de preț.
 *
 * # Ce spune draftul
 *
 * În draftul Anexei 1, rândul acela e o singură rubrică galbenă (un șir lung de
 * puncte), deci partenerul nu ne spune ce să punem în el. Dar rubrica-pereche
 * din draftul ofertei e completată „TESLA Model 3 Standard Range - RWD" — cu
 * versiune. Deci întrebarea nu e „ce cere draftul", ci „cele două acte ale
 * aceleiași vânzări spun același lucru?".
 */

const arbore = (tip: string): JSONContent => {
  const sablon = DEFAULT_TEMPLATES.find((t) => t.documentType === tip);
  if (!sablon) throw new Error(`n-am găsit șablonul ${tip}`);
  return sablon.body as JSONContent;
};

/** Câmpurile de mașină dintr-un document, în ordinea în care apar. */
const campuriDeMasina = (nod: JSONContent, out: string[] = []): string[] => {
  if (nod.type === 'contractVariable' && nod.attrs?.sourceTable === 'car') {
    out.push(String(nod.attrs.sourceField));
  }
  for (const copil of nod.content ?? []) campuriDeMasina(copil, out);
  return out;
};

describe('numele mașinii pe ofertă și pe Anexa 1', () => {
  const NUMELE = ['make', 'model', 'trim'];

  it('începe la fel pe amândouă: marcă, model, versiune', () => {
    for (const tip of ['oferta', 'anexa_spec']) {
      expect(campuriDeMasina(arbore(tip)).slice(0, 3), `pe ${tip}`).toEqual(NUMELE);
    }
  });

  it('nu uită versiunea pe anexă — ea deosebește două mașini altfel identice', () => {
    expect(campuriDeMasina(arbore('anexa_spec'))).toContain('trim');
  });
});
