import { describe, expect, it } from 'vitest';

import {
  caCsv,
  caleaBucatii,
  citesteMa,
  curataNume,
  DEPOZITE_STRAINE,
  dataRomaneste,
  documentPrintabil,
  imparteInBucati,
  numeleBucatii,
  numeleDocumentului,
  PLAFON_BUCATA,
  type RezumatArhiva,
  STRATURI,
  ziua,
} from '../arhiva';

const CICLU = '2026-05-14T09:12:00.000Z';

const REZUMAT: RezumatArhiva = {
  denumire: 'Auto Ardeal SRL',
  cui: 'RO12345678',
  ciclu: CICLU,
  mese: 21,
  randuri: 4312,
  fisiere: 87,
  documente: 44,
  facturi: 12,
  bucati: 1,
  lipsuri: [],
};

describe('curataNume', () => {
  it('scoate diacriticele, ca numele să treacă prin orice sistem de fișiere', () => {
    expect(curataNume('Șerban & Țuțea SRL')).toBe('Serban Tutea SRL');
  });

  it('scoate semnele care rup căile', () => {
    expect(curataNume('a/b\\c:d*e?f')).toBe('abcdef');
  });

  it('nu lasă nume nesfârșite', () => {
    expect(curataNume('x'.repeat(500)).length).toBe(80);
  });

  it('un text numai din semne se face gol, nu aruncă', () => {
    expect(curataNume('/////')).toBe('');
  });
});

describe('numeleBucatii', () => {
  it('pune CUI-ul și numele firmei, ca arhiva să se recunoască pe un stick', () => {
    const n = numeleBucatii('RO12345678', 'Auto Ardeal SRL', CICLU, 1, 1);
    expect(n).toBe('PrimKron-arhiva - RO12345678 - Auto Ardeal SRL - 2026-05-14.zip');
  });

  it('nu scrie „partea 1 din 1" când arhiva e dintr-o bucată', () => {
    expect(numeleBucatii('RO1', 'X', CICLU, 1, 1)).not.toContain('partea');
  });

  it('numerotează bucățile când sunt mai multe', () => {
    expect(numeleBucatii('RO1', 'X', CICLU, 2, 3)).toContain('partea 2 din 3');
  });

  it('merge și fără CUI — o firmă care n-a apucat să-l completeze', () => {
    expect(numeleBucatii(null, 'Firmă nouă', CICLU, 1, 1)).toBe(
      'PrimKron-arhiva - Firma noua - 2026-05-14.zip'
    );
  });
});

describe('caleaBucatii', () => {
  it('începe cu id-ul firmei, ca toate celelalte depozite', () => {
    expect(caleaBucatii('abc-123', CICLU, 1)).toBe('abc-123/2026-05-14/partea-01.zip');
  });

  it('numerotează cu două cifre, ca ordinea alfabetică să fie și cea reală', () => {
    const cai = [1, 2, 10].map((n) => caleaBucatii('f', CICLU, n));
    expect([...cai].sort()).toEqual(cai);
  });
});

