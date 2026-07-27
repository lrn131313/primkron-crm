import { describe, expect, it } from 'vitest';
import { reconcilePriceTriple } from '@/features/document-form/mappers/contractToFormValues';

/**
 * De pe 2026-07-27 formularul are trei câmpuri — Preț listă, Discount, Preț
 * final (read-only, = listă − discount). Dar în bază există documente scrise cu
 * modelul vechi, în care prețul final se tasta independent și cele trei nu se
 * închideau: 66 din 287 au finalul PESTE prețul de listă, iar automatizarea
 * `auto_generate_deal_drafts` scrie finalul direct din vânzare, ignorând
 * reducerea.
 *
 * Regula de aur a acestei funcții: FINALUL SALVAT NU SE SCHIMBĂ. Se ajustează
 * doar care câmp ține ce, altfel simpla deschidere a unui document existent i-ar
 * schimba tăcut prețul.
 */

/** Ce ar afișa formularul ca „Preț final" după reconciliere. */
const finalAfisat = (r: { list_price?: number; discount?: number }) =>
  (r.list_price ?? 0) - (r.discount ?? 0);

describe('reconcilePriceTriple', () => {
  it('cifrele care se închid deja rămân neatinse', () => {
    expect(reconcilePriceTriple({ listPrice: 21900, salePrice: 21600, discount: 300 })).toEqual({
      list_price: 21900,
      discount: 300,
    });
  });

  it('reducere lipsă din coloană, dar vizibilă în cifre → o deduce', () => {
    // Documentele scrise înainte ca reducerea să aibă coloană proprie
    // (2026-07-25) au finalul sub listă și `discount` gol.
    const r = reconcilePriceTriple({ listPrice: 21500, salePrice: 21200, discount: null });
    expect(r).toEqual({ list_price: 21500, discount: 300 });
    expect(finalAfisat(r)).toBe(21200);
  });

  it('reducere greșită în coloană → câștigă cifrele, nu coloana', () => {
    // `auto_generate_deal_drafts` scrie finalul brut din vânzare și lasă
    // reducerea pe altă valoare; afișarea trebuie să redea finalul REAL.
    const r = reconcilePriceTriple({ listPrice: 20000, salePrice: 18000, discount: 500 });
    expect(r).toEqual({ list_price: 20000, discount: 2000 });
    expect(finalAfisat(r)).toBe(18000);
  });

  it('vândut PESTE prețul de listă → lista urcă la final, reducerea e 0', () => {
    // 66 din 287 de documente arată așa (extraopțiuni montate). Fără asta,
    // formularul ar afișa un preț final mai mic decât cel salvat.
    const r = reconcilePriceTriple({ listPrice: 20000, salePrice: 22000, discount: 0 });
    expect(r).toEqual({ list_price: 22000, discount: 0 });
    expect(finalAfisat(r)).toBe(22000);
  });

  it('vândut exact la prețul de listă → reducere 0', () => {
    const r = reconcilePriceTriple({ listPrice: 15500, salePrice: 15500, discount: null });
    expect(r).toEqual({ list_price: 15500, discount: 0 });
    expect(finalAfisat(r)).toBe(15500);
  });

  it('fără preț de listă → lista pornește de la final', () => {
    // Mașină fără preț, sau document fără mașină. Agentul poate apoi ridica
    // lista și introduce o reducere.
    const r = reconcilePriceTriple({ listPrice: null, salePrice: 12000, discount: null });
    expect(r).toEqual({ list_price: 12000, discount: 0 });
    expect(finalAfisat(r)).toBe(12000);
  });

  it('document fără preț final → nu inventează nimic', () => {
    // GDPR, PV, test drive: nu au sume. Lista rămâne ce știe mașina.
    expect(reconcilePriceTriple({ listPrice: 15500, salePrice: null, discount: null })).toEqual({
      list_price: 15500,
      discount: undefined,
    });
    expect(reconcilePriceTriple({ listPrice: null, salePrice: null, discount: null })).toEqual({
      list_price: undefined,
      discount: undefined,
    });
  });

  it('invariant: finalul afișat = finalul salvat, pe orice combinație', () => {
    // Proprietatea care contează cu adevărat — deschiderea unui document nu are
    // voie să-i schimbe prețul, oricât de inconsecvente ar fi cifrele stocate.
    const combinatii = [
      [21900, 21600, 300],
      [21500, 21200, null],
      [20000, 18000, 500],
      [20000, 22000, 0],
      [15500, 15500, null],
      [null, 12000, null],
      [10000, 0, 10000],
      [0, 5000, 0],
    ] as const;

    for (const [lista, final, reducere] of combinatii) {
      const r = reconcilePriceTriple({
        listPrice: lista,
        salePrice: final,
        discount: reducere,
      });
      expect(finalAfisat(r), `listă=${lista} final=${final} reducere=${reducere}`).toBe(final);
    }
  });
});
