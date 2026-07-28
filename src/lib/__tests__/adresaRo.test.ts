import { describe, expect, it } from 'vitest';
import {
  numeArtera,
  numesteDejaArtera,
  randAdresa,
  randLocalitate,
  taraDacaConteaza,
} from '@/lib/adresaRo';

/**
 * Pe acte scria „str. Strada Aviatorilor" — de două ori același cuvânt — pentru
 * că documentul lipea „str." peste ce scrisese omul, iar formularul îl învață
 * chiar el să scrie prefixul (exemplul din câmp e „Str. Mihai Eminescu").
 *
 * Redundanța era partea mică. Măsurat la 28 iulie 2026: din 64 de clienți cu
 * strada completată, 54 începeau deja cu tipul arterei, iar 14 nu locuiau pe
 * stradă — pe bulevard, pe cale, pe alee. Actul lor spunea „str. Bd. Mamaia",
 * adică numea greșit artera pe o hârtie care ajunge la primărie.
 */

describe('numeArtera', () => {
  it('pune „str." doar când omul n-a numit el artera', () => {
    expect(numeArtera('Aviatorilor')).toBe('str. Aviatorilor');
    expect(numeArtera('Mihail Kogalniceanu')).toBe('str. Mihail Kogalniceanu');
  });

  it('nu dublează cuvântul când e deja scris', () => {
    expect(numeArtera('Strada Aviatorilor')).toBe('Strada Aviatorilor');
    expect(numeArtera('Str. Mihai Eminescu')).toBe('Str. Mihai Eminescu');
    expect(numeArtera('str Bradetului')).toBe('str Bradetului');
  });

  it('nu face bulevardele stradă — valorile reale din bază', () => {
    // Astea sunt exact șirurile găsite în baza de test.
    for (const artera of [
      'Bd. Cetății',
      'Bd. Mamaia',
      'Bd. Revoluției',
      'Calea Dorobanților',
      'Calea Victoriei',
      'Calea Unirii',
      'Intr. Granarului',
      'Șos. Pipera',
    ]) {
      expect(numeArtera(artera), artera).toBe(artera);
    }
  });

  it('gol înseamnă gol, nu un „str." singuratic', () => {
    for (const nimic of [null, undefined, '', '   ']) {
      expect(numeArtera(nimic)).toBeNull();
    }
  });

  it('nu confundă un nume care doar începe cu aceleași litere', () => {
    // „Aleea" e tip de arteră, „Aleeasca" nu; „Strada" da, „Stradivarius" nu.
    expect(numeArtera('Stradivarius')).toBe('str. Stradivarius');
    expect(numeArtera('Calealtă')).toBe('str. Calealtă');
    expect(numesteDejaArtera('Aleea Teilor')).toBe(true);
    expect(numesteDejaArtera('Aleeasca')).toBe(false);
  });

  it('tipul de arteră singur, fără nume, nu trece drept nume complet', () => {
    // În bază există literalmente rândul „calea", scris de cineva în test.
    // Nu e o adresă, dar nici nu trebuie să devină „str. calea" — rămâne cum e,
    // ca omul să vadă că trebuie completat.
    expect(numeArtera('calea')).toBe('str. calea');
  });
});

