import { describe, expect, it } from 'vitest';
import { regularizeazaAvansurile } from '../avans';

/**
 * Cifrele din exemplul normelor metodologice, pct. 35 alin. (2) — norma dă chiar
 * exemplul cu un automobil.
 *
 * # Ce se întâmplă în realitate
 *
 * Clientul dă un avans în august și ridică mașina în septembrie. Între cele două
 * zile, cursul BNR s-a mișcat. Legea spune că partea plătită în august rămâne
 * socotită la cursul din august — „**va rămâne neschimbat la data definitivării
 * operațiunii**".
 *
 * # Capcana care produce bani greșiți
 *
 * Pare firesc să înmulțești prețul întreg cu cursul din ziua livrării. E greșit.
 * Pe o mașină de 25.000 € cu avans de 5.000 €:
 *
 *   corect: 5.000 × 5,08 + 20.000 × 5,12 = **127.800,00 lei**
 *   naiv:            25.000 × 5,12        = **128.000,00 lei**
 *
 * 200 de lei diferență la bază, 42 la TVA. Pe o singură mașină.
 *
 * # Unde se duc cei 200 de lei
 *
 * NU în TVA și NU pe factură. E **efect de curs** — o diferență financiară din
 * contabilitate (normele pct. 35 alin. (3): diferența de curs nu e venit și nu
 * se facturează). Aplicația trebuie s-o ARATE, ca dealerul să nu creadă că are o
 * greșeală de calcul.
 *
 * Comparație: ai plătit o parte din casă acum un an, la alt curs. Banca nu-ți
 * recalculează rata veche; ține minte cât ai dat atunci. Diferența dintre „cât
 * ar fi azi" și „cât a fost" nu e nici câștig, nici datorie — e doar o notă în
 * registru.
 *
 * # Cum arată factura finală
 *
 * Nu se facturează doar restul. Se emite factura ÎNTREAGĂ, cu avansul stornat
 * dedesubt (norme pct. 95 alin. (2)) — ca nota de plată la restaurant unde ai
 * dat aconto. Factura finală e denominată în cursul livrării, deci și linia de
 * storno se convertește la cursul livrării. Partea de august rămâne înghețată
 * pe factura de avans, care nu se mai atinge niciodată.
 */

const CURS_AVANS = 5.08;
const CURS_LIVRARE = 5.12;

describe('regularizarea avansurilor la livrare', () => {
  const rezultat = regularizeazaAvansurile({
    totalValuta: 25_000,
    avansuri: [{ sumaValuta: 5_000, curs: CURS_AVANS }],
    cursLivrare: CURS_LIVRARE,
  });

  it('facturează totalul întreg, nu doar restul', () => {
    expect(rezultat.totalValuta).toBe(25_000);
  });

  it('stornează exact cât s-a încasat în avans', () => {
    expect(rezultat.stornatValuta).toBe(5_000);
  });

  it('lasă de încasat diferența', () => {
    expect(rezultat.netValuta).toBe(20_000);
  });

  it('adună baza pe evenimente fiscale: 127.800 lei, nu 128.000', () => {
    expect(rezultat.bazaLei).toBe(127_800);
  });

  it('arată și cifra naivă, ca diferența să poată fi explicată', () => {
    expect(rezultat.bazaLeiLaCursulLivrarii).toBe(128_000);
  });

  it('numește diferența efect de curs, cu semn', () => {
    expect(rezultat.efectDeCursLei).toBe(-200);
  });

  it('linia de storno de pe factura finală merge la cursul LIVRĂRII', () => {
    // Factura finală e un singur document, denominat la cursul livrării.
    // 25.000 × 5,12 − 5.000 × 5,12 = 20.000 × 5,12 = 102.400 lei.
    // Adunat cu cei 25.400 de pe factura de avans → 127.800. Cifra legală.
    expect(rezultat.stornatLeiPeFacturaFinala).toBe(25_600);
    expect(rezultat.netLei).toBe(102_400);
    expect(rezultat.netLei + rezultat.avansuriLei).toBe(rezultat.bazaLei);
  });
});

describe('cazuri de margine', () => {
  it('fără avansuri, baza legală e egală cu cea naivă', () => {
    const r = regularizeazaAvansurile({
      totalValuta: 25_000,
      avansuri: [],
      cursLivrare: CURS_LIVRARE,
    });
    expect(r.bazaLei).toBe(128_000);
    expect(r.efectDeCursLei).toBe(0);
    expect(r.stornatValuta).toBe(0);
  });

  it('mai multe avansuri, fiecare cu cursul lui', () => {
    const r = regularizeazaAvansurile({
      totalValuta: 30_000,
      avansuri: [
        { sumaValuta: 5_000, curs: 5.0 },
        { sumaValuta: 5_000, curs: 5.1 },
      ],
      cursLivrare: 5.2,
    });
    // 5.000×5,00 + 5.000×5,10 + 20.000×5,20 = 25.000 + 25.500 + 104.000
    expect(r.bazaLei).toBe(154_500);
    expect(r.avansuriLei).toBe(50_500);
    expect(r.netValuta).toBe(20_000);
  });

  it('avansul care acoperă tot prețul lasă zero de încasat', () => {
    const r = regularizeazaAvansurile({
      totalValuta: 10_000,
      avansuri: [{ sumaValuta: 10_000, curs: 5.0 }],
      cursLivrare: 5.5,
    });
    expect(r.netValuta).toBe(0);
    expect(r.netLei).toBe(0);
    expect(r.bazaLei).toBe(50_000);
    expect(r.efectDeCursLei).toBe(-5_000);
  });

  it('refuză un avans mai mare decât totalul — n-are sens fiscal', () => {
    expect(() =>
      regularizeazaAvansurile({
        totalValuta: 10_000,
        avansuri: [{ sumaValuta: 12_000, curs: 5.0 }],
        cursLivrare: 5.1,
      })
    ).toThrow(/mai mare decât totalul/);
  });

  it('refuză un curs lipsă sau zero — nu inventează unul', () => {
    expect(() =>
      regularizeazaAvansurile({
        totalValuta: 10_000,
        avansuri: [{ sumaValuta: 1_000, curs: 0 }],
        cursLivrare: 5.1,
      })
    ).toThrow(/curs/i);
  });

  it('rotunjește fiecare eveniment fiscal la bani, nu la sfârșit', () => {
    // 3.333,33 € × 5,0821 = 16.940,63... — se rotunjește pe eveniment, fiindcă
    // fiecare a fost o declarație de TVA separată.
    const r = regularizeazaAvansurile({
      totalValuta: 10_000,
      avansuri: [{ sumaValuta: 3_333.33, curs: 5.0821 }],
      cursLivrare: 5.1,
    });
    // 3.333,33 × 5,0821 = 16.940,3163 → 16.940,32
    expect(r.avansuriLei).toBe(16_940.32);
    expect(r.netValuta).toBe(6_666.67);
    // 6.666,67 × 5,10 = 34.000,017 → 34.000,02
    expect(r.netLei).toBe(34_000.02);
    expect(r.bazaLei).toBe(50_940.34);
  });
});
