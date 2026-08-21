import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ceSeIntamplaLaStergere, type FelDeStergere } from '../ceSeIntampla';

const FELURI: FelDeStergere[] = ['document', 'lead'];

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
    // Forma se acordă cu CE pleacă, nu cu câte lucruri ai selectat: la un
    // singur document pleacă documentul, anexele ȘI fișierele lui, deci
    // propoziția vorbește la plural chiar şi pentru unul.
    for (const fel of FELURI) {
      for (const cate of [1, 5]) {
        // `i`: propoziţia poate începe cu „Nu pot fi aduse înapoi." ca frază
        // de sine stătătoare, deci majuscula nu trebuie să treacă drept lipsă.
        expect(ceSeIntamplaLaStergere(fel, cate)).toMatch(
          /nu (poate|pot) fi (adus|adusă|aduse) înapoi/i
        );
      }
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

  it('documentul spune că numărul nu se dă altuia', () => {
    // 🟥 Afirmaţia s-a SCHIMBAT pe 17 aug 2026, pentru că s-a schimbat baza.
    //
    // Înainte, `generate_contract_number` lua `MAX+1` peste `public.contracts`
    // FĂRĂ filtru pe `deleted_at`, iar documentul şters rămânea în bază — deci
    // numărul lui „rămânea rezervat", şi fereastra spunea aşa.
    //
    // Owner: ştergerea merge până în bază. Rândul nu mai rămâne, deci
    // rezervarea prin prezenţă a dispărut. Numărul vine acum dintr-un contor
    // care nu merge înapoi (`public.numerele_date`), aşa că promisiunea e
    // aceeaşi pentru om — numărul nu se dă a doua oară — dar din alt motiv.
    expect(ceSeIntamplaLaStergere('document')).toMatch(/numărul lui nu se dă altui document/i);
  });

  it('documentul spune că pleacă și anexele, și fișierele', () => {
    // Măsurat: ştergerea trage după ea anexele (FK trecut pe CASCADE, pentru că
    // baza refuză o anexă fără părinte) şi fişierele din depozit (PDF-ul
    // generat + ataşamentele, adunate de RPC şi şterse de ecran). Dacă
    // fereastra n-ar spune, omul ar afla când caută ataşamentul.
    const text = ceSeIntamplaLaStergere('document');
    expect(text).toMatch(/anexele/i);
    expect(text).toMatch(/fișierele/i);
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
    // 22 aug 2026: fereastra pentru UN lead s-a mutat din cele două pagini
    // într-un singur loc (`DeleteLeadDialog`), fiindcă trebuia să întrebe baza
    // ce ţine lead-ul. Propoziţia a mers cu ea. `DealDetailPage` nu mai apare
    // aici: n-o mai scrie, o cheamă prin fereastră. `PipelineIndex` rămâne —
    // fereastra de ştergere în MASĂ e tot a lui.
    'src/components/pipeline/DeleteLeadDialog.tsx',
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