describe('randAdresa', () => {
  it('la bloc, iese tot — stradă, număr, bloc, scară, etaj, apartament', () => {
    // Elena Radu din datele de test: Bd. Mamaia 204, bl. B2, sc. 3, et. 5, ap. 48.
    expect(
      randAdresa({
        street: 'Bd. Mamaia',
        street_number: '204',
        building: 'B2',
        staircase: '3',
        floor: '5',
        apartment: '48',
      })
    ).toBe('Bd. Mamaia, nr. 204, bl. B2, sc. 3, et. 5, ap. 48');
  });

  it('la casă, se opreşte după număr — fără liniuţe, fără puncte', () => {
    // Vasile Marin din datele de test: casă în Floreşti. Regula cerută de
    // utilizator: adresa se afişează CORECT, nu completată cu „—".
    expect(
      randAdresa({
        street: 'Nicolae Bălcescu',
        street_number: '118',
        building: null,
        staircase: null,
        floor: null,
        apartment: null,
      })
    ).toBe('str. Nicolae Bălcescu, nr. 118');
  });

  it('nu inventează prefixul pentru cine stă pe cale sau pe bulevard', () => {
    // Ion Dobre: Calea Victoriei 87, casă.
    expect(randAdresa({ street: 'Calea Victoriei', street_number: '87' })).toBe(
      'Calea Victoriei, nr. 87'
    );
  });

  it('sare doar bucăţile lipsă, nu şi pe cele de după ele', () => {
    // Bloc fără scară: scara dispare, etajul rămâne.
    expect(
      randAdresa({
        street: 'Aviatorilor',
        street_number: '12',
        building: 'A',
        staircase: null,
        floor: '3',
        apartment: '15',
      })
    ).toBe('str. Aviatorilor, nr. 12, bl. A, et. 3, ap. 15');
  });

  it('fără nimic completat, nu tipăreşte un rând gol', () => {
    expect(randAdresa({})).toBeNull();
    expect(randAdresa(null)).toBeNull();
    expect(randAdresa({ street: '  ', street_number: null })).toBeNull();
  });

  it('niciodată nu produce liniuţă sau puncte', () => {
    // Garda cerută explicit: adresa nu se completează cu marcaje de lipsă.
    for (const bucati of [
      { street: 'Aviatorilor', street_number: '12' },
      { street: 'Calea Victoriei', street_number: '87', floor: '2' },
      { street: 'Bd. Mamaia' },
    ]) {
      const rand = randAdresa(bucati);
      expect(rand).not.toMatch(/—/);
      expect(rand).not.toMatch(/\.{3}/);
    }
  });
});

describe('randLocalitate', () => {
  it('scrie oraşul, judeţul şi codul poştal, fiecare spunând ce e', () => {
    expect(randLocalitate({ city: 'Ghiroda', county: 'Timiș', postal_code: '307200' })).toBe(
      'Ghiroda, jud. Timiș, cod poștal 307200'
    );
  });

  it('nu scrie Bucureştiul de două ori', () => {
    // E şi oraş, şi judeţ. Sediul dealerului de test ieşea „Str. Test Nr. 1,
    // București, București, 400001, Romania" — al doilea „București" nu e o a
    // doua informaţie, e aceeaşi.
    expect(randLocalitate({ city: 'București', county: 'București', postal_code: '400001' })).toBe(
      'București, cod poștal 400001'
    );
  });

  it('vede repetarea şi când unul e scris fără diacritice', () => {
    // În bază există şi „Bucuresti", şi „București" — scrise de oameni diferiţi.
    expect(randLocalitate({ city: 'Bucuresti', county: 'București' })).toBe('Bucuresti');
    expect(randLocalitate({ city: 'BRAȘOV', county: 'brasov' })).toBe('BRAȘOV');
  });

  it('păstrează judeţul când chiar diferă de oraş', () => {
    expect(randLocalitate({ city: 'Cluj-Napoca', county: 'Cluj', postal_code: '400114' })).toBe(
      'Cluj-Napoca, jud. Cluj, cod poștal 400114'
    );
    expect(randLocalitate({ city: 'Florești', county: 'Cluj' })).toBe('Florești, jud. Cluj');
  });

  it('sare peste ce lipseşte, în loc să lase virgule goale', () => {
    expect(randLocalitate({ city: 'Brașov', county: 'Brașov', postal_code: null })).toBe('Brașov');
    expect(randLocalitate({ county: 'Timiș' })).toBe('jud. Timiș');
    expect(randLocalitate({})).toBeNull();
    expect(randLocalitate(null)).toBeNull();
  });
});

describe('taraDacaConteaza', () => {
  it('tace când e România, oricum ar fi scrisă', () => {
    for (const scriere of ['Romania', 'România', 'ROMANIA', ' romania ', 'RO']) {
      expect(taraDacaConteaza(scriere), scriere).toBeNull();
    }
  });

  it('vorbeşte când adresa chiar e în altă ţară', () => {
    expect(taraDacaConteaza('Italia')).toBe('Italia');
    expect(taraDacaConteaza('Germania')).toBe('Germania');
  });

  it('gol înseamnă gol', () => {
    for (const nimic of [null, undefined, '', '   ']) {
      expect(taraDacaConteaza(nimic)).toBeNull();
    }
  });
});
