import type { JSONContent } from '@tiptap/react';
import { describe, expect, it } from 'vitest';
import { cvcCadruTemplate } from '@/templates/defaults/cvcCadru';
import { collectFixedRates } from '../collectFixedRates';

const doc = (...paragraphs: string[]): JSONContent => ({
  type: 'doc',
  content: paragraphs.map((text) => ({
    type: 'paragraph',
    content: [{ type: 'text', text }],
  })),
});

describe('collectFixedRates', () => {
  it('găsește AMBELE procente din contractul cadru REAL, cu clauza lor', () => {
    // Pe șablonul adevărat, nu pe un fixture inventat: dacă textul se schimbă,
    // testul spune imediat.
    const rates = collectFixedRates(cvcCadruTemplate.body);
    expect(rates.map((r) => `${r.clause} ${r.rate}`)).toEqual(['9.2 5%', '9.4 0,1%/zi']);
    expect(rates[0].context).toContain('prețul Vehiculului');
    expect(rates[1].context).toContain('întârziere');
  });

  it('citește procentul EDITAT, nu pe cel din șablon', () => {
    // Dealerul poate schimba textul înainte de generare; înștiințarea trebuie
    // să spună ce scrie în documentul LUI, altfel minte.
    const rates = collectFixedRates(
      doc('9.2. … va fi obligat la plata unei sume reprezentând 3% din prețul Vehiculului.')
    );
    expect(rates).toHaveLength(1);
    expect(rates[0]).toMatchObject({ clause: '9.2', rate: '3%' });
  });

  it('prinde „/zi" și zecimalele cu virgulă', () => {
    const rates = collectFixedRates(doc('9.4. penalități în cuantum de 0,15 % / zi întârziere'));
    expect(rates[0].rate).toBe('0,15%/zi');
  });

  it('un document fără procente nu produce nimic', () => {
    expect(collectFixedRates(doc('1.1. Părțile au convenit după cum urmează.'))).toEqual([]);
  });

  it('nu se încurcă în paragrafe fără număr de clauză', () => {
    const rates = collectFixedRates(doc('Comision de 2% din valoare.'));
    expect(rates[0]).toMatchObject({ clause: null, rate: '2%' });
  });

  it('deduplică același procent repetat în aceeași clauză', () => {
    const rates = collectFixedRates(doc('9.2. 5% aici și tot 5% dincolo.'));
    expect(rates).toHaveLength(1);
  });

  it('citește și textul spart în mai multe noduri (bold, chip-uri)', () => {
    const split: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: '9.4. penalități de ' },
            { type: 'text', marks: [{ type: 'bold' }], text: '0,1%/zi' },
            { type: 'text', text: ' întârziere, calculate asupra sumei scadente' },
          ],
        },
      ],
    };
    expect(collectFixedRates(split)[0]).toMatchObject({ clause: '9.4', rate: '0,1%/zi' });
  });

  it('scurtează contextul lung fără să taie un cuvânt în două', () => {
    const rates = collectFixedRates(
      doc(
        `9.9. ${'penalitate de 1% '}${'din suma datorată conform prevederilor de mai sus '.repeat(2)}`
      )
    );
    expect(rates[0].context.endsWith('…')).toBe(true);
    expect(rates[0].context.length).toBeLessThanOrEqual(62);
  });
});
