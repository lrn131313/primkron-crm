import { describe, expect, it } from 'vitest';
import { alegeCursulPentruData, citesteCuburiBnr } from '../cursIstoric';

/**
 * Cursul BNR pentru o zi anume din trecut.
 *
 * # De ce e nevoie
 *
 * Cursul unei încasări se îngheață la **data plății**, nu la ziua în care
 * dealerul o introduce în aplicație. Oamenii înregistrează încasările cu două-
 * trei zile întârziere; luat de la tastare, s-ar îngheța un număr greșit — și
 * tocmai fiindcă e îngheţat, nu s-ar mai putea corecta.
 *
 * # Regula pentru zilele nelucrătoare
 *
 * BNR publică un curs pe zi LUCRĂTOARE. Sâmbăta și duminica nu există `Cube`.
 * Regula nu e „sări peste plată", ci cea din art. 290 Cod fiscal: „**ultimul**
 * curs comunicat de BNR, valabil la data exigibilității". Deci o încasare de
 * sâmbătă folosește cursul de vineri.
 *
 * Măsurat pe 4 aug 2026: fluxul BNR avea `PublishingDate 2026-08-04`, dar
 * ultimul `Cube` era `2026-08-03`. Adică „cursul de azi" înseamnă de fapt
 * „ultimul publicat" — cursul zilei curente apare abia după-amiaza. Aceeași
 * regulă acoperă și cazul ăsta, fără nimic special.
 */

/** Vineri 31 iul și luni 3 aug — între ele, un weekend fără curs. */
const CUBURI = [
  { date: '2026-07-31', eur: 5.2439 },
  { date: '2026-08-03', eur: 5.246 },
];

describe('alegeCursulPentruData', () => {
  it('ia cursul zilei când ziua e lucrătoare', () => {
    expect(alegeCursulPentruData(CUBURI, '2026-08-03')).toEqual({
      rate: 5.246,
      date: '2026-08-03',
      source: 'bnr',
    });
  });

  it('pentru sâmbătă ia ultimul curs publicat înainte', () => {
    expect(alegeCursulPentruData(CUBURI, '2026-08-01')).toEqual({
      rate: 5.2439,
      date: '2026-07-31',
      source: 'bnr',
    });
  });

  it('pentru duminică, la fel — tot cursul de vineri', () => {
    expect(alegeCursulPentruData(CUBURI, '2026-08-02')?.date).toBe('2026-07-31');
  });

  it('pentru o zi de după ultimul curs publicat, îl dă pe ultimul', () => {
    // NU e o scăpare: asta e chiar regula „ultimul curs comunicat". A refuza
    // ar bloca o încasare făcută dimineața, înainte ca BNR să publice.
    // Oprirea plăților viitoare e treaba formularului, nu a cursului.
    expect(alegeCursulPentruData(CUBURI, '2026-09-01')).toEqual({
      rate: 5.246,
      date: '2026-08-03',
      source: 'bnr',
    });
  });

  it('întoarce null când nu există niciun curs până la data cerută', () => {
    // Mai bine lipsă decât inventat: ecranul scrie „—" și omul vede că lipsește.
    expect(alegeCursulPentruData(CUBURI, '2026-01-05')).toBeNull();
  });

  it('întoarce null pe listă goală', () => {
    expect(alegeCursulPentruData([], '2026-08-03')).toBeNull();
  });

  it('nu se încrede în ordinea din fișier', () => {
    // Arhiva BNR vine cronologic, dar o funcție care depinde de asta se strică
    // tăcut dacă ordinea se schimbă vreodată.
    const amestecat = [...CUBURI].reverse();
    expect(alegeCursulPentruData(amestecat, '2026-08-03')?.date).toBe('2026-08-03');
  });
});

describe('citesteCuburiBnr', () => {
  const XML = `<?xml version="1.0" encoding="utf-8"?>
<DataSet xmlns="https://www.bnr.ro/xsd">
  <Header><PublishingDate>2026-08-04</PublishingDate></Header>
  <Body>
    <OrigCurrency>RON</OrigCurrency>
    <Cube date="2026-07-31">
      <Rate currency="EUR">5.2439</Rate>
      <Rate currency="USD">4.5123</Rate>
      <Rate currency="HUF" multiplier="100">1.4404</Rate>
    </Cube>
    <Cube date="2026-08-03">
      <Rate currency="USD">4.5301</Rate>
      <Rate currency="EUR">5.2460</Rate>
    </Cube>
  </Body>
</DataSet>`;

  it('scoate perechea (zi, euro) din fiecare Cube', () => {
    expect(citesteCuburiBnr(XML)).toEqual([
      { date: '2026-07-31', eur: 5.2439 },
      { date: '2026-08-03', eur: 5.246 },
    ]);
  });

  it('nu confundă euro cu altă monedă din același Cube', () => {
    // `HUF` are `multiplier="100"`, iar `USD` stă înaintea lui `EUR` în al
    // doilea Cube — o citire lacomă ar lua prima cifră care iese.
    const cuburi = citesteCuburiBnr(XML);
    expect(cuburi[1].eur).toBe(5.246);
  });

  it('sare peste un Cube fără euro, în loc să întoarcă NaN', () => {
    const faraEuro = `<Body><Cube date="2026-08-03"><Rate currency="USD">4.53</Rate></Cube></Body>`;
    expect(citesteCuburiBnr(faraEuro)).toEqual([]);
  });

  it('întoarce listă goală pe conținut care nu e XML BNR', () => {
    expect(citesteCuburiBnr('<html>404</html>')).toEqual([]);
  });
});
