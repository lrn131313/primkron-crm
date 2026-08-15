import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Cheile de cache ţin firmele separate.
 *
 * ## De ce contează
 *
 * Aplicaţia ţine răspunsurile în memoria browserului sub o „cheie". Dacă două
 * firme diferite ar folosi aceeaşi cheie, a doua ar vedea, pentru o clipă,
 * datele primei. Comparaţie: două familii cu acelaşi număr la garderobă.
 *
 * Nu e o problemă teoretică pentru noi: un cont de staff Primkron poate trece
 * de la un dealer la altul în aceeaşi sesiune de browser.
 *
 * ## Ce a fost aici înainte
 *
 * 🟥 `query-cache.test.ts`: 15 „teste" care îşi scriau ÎN ELE funcţia de
 * construit cheia — `function buildSalePaymentsKey(...) { return [...] }` — şi
 * apoi verificau că propria funcţie face ce zice. Cheile adevărate din
 * `@/lib/queryKeys` nu erau atinse niciodată.
 *
 * Şapte dintre ele verificau înmulţiri:
 *
 *     const staleTime = 5 * 60 * 1000; // from useCars.ts line 59
 *     expect(staleTime).toBe(300_000);
 *
 * Adică „cinci ori şaizeci ori o mie fac trei sute de mii". Iar unul dintre ele
 * scria „admin data hooks have 30s staleTime" — în timp ce `useAdminData.ts`
 * are de mult 60_000. Testul trecea verde, fiindcă nu se uita niciodată la
 * fişierul despre care vorbea.
 *
 * Aici se importă cheile ADEVĂRATE şi se citeşte fişierul lor.
 */

const COD_CHEI = readFileSync(join(process.cwd(), 'src/lib/queryKeys.ts'), 'utf8');

describe('cheile de cache separă firmele', () => {
  it('plăţile unei vânzări poartă firma în cheie', () => {
    const cheie = queryKeys.salePayments('firma-1', 'vanzare-9');
    expect(cheie).toContain('firma-1');
    expect(cheie).toContain('vanzare-9');
  });

  /* 🟥 Proba care contează: două firme, aceeaşi vânzare — chei DIFERITE. */
  it('două firme nu împart aceeaşi raftă', () => {
    expect(queryKeys.salePayments('firma-1', 'v1')).not.toEqual(
      queryKeys.salePayments('firma-2', 'v1')
    );
  });

  it('fără firmă, cheia rămâne distinctă de una cu firmă', () => {
    expect(queryKeys.salePayments(undefined, 'v1')).not.toEqual(
      queryKeys.salePayments('firma-1', 'v1')
    );
  });

  /**
   * 🟥 Regula generală, verificată pe fişier: orice constructor de cheie care
   * PRIMEŞTE `dealershipId` trebuie să-l şi FOLOSEASCĂ. Un parametru primit şi
   * uitat e cel mai tăcut mod de a amesteca două firme — semnătura arată
   * corect, comportamentul nu.
   */
  it('niciun constructor nu primeşte firma degeaba', () => {
    const uitat: string[] = [];
    // `nume: (…dealershipId…) => …` până la finalul expresiei (`as const,`)
    for (const m of COD_CHEI.matchAll(/^\s{2}(\w+):\s*\(([^)]*)\)\s*=>([\s\S]*?)as const,/gm)) {
      const [, nume, parametri, corp] = m;
      if (!/dealershipId/.test(parametri)) continue;
      if (!/dealershipId/.test(corp)) uitat.push(nume);
    }
    expect(uitat).toEqual([]);
  });

  /**
   * Cheia listei de vânzări e scrisă direct în `useSales.ts`, nu în catalogul
   * de chei — deci se verifică pe fişier.
   *
   * 🟥 Trebuie să poarte TREI lucruri: firma, omul şi rolul. Nu doar firma:
   * lista pe care o vede un agent e filtrată la dosarele LUI, iar cea a
   * patronului le are pe toate. Cu aceeaşi cheie, patronul care intră după
   * agent ar vedea, până la reîmprospătare, lista scurtă.
   */
  it('lista de vânzări separă firma, omul şi rolul', () => {
    const cod = readFileSync(join(process.cwd(), 'src/hooks/useSales.ts'), 'utf8');
    const cheie = cod.match(/queryKey:\s*\['sales',([^\]]*)\]/);
    expect(cheie).not.toBeNull();
    const continut = cheie?.[1] ?? '';
    expect(continut).toContain('dealership_id');
    expect(continut).toContain('role');
    expect(continut).toMatch(/profile\?\.id/);
  });

  /* Control negativ: dacă expresia de mai sus n-ar potrivi nimic, proba ar
     trece pe gol. Se cere să fi găsit chiar constructori cu firmă. */
  it('proba chiar a avut ce citi', () => {
    const cuFirma = [
      ...COD_CHEI.matchAll(/^\s{2}(\w+):\s*\(([^)]*)\)\s*=>([\s\S]*?)as const,/gm),
    ].filter((m) => /dealershipId/.test(m[2]));
    expect(cuFirma.length).toBeGreaterThanOrEqual(8);
  });
});
