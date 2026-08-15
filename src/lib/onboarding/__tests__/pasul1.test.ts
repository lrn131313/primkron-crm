import { describe, expect, it } from 'vitest';
import {
  campuriLipsaPasul1,
  imbinaDateleRegistrului,
  pasul1EGata,
  step1Schema,
  valorileDeStartPasul1,
} from '../pasul1';

/**
 * Poarta decide dacă omul vede pasul 1 sau e trimis direct la pasul 2.
 *
 * S-a stricat de două ori, în două feluri diferite:
 *
 *  1. Avea lista ei de câmpuri, scrisă de mână — verifica 2 din 8. De când
 *     datele firmei vin de la înregistrare, alea două erau pline din start,
 *     deci formularul nu se mai arăta, iar telefonul şi judeţul rămâneau goale.
 *  2. Chiar reparată, trecea peste pasul 1 când registrul nimerea toate
 *     câmpurile — dar registrul poate avea date VECHI, care se tipăresc pe
 *     contracte fără ca cineva să se fi uitat la ele.
 *
 * Testele sunt scrise pe rândul REAL din bază care a produs saltul.
 */

/** Ce scrie provizionarea imediat după plată: firma din registru, atât. */
const randulDeLaInregistrare = {
  company_name: 'IONEMIR SRL',
  cui: 'RO3045384',
  reg_commerce: 'J08/168/1993',
  vat_payer: false,
  phone: '', // registrul nu dă telefon
  email: '',
  address: 'Str. Alba, Nr. 9',
  city: 'Municipiul Braşov',
  county: 'Braşov',
  postal_code: '2200',
  website: '',
};

/** Acelaşi rând, după ce omul a completat ce lipsea. */
const randComplet = {
  ...randulDeLaInregistrare,
  phone: '0745144859',
  email: 'contact@ionemir.ro',
  // Registrul NU dă capitalul social — verificat în `lookup-cui`, nu există
  // câmpul. Deci se scrie de mână de fiecare dată, ca telefonul.
  capital_social: 200,
};

describe('step1Schema', () => {
  it('NU declară gata rândul scris la înregistrare — telefonul lipseşte', () => {
    expect(step1Schema.safeParse(randulDeLaInregistrare).success).toBe(false);
  });

  it('spune exact ce lipseşte: capital social, telefon şi email', () => {
    // Ordinea e cea de pe ecran, nu ordinea erorilor — capitalul social stă
    // lângă nr. de reg. comerţ, deci apare înaintea telefonului.
    expect(campuriLipsaPasul1(randulDeLaInregistrare)).toEqual([
      'capital_social',
      'phone',
      'email',
    ]);
  });

  it('trece când sunt completate toate câmpurile cu stea', () => {
    expect(step1Schema.safeParse(randComplet).success).toBe(true);
    expect(campuriLipsaPasul1(randComplet)).toEqual([]);
  });

  it('acceptă judeţul cu sedila registrului — altfel ar cere o realegere degeaba', () => {
    expect(step1Schema.safeParse({ ...randComplet, county: 'Braşov' }).success).toBe(true);
  });

  it('respinge un judeţ inventat', () => {
    expect(step1Schema.safeParse({ ...randComplet, county: 'Transilvania' }).success).toBe(false);
  });

  it('respinge CUI-ul provizoriu pus la ciocnire', () => {
    const cuTemp = { ...randComplet, cui: 'TEMP_fc4981de-1d3a-488d-bb18-60276288f231' };
    expect(step1Schema.safeParse(cuTemp).success).toBe(false);
  });

  it('enumeră golurile în ordinea de pe ecran, nu în ordinea erorilor', () => {
    const gol = { ...randComplet, company_name: '', city: '', phone: '' };
    expect(campuriLipsaPasul1(gol)).toEqual(['company_name', 'phone', 'city']);
  });

  it('🟥 cere capitalul social — se tipăreşte pe fiecare factură a unui SRL', () => {
    // Legea 31/1990 art. 74. Validatorul ANAF acceptă factura şi fără el
    // (măsurat 9 aug 2026 pe validatorul public: XML fără capital → „ok"),
    // dar factura e un act legal, nu doar un fişier pentru ANAF.
    const faraCapital = { ...randComplet, capital_social: null };
    expect(step1Schema.safeParse(faraCapital).success).toBe(false);
    expect(campuriLipsaPasul1(faraCapital)).toEqual(['capital_social']);
  });

  it('🟥 cere nr. de la Registrul Comerţului — acelaşi articol de lege', () => {
    // Ăsta era `optional()`. ANAF îl acceptă lipsă, legea nu.
    const faraRegCom = { ...randComplet, reg_commerce: '' };
    expect(step1Schema.safeParse(faraRegCom).success).toBe(false);
    expect(campuriLipsaPasul1(faraRegCom)).toEqual(['reg_commerce']);
  });

  it('un capital social de zero e refuzat, nu tratat ca gol', () => {
    // Zero pe bani înseamnă „nesetat" în tot CRM-ul, dar aici ar fi şi o
    // minciună juridică: nicio societate nu are capital zero.
    expect(step1Schema.safeParse({ ...randComplet, capital_social: 0 }).success).toBe(false);
  });
});