describe('caCsv', () => {
  it('pune „sep=," primul, ca Excel românesc să despartă coloanele', () => {
    expect(caCsv([{ a: 1 }]).startsWith('sep=,\n')).toBe(true);
  });

  it('scrie antetul și rândurile', () => {
    expect(caCsv([{ nume: 'Ion', varsta: 30 }])).toBe('sep=,\nnume,varsta\nIon,30\n');
  });

  it('închide între ghilimele ce conține virgulă și dublează ghilimelele', () => {
    const csv = caCsv([{ obs: 'a, b' }, { obs: 'zice "da"' }]);
    expect(csv).toContain('"a, b"');
    expect(csv).toContain('"zice ""da"""');
  });

  it('închide între ghilimele ce conține rând nou', () => {
    expect(caCsv([{ obs: 'primul\nal doilea' }])).toContain('"primul\nal doilea"');
  });

  it('turtește câmpurile compuse în JSON — de asta există și copia JSON', () => {
    expect(caCsv([{ date: { a: 1 } }])).toContain('"{""a"":1}"');
  });

  it('scrie gol pentru lipsă, nu „null" — „null" arată ca o valoare', () => {
    expect(caCsv([{ a: null, b: undefined, c: 0 }])).toBe('sep=,\na,b,c\n,,0\n');
  });

  it('adună coloanele din toate rândurile, nu doar din primul', () => {
    // Un rând mai vechi poate să n-aibă o coloană adăugată ulterior. Dacă am
    // citi antetul doar din primul rând, coloana aia ar dispărea din arhivă.
    const csv = caCsv([{ a: 1 }, { a: 2, b: 3 }]);
    expect(csv.split('\n')[1]).toBe('a,b');
    expect(csv.split('\n')[2]).toBe('1,');
  });

  it('o masă goală dă un fișier gol, nu aruncă', () => {
    expect(caCsv([])).toBe('sep=,\n');
  });
});

