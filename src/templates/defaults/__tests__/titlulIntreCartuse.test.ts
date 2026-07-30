import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '@/templates/defaults';

/**
 * Titlul formularului ITL 054 stă ÎNTRE casetele A și B, nu sub ele.
 *
 * # Ce se vedea pe hârtie
 *
 * Formularul umplut curgea pe pagina a doua. Cele trei rânduri de titlu, la
 * 14pt, ocupau vreo 17 mm sub casete — exact cât lipsea. La partener nu costă
 * nimic: titlul stă în golul dintre casete, care oricum e aer.
 *
 * # Cifrele, măsurate pe draftul tipărit
 *
 *     caseta A se termină la  69,8 mm
 *     caseta B începe la     150,8 mm   ⇒ golul are 81,0 mm
 *     cel mai lat rând de titlu („A UNUI MIJLOC DE TRANSPORT")  77,8 mm
 *
 * De aici cele două lucruri pe care le păzește testul ăsta:
 *
 * 1. titlul e în celula din mijloc a cartușelor, nu în curgerea documentului;
 * 2. celula aia nu poate scădea sub ~43 % din rând — la 41 % (75,9 mm)
 *    „A UNUI MIJLOC DE TRANSPORT" se rupea în două rânduri.
 *
 * Tot de-aia rândurile de titlu nu mai încep cu spații: în draft ele făceau
 * centrarea cu mâna, dar foaia noastră le păstrează (`pre-wrap`) și împingeau
 * titlul peste lățimea golului.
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

const textul = (nod: JSONContent): string =>
  nod.type === 'text' ? (nod.text ?? '') : (nod.content ?? []).map(textul).join('');

const cartusele = (nod: JSONContent): JSONContent | undefined => {
  if (nod.type === 'table' && (nod.attrs as { class?: string })?.class === 'cartuse') return nod;
  for (const copil of nod.content ?? []) {
    const gasit = cartusele(copil);
    if (gasit) return gasit;
  }
  return undefined;
};

describe('titlul formularului ITL 054', () => {
  const corp = arbore('cvc_national');
  const rand = cartusele(corp)?.content?.[0];
  const celule = rand?.content ?? [];

  it('stă în celula din mijloc, între caseta A și caseta B', () => {
    expect(celule.length).toBe(3);
    expect(textul(celule[0])).toContain('CIF/Cod SIRIUTA');
    expect(textul(celule[2])).toContain('Vânzătorul nu are debite');
    expect(textul(celule[1])).toBe('CONTRACT DEÎNSTRĂINARE - DOBÂNDIREA UNUI MIJLOC DE TRANSPORT');
  });

  it('nu mai curge sub casete — altfel formularul umplut trece pe pagina a doua', () => {
    // Doar nodurile de la rădăcină care NU sunt tabele: dacă titlul e acolo,
    // înseamnă că a rămas paragraf în curgerea documentului.
    const curgere = (corp.content ?? [])
      .filter((nod) => nod.type !== 'table')
      .map(textul)
      .join(' ');
    expect(curgere).not.toContain('A UNUI MIJLOC DE TRANSPORT');
  });

  it('are toate cele trei rânduri la 14pt', () => {
    for (const par of celule[1].content ?? []) {
      expect((par.attrs as { fontSize?: number }).fontSize).toBe(14);
    }
  });

  it('nu mai începe rândurile cu spații de centrare făcută cu mâna', () => {
    for (const par of celule[1].content ?? []) {
      expect(textul(par)).toBe(textul(par).trimStart());
    }
  });

  it('lasă golului dintre casete cel puțin lățimea celui mai lat rând', () => {
    for (const [nume, sursa] of [
      ['hârtia', HARTIA],
      ['ecranul', FOAIA],
    ] as const) {
      const potrivire = sursa.match(/cartuse td:nth-child\(2\)[\s\S]{0,160}?width: (\d+)%/);
      expect(potrivire, `${nume}: nu găsesc lățimea coloanei din mijloc`).not.toBeNull();
      // 77,8 mm de titlu din 185 mm de coloană = 42,1 %.
      expect(
        Number(potrivire?.[1]),
        `${nume}: golul e prea îngust pentru titlu`
      ).toBeGreaterThanOrEqual(43);
    }
  });
});