/**
 * 🟥 Rândul de mai jos NU e inventat. E copiat din ce a scris chiar
 * `provision_self_serve_dealership` — funcţia care naşte dealerul imediat după
 * plată — rulată pe 9 aug 2026 într-o probă anulată la final (nimic n-a rămas
 * în bază).
 *
 * De ce contează că e copiat şi nu scris de mână: rândul de mai sus, din
 * testele vechi, avea `email: ''`. Provizionarea pune ACOLO adresa contului.
 * Un test care ghiceşte datele ar fi trecut la fel de bine cu poarta stricată.
 */
const randMasuratDupaPlata = {
  company_name: 'PROBA PAS1 SRL',
  cui: 'RO9988776',
  reg_commerce: 'J08/1/2020',
  vat_payer: false,
  phone: '', // registrul nu dă telefon
  capital_social: null, // nici capitalul social — nu e în răspunsul registrului
  email: 'proba-pas1@example.test', // adresa contului, pusă de provizionare
  address: 'Str. Proba, Nr. 1',
  city: 'Municipiul Braşov',
  county: 'Braşov', // ş cu sedilă (U+015F), cum vine din registru
  postal_code: '500001',
  website: '',
};

describe('rândul real scris de provizionare, după plată', () => {
  it('aterizează pe PASUL 1', () => {
    // Măsurat în bază: `step_company_info = false`, `completed_steps = 0`.
    //
    // Aici se închid DOUĂ lacăte deodată, şi e bine să ştii care ţine:
    //  · telefonul lipseşte (provizionarea nu citeşte niciun `telefon` din
    //    datele de la registru — l-am citit în funcţie, cheia nu există);
    //  · steagul de confirmare e `false`.
    // Pe rândul ăsta primul lacăt e cel care ţine. Al doilea e plasa pentru
    // ziua în care registrul ar începe să dea şi telefon — cazul ăla e probat
    // separat, mai jos, cu `pasul1EGata(randComplet, false)`.
    expect(pasul1EGata(randMasuratDupaPlata, false)).toBe(false);
  });

  it('cere capitalul social şi telefonul — restul l-a adus registrul', () => {
    expect(campuriLipsaPasul1(randMasuratDupaPlata)).toEqual(['capital_social', 'phone']);
  });

  it('🟥 când registrul dă PUŢIN, cere tot ce lipseşte — nu doar telefonul', () => {
    // Rândul de mai sus e un caz norocos, nu regula: registrul nu dă aceleaşi
    // câmpuri pentru toate firmele (observaţie owner, 9 aug 2026). Unele vin
    // fără adresă, fără judeţ, fără nr. de reg. comerţ.
    //
    // Poarta nu are voie să aibă o listă a ei de câmpuri — întreabă schema
    // formularului. Aşa se adaptează singură la cât de sărac e rândul.
    const dinRegistruSarac = {
      ...randMasuratDupaPlata,
      address: '',
      city: '',
      county: '',
      postal_code: '',
      reg_commerce: '',
    };

    expect(pasul1EGata(dinRegistruSarac, false)).toBe(false);
    expect(campuriLipsaPasul1(dinRegistruSarac)).toEqual([
      'reg_commerce',
      'capital_social',
      'phone',
      'address',
      'city',
      'county',
    ]);
  });

  it('firma care are TOTUL de la registru tot nu sare pasul', () => {
    // Cazul opus: registrul nimereşte până şi telefonul. Atunci lacătul
    // câmpurilor nu mai are ce prinde — rămâne doar cel al confirmării.
    const totDeLaRegistru = { ...randMasuratDupaPlata, phone: '0268123456', capital_social: 200 };

    expect(campuriLipsaPasul1(totDeLaRegistru)).toEqual([]);
    expect(pasul1EGata(totDeLaRegistru, false)).toBe(false);
  });

  it('judeţul cu sedilă e primit, nu cerut din nou', () => {
    // Fără potrivirea care iartă sedila, „Braşov" de la registru n-ar fi egal
    // cu „Brașov" din lista noastră, iar omul ar fi trimis să realeagă un
    // judeţ care se vede deja completat pe ecran.
    expect(campuriLipsaPasul1(randMasuratDupaPlata)).not.toContain('county');
  });
});