describe('documentPrintabil', () => {
  const doc = {
    numar: 'CC-2026-0018',
    tip: 'Contract cadru',
    data: '2026-03-04',
    corp_html: '<h1>Contract</h1><p>Text</p>',
  };

  it('păstrează corpul înghețat la semnare, neatins', () => {
    expect(documentPrintabil(doc)).toContain('<h1>Contract</h1><p>Text</p>');
  });

  it('e o pagină de sine stătătoare — se deschide cu dublu-clic', () => {
    const html = documentPrintabil(doc);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('@page');
  });

  it('antetul pus de noi nu se tipărește pe hârtia clientului', () => {
    expect(documentPrintabil(doc)).toContain('@media print { .primkron-antet { display: none; } }');
  });

  it('un document fără corp spune asta, nu iese pagină albă', () => {
    expect(documentPrintabil({ ...doc, corp_html: null })).toContain('nu are corp salvat');
  });

  it('numărul documentului nu poate injecta cod în antet', () => {
    const html = documentPrintabil({ ...doc, numar: '<script>rau()</script>' });
    expect(html).not.toContain('<script>rau()</script>');
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('numeleDocumentului', () => {
  it('folosește numărul și tipul', () => {
    expect(
      numeleDocumentului(
        { numar: 'CC-2026-0018', tip: 'Contract cadru', data: null, corp_html: null },
        'id'
      )
    ).toBe('CC-2026-0018 - Contract cadru.html');
  });

  it('un document fără număr primește totuși un nume, nu „.html"', () => {
    expect(
      numeleDocumentului(
        { numar: null, tip: null, data: null, corp_html: null },
        '9f8e7d6c-0000-0000-0000-000000000000'
      )
    ).toBe('document-9f8e7d6c.html');
  });
});

describe('imparteInBucati', () => {
  it('lasă totul într-o bucată când încape', () => {
    const b = imparteInBucati(
      [
        { nume: 'a', marime: 10 },
        { nume: 'b', marime: 10 },
      ],
      100
    );
    expect(b.length).toBe(1);
  });

  it('taie când s-ar depăși plafonul', () => {
    const b = imparteInBucati(
      [
        { nume: 'a', marime: 60 },
        { nume: 'b', marime: 60 },
        { nume: 'c', marime: 10 },
      ],
      100
    );
    expect(b.map((x) => x.map((y) => y.nume))).toEqual([['a'], ['b', 'c']]);
  });

  it('nu pierde nicio intrare — asta e tot rostul arhivei', () => {
    const intrari = Array.from({ length: 37 }, (_, i) => ({ nume: `f${i}`, marime: 7 }));
    const toate = imparteInBucati(intrari, 20).flat();
    expect(toate.length).toBe(37);
    expect(toate.map((x) => x.nume)).toEqual(intrari.map((x) => x.nume));
  });

  it('un fișier mai mare decât plafonul pleacă singur, nu se taie și nu se pierde', () => {
    const b = imparteInBucati(
      [
        { nume: 'mic', marime: 5 },
        { nume: 'urias', marime: 900 },
        { nume: 'mic2', marime: 5 },
      ],
      100
    );
    expect(b.map((x) => x.map((y) => y.nume))).toEqual([['mic'], ['urias'], ['mic2']]);
  });

  it('o listă goală dă zero bucăți, nu una goală', () => {
    expect(imparteInBucati([], 100)).toEqual([]);
  });

  it('plafonul implicit stă sub limita de încărcare de 50 MB', () => {
    expect(PLAFON_BUCATA).toBeLessThan(50 * 1024 * 1024);
  });
});

describe('ziua și dataRomaneste', () => {
  it('ziua e ISO scurt', () => {
    expect(ziua('2026-08-12T23:50:00.000Z')).toBe('2026-08-12');
  });

  it('data se scrie ca un om', () => {
    expect(dataRomaneste('2026-08-12T10:00:00.000Z')).toBe('12 august 2026');
  });
});

describe('citesteMa', () => {
  it('spune data ștergerii, la 90 de zile de la începutul numărătorii', () => {
    // 14 mai + 90 de zile = 12 august
    expect(citesteMa(REZUMAT)).toContain('se șterg\ndefinitiv pe 12 august 2026');
  });

  it('spune de când n-are abonament', () => {
    expect(citesteMa(REZUMAT)).toContain('din 14 mai 2026');
  });

  it('explică fiecare folder', () => {
    const t = citesteMa(REZUMAT);
    for (const folder of ['date/', 'date-json/', 'fisiere/', 'documente/', 'documente/facturi/']) {
      expect(t).toContain(folder);
    }
  });

  it('avertizează să nu se șteargă rândul „sep=," din CSV', () => {
    expect(citesteMa(REZUMAT)).toContain('Nu-l ștergeți');
  });

  it('numește legea care îl obligă pe dealer să păstreze actele', () => {
    expect(citesteMa(REZUMAT)).toContain('Legea 82/1991 art. 25');
  });

  it('spune că plata face arhiva să dispară — altfel omul crede că a pierdut-o', () => {
    expect(citesteMa(REZUMAT)).toContain('nu se șterge nimic');
  });

  it('nu pomenește bucăți când arhiva e dintr-una singură', () => {
    expect(citesteMa(REZUMAT)).not.toContain('bucăți');
  });

  it('spune să se dezarhiveze toate bucățile în același folder', () => {
    expect(citesteMa({ ...REZUMAT, bucati: 3 })).toContain(
      'Arhiva are 3 bucăți. Dezarhivați-le pe toate în același folder.'
    );
  });

  it('scrie pe față ce NU e în arhivă — o lipsă tăcută e mai rea decât una spusă', () => {
    const t = citesteMa({ ...REZUMAT, lipsuri: ['Facturile nu au copie tipăribilă.'] });
    expect(t).toContain('CE NU E ÎN ARHIVĂ');
    expect(t).toContain('Facturile nu au copie tipăribilă.');
  });

  it('nu pune titlul „ce nu e în arhivă" când nu lipsește nimic', () => {
    expect(citesteMa(REZUMAT)).not.toContain('CE NU E ÎN ARHIVĂ');
  });

  it('dă o adresă de contact', () => {
    expect(citesteMa(REZUMAT)).toContain('contact@primkron.ro');
  });
});

describe('listele de depozite și straturi', () => {
  it('depozitele noastre nu intră în arhiva dealerului', () => {
    expect(DEPOZITE_STRAINE).toContain('primkron-assets');
    // Fără asta, fiecare arhivă nouă ar înghiți-o pe cea veche.
    expect(DEPOZITE_STRAINE).toContain('arhive-dealeri');
  });

  it('cele trei straturi din specificație', () => {
    expect([...STRATURI]).toEqual(['date', 'fisiere', 'documente']);
  });
});
