import { describe, expect, it } from 'vitest';
import { renderBodyHtmlDocument } from '../template-engine.js';

/**
 * Cartușele formularului ITL 054 — cine are chenar și cine nu.
 *
 * În draftul partenerului, cele treisprezece casete plutitoare au fiecare o
 * linie de 0,75 pt (`w=9525` în OOXML). Dar una singură are linia **ALBĂ**
 * (`srgbClr val="FFFFFF"`): „Anexa nr. 2". Pe hârtie albă, o linie albă nu se
 * vede — deci caseta aceea e, practic, fără chenar.
 *
 * Măsurat cu `scripts/fidelitate/masoara-cutiile.py` + culoarea liniei citită
 * din `a:ln`. Fără verificarea culorii, toate treisprezece par „cu chenar", iar
 * noi îi desenasem lui „Anexa nr. 2" un chenar negru care în draft nu există.
 *
 * Perechea din editor/previzualizare e în `src/index.css`.
 */
describe('renderBodyHtmlDocument — chenarele cartușelor ITL 054', () => {
  const html = renderBodyHtmlDocument('<p>corp</p>');

  it('„Model 2016 ITL 054" păstrează chenarul negru', () => {
    expect(html).toContain(
      'body table.cartuse-antet td:nth-child(2) { width: 20%; border: 0.75pt solid #000; padding: 1mm 1.5mm; }'
    );
  });

  it('„Anexa nr. 2" rămâne fără chenar (în draft linia lui e albă)', () => {
    expect(html).toContain(
      'body table.cartuse-antet td:nth-child(4) { width: 14%; padding: 1mm 1.5mm; }'
    );
  });
});
