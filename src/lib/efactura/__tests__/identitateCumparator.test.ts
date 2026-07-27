import { describe, expect, it } from 'vitest';
import {
  type IdentitateCumparator,
  verificaIdentitateaCumparatorului,
} from '../identitateCumparator';

function client(peste: Partial<IdentitateCumparator> = {}): IdentitateCumparator {
  return {
    customer_type: 'business',
    cui: 'RO45123208',
    cnp: null,
    street: 'Bulevardul Clientului 5',
    city: 'Cluj-Napoca',
    county: 'Cluj',
    ...peste,
  };
}

const coduri = (c: IdentitateCumparator) =>
  verificaIdentitateaCumparatorului(c).map((e) => e.regula);

describe('clientul din fixture-ul acceptat de ANAF', () => {
  it('nu produce erori', () => {
    expect(verificaIdentitateaCumparatorului(client())).toEqual([]);
  });
});

describe('golurile reale din bază (69 din 131 fără stradă, 48 fără cod)', () => {
  it('BR-RO-080 — fără stradă', () => {
    expect(coduri(client({ street: null }))).toContain('BR-RO-080');
  });

  it('BR-RO-090 — fără localitate', () => {
    expect(coduri(client({ city: null }))).toContain('BR-RO-090');
  });

  it('BR-RO-120 — persoană juridică fără CUI', () => {
    expect(coduri(client({ cui: null }))).toContain('BR-RO-120');
  });

  it('BR-RO-120 — persoană fizică fără CNP', () => {
    expect(coduri(client({ customer_type: 'individual', cui: null }))).toContain('BR-RO-120');
  });
});

describe('tipul clientului decide ce cod e obligatoriu', () => {
  it('persoana fizică nu are nevoie de CUI', () => {
    expect(
      coduri(client({ customer_type: 'individual', cui: null, cnp: '1900101410011' }))
    ).not.toContain('BR-RO-120');
  });

  it('persoana juridică nu se salvează cu un CNP', () => {
    // Factura ia CUI-ul doar pentru PJ, deci un CNP pe o firmă n-ajunge în XML.
    expect(coduri(client({ cui: null, cnp: '1900101410011' }))).toContain('BR-RO-120');
  });
});

describe('tip necunoscut — cazul facturii deja emise', () => {
  it('acceptă oricare dintre coduri', () => {
    expect(coduri(client({ customer_type: null, cui: null, cnp: '1900101410011' }))).not.toContain(
      'BR-RO-120'
    );
    expect(coduri(client({ customer_type: null, cnp: null }))).not.toContain('BR-RO-120');
  });

  it('dar cere măcar unul', () => {
    expect(coduri(client({ customer_type: null, cui: null, cnp: null }))).toContain('BR-RO-120');
  });
});

describe('CUI-ul se verifică indiferent de tip', () => {
  it('ERRIdentif — cifra de control greșită', () => {
    // Exact eroarea primită de la ANAF: „CUI cumparator incorect".
    expect(coduri(client({ cui: 'RO45123203' }))).toContain('ERRIdentif');
  });

  it('și pe o factură care nu-și mai amintește tipul', () => {
    expect(coduri(client({ customer_type: null, cui: 'RO45123203' }))).toContain('ERRIdentif');
  });

  it('„am scris ceva care nu e CUI" ≠ „n-am scris nimic"', () => {
    const c = coduri(client({ cui: 'ABC' }));
    expect(c).toContain('BR-CO-09');
    expect(c).not.toContain('ERRIdentif');
  });
});

describe('județul', () => {
  it('BR-RO-110 — județ netraductibil', () => {
    expect(coduri(client({ county: 'Judetul Inexistent' }))).toContain('BR-RO-110');
  });

  it('lipsa județului nu e o eroare de traducere', () => {
    expect(coduri(client({ county: null }))).not.toContain('BR-RO-110');
  });
});
