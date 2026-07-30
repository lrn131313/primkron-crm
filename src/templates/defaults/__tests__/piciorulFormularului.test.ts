import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES } from '@/templates/defaults';

/**
 * Piciorul formularului ITL 054 e o GRILĂ de casete, nu o coloană de paragrafe.
 *
 * # Ce se vedea pe hârtie
 *
 * La partener, sub semnături stau patru casete cu chenar, două câte două:
 * notele 1)–6) lângă blocul „Copie 1 – 4", iar dedesubt cartușul C al organului
 * fiscal lângă rubrica „Prenumele / Numele / Funcția / LS.". Sub ele, o casetă
 * lată cât foaia, cu nota 7). Noi le tipăream una sub alta, ca pe niște
 * paragrafe obișnuite — actul se lungea cu o jumătate de pagină și nu mai
 * semăna cu formularul de la ghișeu.
 *
 * # Cifrele, măsurate pe draftul tipărit
 *
 * Numărând coloanele de pixeli negri din PDF-ul draftului:
 *
 *     caseta din stânga   13,1 → 128,0 mm   (114,9 mm)
 *     golul dintre ele   128,0 → 133,3 mm   (  5,3 mm)
 *     caseta din dreapta 133,3 → 204,2 mm   ( 70,9 mm)
 *     caseta lată         13,5 → 203,6 mm   (190,1 mm)
 *
 * Adică 60 % / 3 % / 37 % din rând — de aici lățimile clasei `cartuse-jos`.
 *
 * # Capcana
 *
 * În draft, casetele astea PLUTESC peste pagină (`wp:anchor`), deci textul
 * curgător de dedesubt trece pe sub ele. Un „-" rătăcit din draft stătea ascuns
 * sub caseta „Copie 1 – 4"; la noi, fără casete, se tipărea la vedere, în
 * mijlocul foii. Trecerea la casete îl scoate.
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

const tabelele = (nod: JSONContent, clasa: string, out: JSONContent[] = []): JSONContent[] => {
  if (nod.type === 'table' && (nod.attrs as { class?: string })?.class === clasa) out.push(nod);
  for (const copil of nod.content ?? []) tabelele(copil, clasa, out);
  return out;
};

const textul = (nod: JSONContent): string =>
  nod.type === 'text' ? (nod.text ?? '') : (nod.content ?? []).map(textul).join('');

describe('piciorul formularului ITL 054', () => {
  const corp = arbore('cvc_national');

  it('are două rânduri de câte două casete, cu gol la mijloc', () => {
    const randuri = tabelele(corp, 'cartuse-jos');
    expect(randuri.length, 'două rânduri de casete').toBe(2);
    for (const rand of randuri) {
      const celule = rand.content?.[0]?.content ?? [];
      expect(celule.length, 'stânga · gol · dreapta').toBe(3);
      expect(textul(celule[1]).trim(), 'coloana din mijloc e doar aer').toBe('');
    }
  });

  it('pune fiecare bloc în caseta lui, ca în draft', () => {
    const [sus, jos] = tabelele(corp, 'cartuse-jos');
    const celule = (rand: JSONContent) => (rand.content?.[0]?.content ?? []).map(textul);

    const [notele, , copia] = celule(sus);
    expect(notele).toContain('REMTII - Registrul de evidență');
    expect(copia).toContain('Copie 1 – 4');
    expect(copia).toContain('Vânzător');

    const [cartusulC, , functionarul] = celule(jos);
    expect(cartusulC).toContain('Denumirea organului fiscal local');
    expect(cartusulC).toContain('Rol nr.');
    expect(functionarul).toContain('Prenumele');
    expect(functionarul).toContain('LS.');
  });

  it('ține nota 7) într-o casetă lată cât foaia', () => {
    // Două casete late: rama corpului de formular și nota 7) de sub ea.
    const late = tabelele(corp, 'cartus-lat');
    expect(late.length).toBe(2);
    expect(textul(late[0])).toMatch(/^\(1\)\s+PERSOANA CARE ÎNSTRĂINEAZĂ/);
    expect(textul(late[1])).toMatch(/^7\)\s+REMTII/);
  });

  it('ține tot corpul formularului în rama lui, până la semnături', () => {
    const rama = tabelele(corp, 'cartus-lat')[0];
    const inauntru = textul(rama);
    expect(inauntru).toContain('(2) PERSOANA CARE DOBÂNDEȘTE');
    expect(inauntru).toContain('(4) PREȚUL');
    expect(inauntru).toMatch(/Semnătura persoanei care dobândește …+$/);
    // Titlul rămâne AFARĂ: în draft plutește între casetele A și B.
    expect(inauntru).not.toContain('A UNUI MIJLOC DE TRANSPORT');
  });

  it('nu mai tipărește „-"-ul rătăcit din draft', () => {
    const randuri = (corp.content ?? []).map(textul).map((t) => t.trim());
    expect(randuri).not.toContain('-');
  });

  it('scrie aceleași lățimi pe hârtie și pe ecran', () => {
    for (const [nume, sursa] of [
      ['hârtia', HARTIA],
      ['ecranul', FOAIA],
    ] as const) {
      expect(sursa, `${nume}: lipsește golul de 3 % dintre casete`).toMatch(
        /cartuse-jos td:nth-child\(2\)[\s\S]{0,120}?width: 3%/
      );
      expect(sursa, `${nume}: lipsește caseta din dreapta, de 37 %`).toMatch(
        /cartuse-jos td:nth-child\(3\)[\s\S]{0,120}?width: 37%/
      );
      // Casetele late sunt, în draft, paragrafe cu chenar (`w:pBdr sz=4`),
      // deci linia lor e de 0,5 pt — mai subțire decât cele 0,75 pt ale
      // casetelor plutitoare.
      expect(sursa, `${nume}: lipsește chenarul casetei late`).toMatch(
        /cartus-lat td[\s\S]{0,160}?border: 0\.5pt solid #000/
      );
    }
  });
});
