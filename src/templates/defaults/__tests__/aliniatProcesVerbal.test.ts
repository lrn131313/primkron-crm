import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '@/templates/defaults';

/**
 * Procesul-verbal își retrage cele trei rânduri de final cu 0,635 cm.
 *
 * # Ce se vedea
 *
 * Rândurile „Clientul preia bunul…", „*Observații: …" și „Predarea s-a efectuat
 * azi…" începeau lipite de marginea din stânga. În draft sunt retrase.
 *
 * # Cifra, măsurată
 *
 * `w:ind w:firstLine="360"` twips = **0,635 cm**, pe patru paragrafe ale
 * draftului (cele trei de mai sus, plus rândul gol dintre primele două). E
 * jumătate din aliniatul contractului cadru (`720` twips = 1,27 cm) — de aceea
 * unealta primește valoarea ca argument și nu o are bătută în cuie.
 *
 * Unealta exista deja, de la contractul cadru; ce lipsea era s-o folosească
 * cineva aici.
 */

const arbore = (tip: string): JSONContent => {
  const sablon = DEFAULT_TEMPLATES.find((t) => t.documentType === tip);
  if (!sablon) throw new Error(`n-am găsit șablonul ${tip}`);
  return sablon.body as JSONContent;
};

/** Aliniatele scrise în arbore: valoarea fiecăruia, în ordine. */
function aliniatele(nod: JSONContent, out: unknown[] = []): unknown[] {
  const val = (nod.attrs as { firstLineIndent?: unknown } | undefined)?.firstLineIndent;
  if (val !== undefined && val !== false && val !== null) out.push(val);
  for (const copil of nod.content ?? []) aliniatele(copil, out);
  return out;
}

/** Textul unui paragraf, lipit din bucățile lui. */
function textul(nod: JSONContent): string {
  if (nod.type === 'text') return nod.text ?? '';
  return (nod.content ?? []).map(textul).join('');
}

describe('aliniatul procesului-verbal', () => {
  it('are exact trei paragrafe retrase, toate cu 0,635 cm', () => {
    const gasite = aliniatele(arbore('pvr'));
    expect(gasite).toEqual(['0.635cm', '0.635cm', '0.635cm']);
  });

  it('sunt chiar rândurile din draft, nu altele', () => {
    const retrase: string[] = [];
    const strabate = (n: JSONContent) => {
      const val = (n.attrs as { firstLineIndent?: unknown } | undefined)?.firstLineIndent;
      if (val === '0.635cm') retrase.push(textul(n).slice(0, 24));
      for (const c of n.content ?? []) strabate(c);
    };
    strabate(arbore('pvr'));
    expect(retrase[0]).toContain('Clientul preia bunul');
    expect(retrase[1]).toContain('*Observații');
    expect(retrase[2]).toContain('Predarea s-a efectuat');
  });

  it('nu folosește aliniatul de 1,27 cm al contractului cadru', () => {
    // `true` însemna „aliniatul obișnuit, 1,27 cm" — dublu față de cât cere
    // draftul procesului-verbal.
    expect(aliniatele(arbore('pvr'))).not.toContain(true);
    // Control pozitiv: contractul cadru ÎL folosește, deci căutarea funcționează.
    expect(aliniatele(arbore('cvc_cadru'))).toContain(true);
  });
});
