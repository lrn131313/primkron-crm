import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { collectEmptyChips } from '@/components/contracts/document-editor/collectEmptyChips';
import { ETICHETA_EXEMPLU_DE_INLOCUIT, EXEMPLU_DE_INLOCUIT } from '@/lib/documentFieldMarkers';
import { anexaSpecTemplate } from '@/templates/defaults/anexaSpec';
import { specBlocks } from '@/templates/defaults/specBlocks';

/**
 * Lista de beneficii n-are sursă în CRM, deci șablonul seedează un rând-exemplu
 * pe care dealerul îl înlocuiește. Forma veche era „Lorem ipsum dolor sit
 * amet." și se tipărea ca atare: măsurat la 28 iulie 2026, o purtau 42 din 48
 * de anexe și 51 din 61 de oferte, iar TREI oferte o înghețaseră deja la
 * generare (`status=generated`), unde nu mai poate fi scoasă.
 *
 * A ajuns acolo fiindcă poarta de pre-generare intra doar pe nodurile
 * `contractVariable`, iar exemplul e text simplu. Deci reparația are două
 * jumătăți, iar testele de aici le țin pe amândouă: textul e o instrucțiune în
 * română, ȘI poarta îl vede.
 */

/** Textul concatenat al unui arbore Tiptap. */
function textul(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(textul).join(' ');
}

const arboreOferta: JSONContent = { type: 'doc', content: specBlocks() };

describe('rândul-exemplu de la beneficii', () => {
  it('nu mai e latinească pe niciunul dintre cele două documente', () => {
    for (const [nume, arbore] of [
      ['oferta', arboreOferta],
      ['anexa_spec', anexaSpecTemplate.body],
    ] as const) {
      expect(textul(arbore), nume).not.toMatch(/lorem ipsum/i);
    }
  });

  it('e aceeași instrucțiune pe ofertă și pe anexă', () => {
    // Anexa a divergat de ofertă în iunie și își compune corpul separat; două
    // literale ar fi început să se depărteze la prima editare a unuia.
    for (const [nume, arbore] of [
      ['oferta', arboreOferta],
      ['anexa_spec', anexaSpecTemplate.body],
    ] as const) {
      expect(textul(arbore), nume).toContain(EXEMPLU_DE_INLOCUIT);
    }
  });

  it('spune în română ce trebuie făcut, dacă totuși ajunge pe hârtie', () => {
    expect(EXEMPLU_DE_INLOCUIT).toMatch(/înlocuiește/i);
    expect(EXEMPLU_DE_INLOCUIT).toMatch(/beneficiile/i);
  });
});

describe('poarta de pre-generare vede exemplul', () => {
  /** Rezolver care nu lasă niciun chip gol — izolează exemplul. */
  const totCompletat = () => 'valoare';

  it('îl raportează pe amândouă documentele', () => {
    for (const [nume, arbore] of [
      ['oferta', arboreOferta],
      ['anexa_spec', anexaSpecTemplate.body],
    ] as const) {
      const raportate = collectEmptyChips(arbore, totCompletat);
      expect(raportate, nume).toContainEqual({
        sourceTable: 'document',
        sourceField: 'beneficii',
        label: ETICHETA_EXEMPLU_DE_INLOCUIT,
      });
    }
  });

  it('tace după ce dealerul l-a înlocuit', () => {
    // Contrapartea: o poartă care se plânge și după ce ai reparat devine
    // zgomot, iar zgomotul se apasă „Continuă" fără citit.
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

  it('raportează exemplul o singură dată, oricâte rânduri ar fi', () => {
    const dublat: JSONContent = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: EXEMPLU_DE_INLOCUIT }] },
        { type: 'paragraph', content: [{ type: 'text', text: EXEMPLU_DE_INLOCUIT }] },
      ],
    };
    expect(collectEmptyChips(dublat, totCompletat)).toHaveLength(1);
  });
});