describe('pasul1EGata', () => {
  it('🟥 NU sare pasul când datele sunt complete dar nimeni nu le-a confirmat', () => {
    // Ăsta e chiar cazul de după plată: registrul a nimerit tot, dar omul
    // n-a văzut niciodată ecranul. Datele se tipăresc pe contracte.
    expect(pasul1EGata(randComplet, false)).toBe(false);
  });

  it('sare pasul abia după ce omul a apăsat Continuă', () => {
    expect(pasul1EGata(randComplet, true)).toBe(true);
  });

  it('NU sare pasul dacă steagul e pus dar datele s-au golit între timp', () => {
    expect(pasul1EGata({ ...randComplet, phone: '' }, true)).toBe(false);
  });

  /* Marcajele inventate (`Companie nouă`, `TEMP_…`) au plecat pe 13 aug 2026:
     firma se naşte cu rubrica GOALĂ, iar o poartă din bază nu mai lasă un CUI
     inventat să intre. Ce rămâne de păzit e forma CUI-ului — un şir care nu e
     un CUI nu trece de pasul 1, oricine l-ar fi scris acolo. */
  it('NU sare pasul dacă în rubrica de CUI stă altceva decât un CUI', () => {
    expect(pasul1EGata({ ...randComplet, cui: 'TEMP_abc' }, true)).toBe(false);
    expect(pasul1EGata({ ...randComplet, cui: 'nu-i CUI' }, true)).toBe(false);
  });

  it('nu crapă pe rând lipsă', () => {
    expect(pasul1EGata(null, true)).toBe(false);
    expect(pasul1EGata(undefined, false)).toBe(false);
  });
});

/**
 * Cu ce valori se deschide formularul.
 *
 * Regula, într-o propoziţie: **un câmp gol se vede că trebuie completat; un
 * câmp care pare completat te face să treci peste el.** De aceea valorile care
 * nu sunt răspunsuri, ci semne că răspunsul lipseşte, nu se arată deloc.
 */
