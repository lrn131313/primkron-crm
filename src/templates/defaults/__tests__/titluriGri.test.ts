import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '@/templates/defaults';

/**
 * Titlurile Anexei 1 și ale ofertei sunt GRI (#404040) în drafturile partenerului.
 *
 * # Ce se vedea
 *
 * Titlul ofertei ieșea negru. Pe hârtie, actul nostru arăta mai dur, mai
 * contrastant decât al lui — Anexa 1 primise griul, oferta fusese sărită.
 *
 * # Cifrele, măsurate rulă cu rulă în OOXML
 *
 * | draft | rula 1 a titlului | rula 2 |
 * |---|---|---|
 * | Ofertă [p000] | `404040` + îngroșat — „Oferta Autoturism Rulat" | `EE0000` — numele mașinii |
 * | Anexa 1 [p000] | `404040` — „ANEXA 1 – Contract: " | `EE0000` — liniile punctate |
 *
 * Roșul `EE0000` NU e stil: e felul în care partenerul și-a însemnat câmpurile
 * de completat, iar locurile alea sunt chip-uri la noi. De aceea griul se pune
 * DOAR pe literal — exact ca în titlul Anexei 1, unde numărul și data
 * contractului rămân la culoarea implicită.
 */

/** Toate nodurile de text dintr-un arbore, cu semnele lor. */
function bucatiDeText(nod: JSONContent, out: JSONContent[] = []): JSONContent[] {
  if (nod.type === 'text') out.push(nod);
  for (const copil of nod.content ?? []) bucatiDeText(copil, out);
  return out;
}

/** Culoarea scrisă pe o bucată de text, dacă are una. */
function culoarea(bucata: JSONContent): string | undefined {
  const semn = bucata.marks?.find((m) => m.type === 'textStyle');
  return (semn?.attrs as { color?: string } | undefined)?.color;
}

const arbore = (tip: string): JSONContent => {
  const sablon = DEFAULT_TEMPLATES.find((t) => t.documentType === tip);
  if (!sablon) throw new Error(`n-am gasit sablonul ${tip}`);
  return sablon.body as JSONContent;
};

describe('titlurile gri, ca în drafturi', () => {
  it('titlul ofertei e gri ȘI îngroșat', () => {
    const bucata = bucatiDeText(arbore('oferta')).find((b) =>
      b.text?.includes('Ofertă Autoturism Rulat')
    );
    expect(bucata, 'n-am gasit titlul ofertei').toBeDefined();
    expect(culoarea(bucata as JSONContent)).toBe('#404040');
    expect((bucata as JSONContent).marks?.some((m) => m.type === 'bold')).toBe(true);
  });

  it('titlul Anexei 1 e gri (dar NU îngroșat — draftul nu-l îngroașă)', () => {
    const bucati = bucatiDeText(arbore('anexa_spec'));
    const primul = bucati.find((b) => b.text?.includes('ANEXA 1'));
    const alDoilea = bucati.find((b) => b.text?.includes('Specificație Autoturism'));
    expect(culoarea(primul as JSONContent)).toBe('#404040');
    expect(culoarea(alDoilea as JSONContent)).toBe('#404040');
    expect((primul as JSONContent).marks?.some((m) => m.type === 'bold')).toBeFalsy();
  });

  it('griul stă pe LITERAL, nu pe chip-uri', () => {
    // Chip-urile sunt câmpuri (roșii în draft = de completat). Dacă cineva
    // colorează și chip-ul, numele mașinii din titlu ar ieși gri pe hârtie, iar
    // în draft el nu are culoarea titlului — are marcajul de câmp.
    for (const tip of ['oferta', 'anexa_spec']) {
      const chipuri: JSONContent[] = [];
      const strabate = (n: JSONContent) => {
        if (n.type === 'contractVariable') chipuri.push(n);
        for (const c of n.content ?? []) strabate(c);
      };
      strabate(arbore(tip));
      expect(chipuri.length, tip).toBeGreaterThan(0);
      for (const c of chipuri) {
        expect(
          c.attrs?.color,
          `${tip}: chip-ul ${c.attrs?.label} n-are voie colorat`
        ).toBeUndefined();
      }
    }
  });
});
