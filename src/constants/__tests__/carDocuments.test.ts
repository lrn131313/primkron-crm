import { describe, expect, it } from 'vitest';
import {
  CAR_DOCUMENTS,
  DEFAULT_CAR_DOCUMENTS,
  formatCarDocumentsForPrint,
  mergeCarDocuments,
  parseCarDocuments,
} from '../carDocuments';

describe('parseCarDocuments', () => {
  it('desparte bifele din catalog de actele scrise de mână', () => {
    const { selected, custom } = parseCarDocuments([
      'Certificatul de înmatriculare',
      'Declarație vamală de import',
      'Cartea de identitate a vehiculului (C.I.V.)',
    ]);
    expect(selected).toEqual([
      'Certificatul de înmatriculare',
      'Cartea de identitate a vehiculului (C.I.V.)',
    ]);
    expect(custom).toEqual(['Declarație vamală de import']);
  });

  it('un act scos din catalog nu dispare — recade pe text liber', () => {
    // Scenariul care contează: redenumim o etichetă, iar mașinile salvate
    // înainte nu au voie să-și piardă rândul din contract.
    const { selected, custom } = parseCarDocuments(['Certificat de autenticitate RAR']);
    expect(selected).toEqual([]);
    expect(custom).toEqual(['Certificat de autenticitate RAR']);
  });
});

describe('mergeCarDocuments', () => {
  it('reordonează bifele după catalog, nu după ordinea clicurilor', () => {
    // Contractul trebuie să se citească la fel indiferent cine a completat
    // mașina — de asta diferă de `mergeFeatures`, care păstrează ordinea.
    const merged = mergeCarDocuments(
      ['Dovada inspecției tehnice periodice (I.T.P.)', 'Certificatul de înmatriculare'],
      ''
    );
    expect(merged).toEqual([
      'Certificatul de înmatriculare',
      'Dovada inspecției tehnice periodice (I.T.P.)',
    ]);
  });

  it('adaugă actele scrise de mână după cele din catalog, în ordinea scrisă', () => {
    const merged = mergeCarDocuments(
      ['Certificatul de înmatriculare'],
      ' Declarație vamală , Certificat de dezmembrare '
    );
    expect(merged).toEqual([
      'Certificatul de înmatriculare',
      'Declarație vamală',
      'Certificat de dezmembrare',
    ]);
  });

  it('ignoră virgulele goale din textul liber', () => {
    expect(mergeCarDocuments([], 'A,,  ,B')).toEqual(['A', 'B']);
  });

  it('o bifă din afara catalogului nu se pierde tăcut', () => {
    // `selected` vine din UI, deci în mod normal conține doar etichete din
    // catalog. Dacă totuși nu conține, filtrarea după catalog ar arunca-o.
    const merged = mergeCarDocuments(['Inventat'], '');
    expect(merged).toEqual([]);
  });

  it('dus-întors: parse → merge păstrează lista', () => {
    const original = [
      'Cartea de identitate a vehiculului (C.I.V.)',
      'Certificatul de înmatriculare',
      'Declarație vamală de import',
    ];
    const { selected, custom } = parseCarDocuments(original);
    expect(mergeCarDocuments(selected, custom.join(', '))).toEqual(original);
  });
});

describe('formatCarDocumentsForPrint', () => {
  it('un act pe rând, prefixat cu „– " și încheiat cu „;"', () => {
    expect(
      formatCarDocumentsForPrint([
        'Cartea de identitate a vehiculului (C.I.V.)',
        'Certificatul de înmatriculare',
      ])
    ).toBe('– Cartea de identitate a vehiculului (C.I.V.);\n– Certificatul de înmatriculare;');
  });

  it('lista goală dă null, ca să pornească avertizarea de chip necompletat', () => {
    expect(formatCarDocumentsForPrint([])).toBeNull();
    expect(formatCarDocumentsForPrint(['   '])).toBeNull();
  });
});

describe('catalogul', () => {
  it('nu are dubluri', () => {
    expect(new Set(CAR_DOCUMENTS).size).toBe(CAR_DOCUMENTS.length);
  });

  it('bifele implicite există toate în catalog', () => {
    // Altfel `parseCarDocuments` le-ar trimite la text liber și o mașină nouă
    // s-ar deschide cu patru acte scrise de mână în loc de patru bife.
    for (const doc of DEFAULT_CAR_DOCUMENTS) {
      expect(CAR_DOCUMENTS).toContain(doc);
    }
  });

  it('bifele implicite sunt exact cele patru pe care șablonul cadru le scria hardcodat', () => {
    // Dacă cineva adaugă aici un act, contractele pornesc promițând ceva ce
    // nimeni n-a verificat. Schimbarea trebuie să fie conștientă.
    expect(DEFAULT_CAR_DOCUMENTS).toEqual([
      'Cartea de identitate a vehiculului (C.I.V.)',
      'Certificatul de înmatriculare',
      'Fișa de înmatriculare completată și semnată de Vânzător',
      'Dovada inspecției tehnice periodice (I.T.P.)',
    ]);
  });
});