describe('valorileDeStartPasul1', () => {
  const randDinBaza = {
    company_name: 'ARTMEN DESFACERE SRL',
    cui: 'RO231579',
    reg_commerce: 'J12/4058/1991',
    capital_social: 200,
    vat_payer: false,
    phone: '0264123456',
    email: 'contact@artmen.ro',
    address: 'P-ța Republicii 43',
    city: 'Turda',
    county: 'Cluj',
    postal_code: '401103',
    website: '',
  };

  it('duce în formular tot ce e deja în bază', () => {
    expect(valorileDeStartPasul1(randDinBaza, { aConfirmat: true })).toEqual(randDinBaza);
  });

  /* 🟥 Se citea din bază şi se arunca pe drum. Omul îl scria, salva, se
     întorcea — şi găsea rubrica goală şi galbenă, deşi valoarea era salvată. */
  it('nu mai pierde capitalul social între paşi', () => {
    const v = valorileDeStartPasul1(randDinBaza, { aConfirmat: true });
    expect(v.capital_social).toBe(200);
  });

  it('lasă capitalul social gol când chiar lipseşte', () => {
    const v = valorileDeStartPasul1({ ...randDinBaza, capital_social: null }, { aConfirmat: true });
    expect(v.capital_social).toBeNull();
  });

  /* Nu se mai ascunde nimic din denumire sau CUI: începând cu 13 aug 2026 nu
     mai există marcaje inventate de ascuns, iar ce scrie acolo e scris de om.
     A ascunde valoarea LUI ar fi acum bugul, nu reparaţia. */
  it('arată denumirea şi CUI-ul aşa cum sunt în bază', () => {
    const v = valorileDeStartPasul1(randDinBaza, { aConfirmat: false });
    expect(v.company_name).toBe('ARTMEN DESFACERE SRL');
    expect(v.cui).toBe('RO231579');
  });

  /**
   * 🟥 Adresa de e-mail a FIRMEI, nu cea cu care se loghează omul.
   *
   * La naşterea firmei, `dealerships.email` primeşte adresa de logare — n-avem
   * alta. Arătată în rubrica „Email companie", pare completată, omul trece
   * peste, şi adresa lui personală se tipăreşte pe antetul facturilor.
   */
  describe('adresa de e-mail a firmei', () => {
    it('nu porneşte cu adresa de logare, cât timp omul n-a confirmat pasul', () => {
      const v = valorileDeStartPasul1(
        { ...randDinBaza, email: 'ion@gmail.com' },
        { aConfirmat: false, emailDeLogare: 'ion@gmail.com' }
      );
      expect(v.email).toBe('');
    });

    /* După confirmare, valoarea din bază e ALEGEREA lui. Un dealer mic chiar
       poate folosi aceeaşi adresă şi la logare, şi pe facturi — a golit-o o
       dată ar fi la fel de rău ca a păstrat-o pe a noastră. */
    it('o păstrează după ce omul a confirmat pasul, chiar dacă e aceeaşi', () => {
      const v = valorileDeStartPasul1(
        { ...randDinBaza, email: 'ion@gmail.com' },
        { aConfirmat: true, emailDeLogare: 'ion@gmail.com' }
      );
      expect(v.email).toBe('ion@gmail.com');
    });

    it('nu atinge o adresă de firmă care chiar e diferită', () => {
      const v = valorileDeStartPasul1(randDinBaza, {
        aConfirmat: false,
        emailDeLogare: 'ion@gmail.com',
      });
      expect(v.email).toBe('contact@artmen.ro');
    });

    it('nu crapă când nu ştim adresa de logare', () => {
      const v = valorileDeStartPasul1(randDinBaza, { aConfirmat: false });
      expect(v.email).toBe('contact@artmen.ro');
    });
  });

  /* Ce iese de aici intră direct în poarta de mai jos. Dacă cele două n-ar fi
     de acord, omul ar vedea un formular complet şi ar fi trimis înapoi la el. */
  it('ce iese de aici trece de poarta pasului 1', () => {
    const v = valorileDeStartPasul1(randDinBaza, { aConfirmat: true });
    expect(campuriLipsaPasul1(v)).toEqual([]);
    expect(pasul1EGata(v, true)).toBe(true);
  });
});

/**
 * Ce ia formularul de la ANAF şi ce lasă în pace.
 *
 * Butonul „Verifică și completează automat" promitea ajutor şi ştergea muncă:
 * scria peste TOT formularul, inclusiv cu şiruri goale. Dacă ANAF n-avea
 * e-mail, rubrica tocmai completată de om se golea.
 *
 * Regula ownerului (13 aug 2026): „facem după cum completează owner-ul, şi
 * dacă ANAF găseşte o variantă diferită ar trebui să-l înştiinţeze şi
 * owner-ul să aprobe sau nu, că el ştie varianta corectă."
 */
