import { describe, expect, it } from 'vitest';
import { formatPrice } from '@/lib/currency';
import { arePretDeVanzare } from '../pretVanzare';

describe('zero înseamnă „nesetat", nu „gratis"', () => {
  it('lipsa prețului', () => {
    expect(arePretDeVanzare(null)).toBe(false);
    expect(arePretDeVanzare(undefined)).toBe(false);
  });

  it('zero — cazul din bază: 16 mașini din 82', () => {
    // `DEFAULT 0` pe coloană (migrarea 20260209230000). O mașină salvată fără
    // preț ajunge aici, nu la NULL — de asta garda `!= null` nu era de ajuns.
    expect(arePretDeVanzare(0)).toBe(false);
  });

  it('`NaN` e tot lipsă, nu o sumă', () => {
    // `Number('')` dintr-un câmp gol; `NaN > 0` e deja `false`, dar
    // `Number.isFinite` spune intenţia şi acoperă şi `Infinity`.
    expect(arePretDeVanzare(Number.NaN)).toBe(false);
    expect(arePretDeVanzare(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it('o sumă reală trece', () => {
    expect(arePretDeVanzare(25000)).toBe(true);
    expect(arePretDeVanzare(0.5)).toBe(true);
  });
});

describe('predicatul și formatarea nu se pot depărta', () => {
  it('`arePretDeVanzare` este exact negarea lui „formatPrice dă —"', () => {
    // Două mecanisme pentru aceeaşi regulă: predicatul decide DACĂ se randează
    // ceva, `zeroCaLiniuta` decide CE scrie. Dacă cineva schimbă unul, testul
    // ăsta pică — altfel un badge s-ar afişa gol, cu „—" înăuntru.
    //
    // Setul e limitat la valorile pe care baza le permite: `validate_car_price`
    // refuză sumele negative, deci nu au ce căuta aici.
    //
    // `currency: 'EUR'` nu e decor: fără el, comparaţia se face cu moneda
    // implicită RON şi TOATE sumele ies „—" (vezi testul următor). Regula pe
    // care o fixăm aici e despre zero, nu despre conversie.
    for (const suma of [null, undefined, 0, 0.5, 1, 25000, 420000]) {
      const afisat = formatPrice(suma, {
        sourceCurrency: 'EUR',
        currency: 'EUR',
        zeroCaLiniuta: true,
      });
      expect(afisat === '—').toBe(!arePretDeVanzare(suma));
    }
  });

  it('„—" are TREI cauze, nu una — a treia e cursul lipsă', () => {
    // Descoperit fiindcă testul de mai sus a picat pe 25.000 €, nu pe zero.
    // Când utilizatorul comută afişarea pe lei iar cursul BNR încă nu s-a
    // încărcat, `formatPrice` renunţă şi scrie „—" pentru o maşină care ARE
    // preţ. Deci predicatul şi formatarea coincid doar în aceeaşi monedă;
    // consumatorii care aleg DACĂ randează ceva trebuie să folosească
    // predicatul, nu să compare textul cu „—".
    const faraCurs = formatPrice(25000, { sourceCurrency: 'EUR', currency: 'RON' });
    expect(faraCurs).toBe('—');
    expect(arePretDeVanzare(25000)).toBe(true);

    const cuCurs = formatPrice(25000, {
      sourceCurrency: 'EUR',
      currency: 'RON',
      exchangeRate: 5.2348,
    });
    expect(cuCurs).not.toBe('—');
  });

  it('FĂRĂ `zeroCaLiniuta`, zero se tipăreşte — de asta era nevoie de schimbare', () => {
    // Comportamentul de dinainte, păstrat ca dovadă: cele patru cifre de mai
    // jos sunt exact ce vedea utilizatorul în listă, grilă, sheet și pe pagina
    // publică pentru o mașină fără preț.
    const inainte = formatPrice(0, { sourceCurrency: 'EUR', currency: 'EUR' });
    expect(inainte).not.toBe('—');
    expect(inainte).toMatch(/0/);
  });
});
