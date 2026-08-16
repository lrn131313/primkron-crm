import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ceSeIntamplaLaStergere, type FelDeStergere } from '../ceSeIntampla';

const FELURI: FelDeStergere[] = ['document', 'oportunitate'];

const RADACINA = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

/**
 * Ce se probează aici NU e textul (ăla se schimbă), ci **regula ownerului**:
 * „înştiinţăm clienţii că orice ştergere nu poate fi recuperată."
 *
 * Deci: nicio fereastră de confirmare n-are voie să promită un drum înapoi —
 * pentru că nu există niciunul în aplicaţie, şi asta e voit. Exact aşa au
 * apărut cele trei texte care se băteau cap în cap: „mutat în arhivă" (arhivă
 * care nu există) lângă „nu poate fi anulată", pe ACEEAŞI mutaţie.
 */
const PROMISIUNI_INTERZISE = [
  /mutat[ăa]? în arhiv/i,
  /va rămâne în baza de date/i,
  /po(a)?te fi recuperat/i,
  /se poate restaura/i,
  /din coş/i,
];

describe('ceSeIntamplaLaStergere', () => {
  it('nu promite niciodată un drum înapoi', () => {
    for (const fel of FELURI) {
      for (const cate of [1, 2, 10, 100]) {
        const text = ceSeIntamplaLaStergere(fel, cate);
        for (const interzis of PROMISIUNI_INTERZISE) {
          expect(interzis.test(text), `„${text}" promite ceva ce nu există`).toBe(false);
        }
      }
    }
  });

  it('spune limpede că nu se mai poate întoarce', () => {
    for (const fel of FELURI) {
      expect(ceSeIntamplaLaStergere(fel, 1)).toMatch(/nu poate fi (adus|adusă) înapoi/);
      expect(ceSeIntamplaLaStergere(fel, 5)).toMatch(/nu pot fi aduse înapoi/);
    }
  });

  it('acordă singularul cu pluralul, şi zero merge la plural', () => {
    for (const fel of FELURI) {
      const unul = ceSeIntamplaLaStergere(fel, 1);
      expect(ceSeIntamplaLaStergere(fel)).toBe(unul);
      expect(ceSeIntamplaLaStergere(fel, 2)).not.toBe(unul);
      expect(ceSeIntamplaLaStergere(fel, 0)).toBe(ceSeIntamplaLaStergere(fel, 2));
    }
  });

  it('documentul spune că numărul rămâne rezervat', () => {
    // Nu e o toană de limbă: `generate_contract_number` ia `MAX+1` peste
    // `public.contracts` FĂRĂ filtru pe `deleted_at`. Dacă rândul ar dispărea
    // de tot, numărul s-ar da din nou — exact bugul reparat la comenzile de
    // service. Cât timp e aşa, fereastra trebuie s-o spună.
    expect(ceSeIntamplaLaStergere('document')).toMatch(/numărul lui rămâne rezervat/i);
  });
});

/**
 * Controlul de pe teren: propoziţiile astea chiar sunt cele afişate, şi
 * ecranele nu şi-au păstrat pe furiş varianta lor. O căutare pe fişierele
 * adevărate, nu pe o copie a lor.
 */
describe('ecranele folosesc propoziţia din locul unic', () => {
  const ECRANE = [
    'src/pages/contracts/DocumentsIndex.tsx',
    'src/pages/contracts/DocumentDetailPage.tsx',
    'src/pages/pipeline/PipelineIndex.tsx',
    'src/pages/pipeline/DealDetailPage.tsx',
  ];

  it.each(ECRANE)('%s cheamă ceSeIntamplaLaStergere', (cale) => {
    const sursa = readFileSync(join(RADACINA, cale), 'utf8');
    expect(sursa).toContain('ceSeIntamplaLaStergere');
  });

  it.each(ECRANE)('%s nu mai promite arhivă sau păstrare în bază', (cale) => {
    const sursa = readFileSync(join(RADACINA, cale), 'utf8');
    // Comentariile explică bugul vechi şi au voie să-l citeze; se sar.
    const faraComentarii = sursa
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
    for (const interzis of PROMISIUNI_INTERZISE) {
      expect(interzis.test(faraComentarii), `${cale} încă promite un drum înapoi`).toBe(false);
    }
  });
});