describe('imbinaDateleRegistrului', () => {
  const deLaAnaf = {
    company_name: 'ARTMEN DESFACERE DIFERITE PRODUSE SRL',
    cui: '231579',
    reg_commerce: 'J12/4058/1991',
    vat_payer: false,
    phone: '0264311234',
    email: 'contact@artmen.ro',
    address: 'P-ța Republicii 43',
    city: 'Turda',
    county: 'Cluj',
    postal_code: '401103',
  };

  it('completează un formular gol', () => {
    const r = imbinaDateleRegistrului({}, deLaAnaf);

    expect(r.nepotriviri).toEqual([]);
    const completate = Object.fromEntries(r.completate.map((c) => [c.camp, c.valoare]));
    expect(completate.company_name).toBe('ARTMEN DESFACERE DIFERITE PRODUSE SRL');
    expect(completate.city).toBe('Turda');
    expect(completate.county).toBe('Cluj');
  });

  /* 🟥 Inima reparaţiei. Ce a scris omul rămâne al lui. */
  it('NU scrie peste ce a scris omul — îi arată diferenţa', () => {
    const r = imbinaDateleRegistrului(
      { address: 'Str. Nouă 10', city: 'Turda' },
      { ...deLaAnaf, address: 'P-ța Republicii 43' }
    );

    expect(r.completate.map((c) => c.camp)).not.toContain('address');
    const dif = r.nepotriviri.find((n) => n.camp === 'address');
    expect(dif).toMatchObject({
      alOmului: 'Str. Nouă 10',
      alRegistrului: 'P-ța Republicii 43',
      eticheta: 'Adresă',
    });
  });

  it('tace acolo unde omul şi registrul spun acelaşi lucru', () => {
    const r = imbinaDateleRegistrului({ city: 'Turda' }, deLaAnaf);
    expect(r.nepotriviri.map((n) => n.camp)).not.toContain('city');
    expect(r.completate.map((c) => c.camp)).not.toContain('city');
  });

  /* 🟥 Cazul care ştergea date: ANAF n-are e-mail, omul are. */
  it('nu goleşte o rubrică doar fiindcă registrul n-o ştie', () => {
    const r = imbinaDateleRegistrului({ email: 'eu@firma.ro' }, { ...deLaAnaf, email: '' });

    expect(r.completate.map((c) => c.camp)).not.toContain('email');
    expect(r.nepotriviri.map((n) => n.camp)).not.toContain('email');
  });

  it('nu ia drept telefon un ciot de câteva cifre', () => {
    const r = imbinaDateleRegistrului({}, { ...deLaAnaf, phone: '0264' });
    expect(r.completate.map((c) => c.camp)).not.toContain('phone');
  });

  it('primeşte judeţul scris cu sedilă sau cu „Judeţul" în faţă', () => {
    const r = imbinaDateleRegistrului({}, { ...deLaAnaf, county: 'Judeţul Braşov' });
    const judet = r.completate.find((c) => c.camp === 'county');
    expect(judet?.valoare).toBe('Brașov');
  });

  /**
   * 🟥 „Plătitor de TVA" nu se completează niciodată tăcut.
   *
   * Un „da/nu" n-are cum să fie gol, deci n-ai cum să ştii dacă „nu" e un
   * răspuns sau o rubrică neatinsă. Iar greşeala costă: un „RO" pus în faţa
   * CUI-ului ajunge tipărit pe facturi ca declaraţie de TVA.
   */
  describe('plătitor de TVA', () => {
    it('se ARATĂ, nu se aplică, atunci când ANAF spune altceva', () => {
      const r = imbinaDateleRegistrului({ vat_payer: false }, { ...deLaAnaf, vat_payer: true });

      expect(r.completate.map((c) => c.camp)).not.toContain('vat_payer');
      expect(r.nepotriviri.find((n) => n.camp === 'vat_payer')).toMatchObject({
        alOmului: 'nu',
        alRegistrului: 'da',
        valoare: true,
      });
    });

    it('tace când sunt de acord', () => {
      const r = imbinaDateleRegistrului({ vat_payer: false }, { ...deLaAnaf, vat_payer: false });
      expect(r.nepotriviri.map((n) => n.camp)).not.toContain('vat_payer');
    });

    it('nu spune nimic dacă registrul n-are răspuns', () => {
      const r = imbinaDateleRegistrului({ vat_payer: true }, { ...deLaAnaf, vat_payer: null });
      expect(r.nepotriviri.map((n) => n.camp)).not.toContain('vat_payer');
    });
  });
});
