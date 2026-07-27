import { describe, expect, it } from 'vitest';
import { type IdentitateFurnizor, verificaIdentitateaFurnizorului } from '../identitateFurnizor';

/** Firma din fixture-ul pe care validatorul public ANAF îl acceptă. */
function firma(peste: Partial<IdentitateFurnizor> = {}): IdentitateFurnizor {
  return {
    cui: 'RO12345674',
    address: 'Strada Exemplu 10',
    city: 'Sector 1',
    county: 'București',
    ...peste,
  };
}

const coduri = (d: IdentitateFurnizor) => verificaIdentitateaFurnizorului(d).map((e) => e.regula);

describe('firma din fixture-ul acceptat de ANAF nu produce erori', () => {
  it('nicio problemă', () => {
    expect(verificaIdentitateaFurnizorului(firma())).toEqual([]);
  });
});

describe('cazurile reale din baza de test', () => {
  it('BR-RO-100 — „București" fără sector nicăieri', () => {
    // Exact ce a raportat validatorul ANAF pe ambele facturi cu linii:
    // dealerul are city='București', county='București', fără sector.
    expect(coduri(firma({ city: 'București', address: 'Str. Test Nr. 1' }))).toContain('BR-RO-100');
  });

  it('ERRIdentif — CUI-ul dealerului de test are cifra de control greșită', () => {
    expect(coduri(firma({ cui: 'RO12345678' }))).toContain('ERRIdentif');
  });

  it('și al celuilalt dealer din București', () => {
    expect(coduri(firma({ cui: '9904075214' }))).toContain('ERRIdentif');
  });
});

describe('sectorul e acceptat oriunde e scris', () => {
  it('în oraș', () => {
    expect(coduri(firma({ city: 'Sector 3' }))).not.toContain('BR-RO-100');
  });

  it('în adresă', () => {
    expect(
      coduri(firma({ city: 'București', address: 'Str. Exemplu 10, sector 3' }))
    ).not.toContain('BR-RO-100');
  });

  it('regula nu se aplică în afara Bucureștiului', () => {
    expect(coduri(firma({ county: 'Cluj', city: 'Cluj-Napoca' }))).not.toContain('BR-RO-100');
  });
});

describe('câmpuri lipsă', () => {
  it('fără CUI', () => {
    expect(coduri(firma({ cui: null }))).toContain('BR-CO-09');
  });

  it('fără adresă', () => {
    expect(coduri(firma({ address: null }))).toContain('BR-RO-070');
  });

  it('fără localitate', () => {
    expect(coduri(firma({ city: null }))).toContain('BR-RO-070');
  });

  it('județ netraductibil', () => {
    expect(coduri(firma({ county: 'Judetul Inexistent' }))).toContain('BR-RO-060');
  });
});

describe('eticheta schimbă doar cuvintele, nu regulile', () => {
  it('aceleași coduri, mesaje diferite', () => {
    const peFactura = verificaIdentitateaFurnizorului(firma({ cui: null }), 'furnizor');
    const inSetari = verificaIdentitateaFurnizorului(firma({ cui: null }), 'firma');

    expect(peFactura.map((e) => e.regula)).toEqual(inSetari.map((e) => e.regula));
    expect(peFactura[0].message).toContain('furnizorului');
    expect(inSetari[0].message).toContain('firmei tale');
  });
});
