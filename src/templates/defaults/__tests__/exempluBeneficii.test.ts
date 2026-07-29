import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { collectEmptyChips } from '@/components/contracts/document-editor/collectEmptyChips';
import {
  ETICHETA_BENEFICII,
  ETICHETA_EXEMPLU_DE_INLOCUIT,
  EXEMPLU_DE_INLOCUIT,
} from '@/lib/documentFieldMarkers';
import { anexaSpecTemplate } from '@/templates/defaults/anexaSpec';
import { specBlocks } from '@/templates/defaults/specBlocks';

/**
 * „Pachet Beneficii incluse în preț" — rubrica de pe ofertă și de pe Anexa 1.
 *
 * # Cele trei vârste ale ei
 *
 * 1. „Lorem ipsum dolor sit amet." — latinească, tipărită ca atare. Măsurat pe
 *    28 iulie 2026: o purtau 42 din 48 de anexe și 51 din 61 de oferte, iar
 *    TREI oferte o înghețaseră deja la generare, unde nu mai poate fi scoasă.
 * 2. Un rând-exemplu în română, scris de aplicație, plus un caz special în
 *    poarta de pre-generare care îl căuta ca text simplu.
 * 3. **Un CHIP** (29 iulie 2026, decizie utilizator: „putem pune un chip gol cu
 *    placeholder care sa zica ce trebuie enumerat acolo"). Cât timp rubrica e
 *    goală, chip-ul se tipărește ca „[etichetă]" — se vede din prima că e o
 *    rubrică negolită, nu o frază a dealerului. Sursa e coloana
 *    `contracts.offer_benefits`, care exista de la început și n-o citea nimeni.
 *
 * # De ce vechiul text NU se șterge din cod
 *
 * Ciornele create ÎNAINTE de 29 iulie au vechiul rând salvat în `body_json`.
 * Poarta de pre-generare trebuie să-l vadă în continuare, altfel exact acele
 * ciorne l-ar tipări în tăcere. Constanta rămâne, folosită doar de poartă.
 */

/** Textul concatenat al unui arbore Tiptap. */
function textul(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(textul).join(' ');
}

/** Toate chip-urile din arbore, ca „tabel.câmp". */
function chipuri(node: JSONContent, adunate: string[] = []): string[] {
  if (node.type === 'contractVariable') {
    const a = node.attrs ?? {};
    adunate.push(`${a.sourceTable}.${a.sourceField}`);
  }
  for (const copil of node.content ?? []) chipuri(copil, adunate);
  return adunate;
}

/** Etichetele chip-urilor de beneficii dintr-un arbore. */
function eticheteBeneficii(node: JSONContent, adunate: string[] = []): string[] {
  if (node.type === 'contractVariable' && node.attrs?.sourceField === 'offer_benefits') {
    adunate.push(String(node.attrs?.label));
  }
  for (const copil of node.content ?? []) eticheteBeneficii(copil, adunate);
  return adunate;
}

const arboreOferta: JSONContent = { type: 'doc', content: specBlocks() };
const DOCUMENTE: readonly (readonly [string, JSONContent])[] = [
  ['oferta', arboreOferta],
  ['anexa_spec', anexaSpecTemplate.body as JSONContent],
];

describe('rubrica de beneficii e un câmp, nu un text scris de noi', () => {
  it('e chip pe amândouă documentele', () => {
    for (const [nume, arbore] of DOCUMENTE) {
      expect(chipuri(arbore), nume).toContain('contract.offer_benefits');
    }
  });

  it('nu mai tipărește nicio propoziție inventată de aplicație', () => {
    for (const [nume, arbore] of DOCUMENTE) {
      const t = textul(arbore);
      expect(t, nume).not.toMatch(/lorem ipsum/i);
      expect(t, nume).not.toContain(EXEMPLU_DE_INLOCUIT);
    }
  });

  it('eticheta spune ce se enumeră acolo — ea e ce se tipărește cât timp e goală', () => {
    // Un chip nerezolvat se redă ca „[etichetă]" (`VariableChip.tsx:35`), deci
    // textul ăsta ajunge pe hârtia agentului. Trebuie să fie o instrucțiune,
    // nu un titlu.
    expect(ETICHETA_BENEFICII).toMatch(/beneficii/i);
    expect(ETICHETA_BENEFICII).toMatch(/enumer/i);
  });

  it('e aceeași etichetă pe ofertă și pe anexă', () => {
    // Anexa a divergat de ofertă în iunie și își compune corpul separat; două
    // literale ar fi început să se depărteze la prima editare a unuia.
    for (const [nume, arbore] of DOCUMENTE) {
      expect(eticheteBeneficii(arbore), nume).toEqual([ETICHETA_BENEFICII]);
    }
  });
});

describe('poarta de pre-generare', () => {
  /** Rezolver care nu lasă niciun chip gol — izolează rubrica testată. */
  const totCompletat = () => 'valoare';
  /** Rezolver care nu știe nimic — toate chip-urile ies goale. */
  const nimicCompletat = () => null;

  it('semnalează rubrica goală, ca orice alt chip — fără caz special', () => {
    for (const [nume, arbore] of DOCUMENTE) {
      const raportate = collectEmptyChips(arbore, nimicCompletat);
      expect(
        raportate.some((r) => r.sourceField === 'offer_benefits'),
        nume
      ).toBe(true);
    }
  });

  it('tace când beneficiile există', () => {
    // Contrapartea: o poartă care se plânge și după ce ai completat devine
    // zgomot, iar zgomotul se apasă „Continuă" fără citit.
    for (const [nume, arbore] of DOCUMENTE) {
      const raportate = collectEmptyChips(arbore, totCompletat);
      expect(
        raportate.some((r) => r.sourceField === 'offer_benefits'),
        nume
      ).toBe(false);
    }
  });

  it('vede și vechiul rând-exemplu, din ciornele de dinainte de 29 iulie', () => {
    // Documentele salvate atunci au textul în `body_json`. Dacă poarta ar uita
    // de el, exact acele ciorne l-ar tipări în tăcere. O singură dată,
    // oricâte rânduri ar fi.
    const ciornaVeche: JSONContent = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: EXEMPLU_DE_INLOCUIT }] },
        { type: 'paragraph', content: [{ type: 'text', text: EXEMPLU_DE_INLOCUIT }] },
      ],
    };
    expect(collectEmptyChips(ciornaVeche, totCompletat)).toEqual([
      {
        sourceTable: 'document',
        sourceField: 'beneficii',
        label: ETICHETA_EXEMPLU_DE_INLOCUIT,
      },
    ]);
  });

  it('tace pe o ciornă veche în care dealerul a înlocuit exemplul', () => {
    const completat: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: '12 luni garanție;' }] },
              ],
            },
          ],
        },
      ],
    };
    expect(collectEmptyChips(completat, totCompletat)).toEqual([]);
  });
});
