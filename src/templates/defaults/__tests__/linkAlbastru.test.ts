import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '@/templates/defaults';

/**
 * Adresa de internet din acordul GDPR: albastră și subliniată, ca în draft.
 *
 * # Ce se vedea
 *
 * Pe hârtia noastră, „www.hardtech.ro" ieșea negru ca restul textului. În draft
 * e albastru #0000FF și subliniat.
 *
 * # De ce măsurătoarea l-a ratat de două ori
 *
 * Rula din draft nu-și scrie nicio culoare: o ia din stilul de caracter
 * `Hyperlink`, definit în `word/styles.xml` cu `color=0000FF` + `u=single`. O
 * căutare care se uită doar la `w:rPr/w:color` raportează „zero rule albastre".
 * Al treilea caz în aceeași zi în care stratul de stiluri păcălește o citire —
 * ca la ritmul acordului și la semnul listei.
 *
 * # De ce se poate pune pe chip
 *
 * Adresa e o valoare adusă din datele dealerului, deci un chip. Foaia tipărită
 * scrie `color: inherit !important` pe chip-uri, așa că albastrul ambalajului
 * ajunge la text; sublinierea se moștenește oricum. Testul apără ȘI regula asta
 * din foaie: fără `color: inherit`, chip-ul ar rămâne negru și nimeni n-ar
 * observa, fiindcă în editor chip-urile sunt oricum galbene.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const HARTIA = readFileSync(path.join(RADACINA, 'api/_pdf/utils/template-engine.ts'), 'utf-8');

const arbore = (tip: string): JSONContent => {
  const sablon = DEFAULT_TEMPLATES.find((t) => t.documentType === tip);
  if (!sablon) throw new Error(`n-am găsit șablonul ${tip}`);
  return sablon.body as JSONContent;
};

/** Primul chip cu câmpul cerut, oriunde în arbore. */
function chipul(nod: JSONContent, camp: string): JSONContent | undefined {
  if (
    nod.type === 'contractVariable' &&
    (nod.attrs as { sourceField?: string })?.sourceField === camp
  ) {
    return nod;
  }
  for (const copil of nod.content ?? []) {
    const gasit = chipul(copil, camp);
    if (gasit) return gasit;
  }
  return undefined;
}

describe('adresa de internet e albastră și subliniată', () => {
  it('chip-ul Website poartă sublinierea și albastrul #0000FF', () => {
    const c = chipul(arbore('gdpr'), 'website');
    expect(c, 'n-am găsit chip-ul de website în acordul GDPR').toBeDefined();
    const semne = (c as JSONContent).marks ?? [];
    expect(semne.some((m) => m.type === 'underline')).toBe(true);
    const stil = semne.find((m) => m.type === 'textStyle');
    expect((stil?.attrs as { color?: string } | undefined)?.color).toBe('#0000FF');
  });

  it('celelalte chip-uri din blocul de contact rămân la culoarea textului', () => {
    // Poarta anume: albastrul e al adresei de internet, nu al blocului. Dacă
    // ajunge pe telefon sau pe e-mail, actul iese cu trei rânduri colorate.
    for (const camp of ['phone', 'email', 'full_address', 'company_name']) {
      const c = chipul(arbore('gdpr'), camp);
      const semne = (c as JSONContent).marks ?? [];
      expect(semne.length, `chip-ul ${camp} n-are voie cu semne de stil`).toBe(0);
    }
  });

  it('foaia tipărită lasă culoarea ambalajului să ajungă la chip', () => {
    expect(HARTIA).toMatch(/\[data-contract-variable\][\s\S]{0,400}?color: inherit !important/);
  });
});
