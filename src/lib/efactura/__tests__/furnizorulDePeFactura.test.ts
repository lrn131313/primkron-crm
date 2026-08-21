import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FURNIZOR_NECUNOSCUT, numeleFurnizorului } from '../furnizorulDePeFactura';

/**
 * 🟥 Ce se vedea
 *
 * Pe „Facturi primite", numele furnizorului nu era cel de pe factură: ecranul
 * lua CUI-ul emitentului, îl căuta prin fişele de clienţi şi ACOPEREA numele
 * trimis de ANAF cu cel din CRM.
 *
 * Ownerul, 22 aug 2026: „fix cum e primită de la ANAF, aşa rămâne. Nimic
 * altceva."
 */

describe('numeleFurnizorului', () => {
  it('🟥 scrie denumirea legală de pe factură', () => {
    expect(
      numeleFurnizorului({ supplier_name: 'AutoFleet Solutions SRL', sender_cui: 'RO41523876' })
    ).toEqual({ text: 'AutoFleet Solutions SRL', fel: 'nume' });
  });

  it('cât timp arhiva n-a fost desfăcută, arată CUI-ul emitentului', () => {
    /* Sincronizarea citeşte 15 arhive pe rulare; până i se vine rândul,
       ştim doar cine a trimis, din lista de mesaje. */
    expect(numeleFurnizorului({ supplier_name: null, sender_cui: 'RO22781345' })).toEqual({
      text: 'RO22781345',
      fel: 'cui',
    });
  });

  it('numele scris doar din spaţii nu e nume', () => {
    expect(numeleFurnizorului({ supplier_name: '   ', sender_cui: 'RO30918277' }).fel).toBe('cui');
  });

  it('fără nici nume, nici CUI: „date lipsă", nu o liniuţă', () => {
    /* Liniuţa înseamnă „nu există". Aici doar încă n-am aflat — două lucruri
       diferite, care nu se scriu la fel. */
    expect(numeleFurnizorului({ supplier_name: null, sender_cui: null })).toEqual({
      text: FURNIZOR_NECUNOSCUT,
      fel: 'date-lipsa',
    });
    expect(numeleFurnizorului({ supplier_name: '', sender_cui: '  ' }).text).toBe(
      FURNIZOR_NECUNOSCUT
    );
  });

  it('🟥 nu primeşte deloc clientul potrivit — n-are cum să-l folosească', () => {
    /* Controlul care contează: funcţia ia DOAR ce scrie pe factură. Dacă
       cineva ar vrea vreodată să strecoare numele din CRM înapoi, ar trebui
       să-i schimbe forma parametrului — şi asta se vede la citire. */
    const chei = Object.keys(
      numeleFurnizorului({ supplier_name: 'X SRL', sender_cui: 'RO1' })
    ).sort();
    expect(chei).toEqual(['fel', 'text']);
  });
});

describe('🟥 ecranele nu mai acoperă numele de la ANAF', () => {
  const SRC = path.resolve(__dirname, '../../..');

  const fisier = (rel: string) => readFileSync(path.join(SRC, rel), 'utf8');

  const ECRANE = [
    'pages/invoices/InvoicesPage.tsx',
    'components/invoices/ReceivedInvoicesMobileCards.tsx',
  ];

  it.each(ECRANE)('%s foloseşte regula, nu o scrie a lui', (rel) => {
    expect(fisier(rel)).toContain('numeleFurnizorului');
  });

  it.each(ECRANE)('%s nu mai afişează numele clientului potrivit', (rel) => {
    /* Controlul negativ: pune la loc `{inv.matched_customer.name}` şi proba
       cade. Comentariile se taie întâi — o probă care citeşte cod trebuie să
       se sperie de hoţ, nu de descrierea lui. */
    const curat = fisier(rel)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((r) => r.replace(/\/\/.*$/, ''))
      .join('\n');
    expect(curat).not.toMatch(/matched_customer\s*\.\s*name/);
    expect(curat).not.toMatch(/matched_customer\?\.\s*name/);
  });

  it('potrivirea pe CUI rămâne, ca link către fişă', () => {
    /* Se opreşte ACOPERIREA numelui, nu legătura. Dealerul trebuie să poată
       sări la fişa furnizorului când acesta e şi client de-al lui. */
    for (const rel of ECRANE) {
      expect(fisier(rel)).toMatch(/matched_customer\s*\.\s*id/);
    }
  });
});
