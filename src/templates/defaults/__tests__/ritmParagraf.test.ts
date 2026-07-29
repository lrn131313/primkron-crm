import { generateHTML, generateJSON } from '@tiptap/html';
import { describe, expect, it } from 'vitest';
import { buildEditorExtensions } from '@/components/contracts/document-editor/editorExtensions';
import { ijp, indent, jp, p, ritm, text } from '../builders';

/**
 * Ritmul scris pe un paragraf chiar ajunge pe hârtie — și numai unde e cerut.
 *
 * # Ce se apără
 *
 * Rețeta de bază a paginii (10pt după fiecare paragraf, interlinie 1,15) e
 * doar punctul de plecare. Fiecare draft și-o rupe: acordul GDPR de ȘASE ori,
 * formularul național o șterge de tot pe 97 din 101 paragrafe.
 *
 * Două feluri de greșeală tăcută sunt posibile aici, și amândouă sunt testate:
 *
 * 1. **Se scrie unde nu trebuie.** Dacă un paragraf obișnuit ar primi atribute,
 *    fiecare document deja salvat s-ar schimba la următoarea deschidere.
 * 2. **Zero se pierde.** `dupa: 0` înseamnă „șterge spațiul", nu „lasă cum e".
 *    Scris cu `if (valoare)`, zero ar fi fost tăcut ignorat — exact acolo unde
 *    formularul național are nevoie de el, pe aproape toată foaia.
 */

const html = (body: Record<string, unknown>) =>
  generateHTML({ type: 'doc', content: [body] }, buildEditorExtensions());

describe('ritmul unui paragraf', () => {
  it('scrie spațiul de deasupra și de dedesubt în puncte', () => {
    const iesire = html(ritm({ inainte: 9, dupa: 9 }, p(text('Capitolul I'))));
    expect(iesire).toContain('margin-top: 9pt');
    expect(iesire).toContain('margin-bottom: 9pt');
  });

  it('scrie interlinia ca multiplu', () => {
    expect(html(ritm({ interlinie: 1 }, p(text('rând strâns'))))).toContain('line-height: 1');
  });

  it('scrie retragerea întregului paragraf în centimetri', () => {
    expect(html(ritm({ stanga: 0.25 }, p(text('nota 1)'))))).toContain('margin-left: 0.25cm');
  });

  it('păstrează zeroul, care ȘTERGE spațiul de bază', () => {
    // 97 din cele 101 de paragrafe ale formularului național n-au niciun
    // spațiu. Fără zero scris explicit ar moșteni cele 10pt ale rețetei de
    // bază și formularul n-ar mai încăpea pe o foaie.
    const iesire = html(ritm({ dupa: 0, inainte: 0 }, p(text('Subscrisa'))));
    expect(iesire).toContain('margin-bottom: 0pt');
    expect(iesire).toContain('margin-top: 0pt');
  });

  it('un paragraf fără ritm scris nu primește niciun stil', () => {
    // Altfel fiecare document deja salvat s-ar schimba la redeschidere.
    expect(html(p(text('paragraf obișnuit')))).not.toContain('style=');
  });

  it('se compune cu alinierea și cu aliniatul, într-un singur stil', () => {
    const iesire = html(ritm({ dupa: 0, interlinie: 1 }, ijp(text('Prezentul contract'))));
    const stiluri = iesire.match(/style="([^"]*)"/g) ?? [];
    expect(stiluri).toHaveLength(1);
    expect(stiluri[0]).toContain('text-align: justify');
    expect(stiluri[0]).toContain('text-indent: 1.27cm');
    expect(stiluri[0]).toContain('margin-bottom: 0pt');
    expect(stiluri[0]).toContain('line-height: 1');
  });
});

describe('aliniatul cu valoare', () => {
  it('fără valoare rămâne 1,27 cm, ca până acum', () => {
    expect(html(indent(jp(text('x'))))).toContain('text-indent: 1.27cm');
  });

  it('cu valoare scrie exact cât i s-a cerut', () => {
    // Procesul-verbal al partenerului retrage cu 0,635 cm, exact jumătate.
    expect(html(indent(jp(text('x')), '0.635cm'))).toContain('text-indent: 0.635cm');
  });

  it('citește înapoi valoarea, nu doar prezența ei', () => {
    // Dacă citirea ar întoarce `true`, un paragraf retras cu 0,635 cm ar sări
    // la 1,27 cm de la sine, la prima salvare făcută de agent în editor.
    const inapoi = generateJSON(
      '<p style="text-indent: 0.635cm">x</p>',
      buildEditorExtensions()
    ) as { content: Array<{ attrs: Record<string, unknown> }> };
    expect(inapoi.content[0].attrs.firstLineIndent).toBe('0.635cm');
  });
});
