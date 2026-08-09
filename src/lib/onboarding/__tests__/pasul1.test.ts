import { describe, expect, it } from 'vitest';
import { campuriLipsaPasul1, pasul1EGata, step1Schema } from '../pasul1';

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
};

describe('step1Schema', () => {
  it('NU declară gata rândul scris la înregistrare — telefonul lipseşte', () => {
    expect(step1Schema.safeParse(randulDeLaInregistrare).success).toBe(false);
  });

  it('spune exact ce lipseşte: telefon şi email', () => {
    expect(campuriLipsaPasul1(randulDeLaInregistrare)).toEqual(['phone', 'email']);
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
  phone: '', // registrul nu dă telefon — singurul gol adevărat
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

  it('cere exact telefonul — restul l-a adus registrul', () => {
    expect(campuriLipsaPasul1(randMasuratDupaPlata)).toEqual(['phone']);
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
    expect(campuriLipsaPasul1(dinRegistruSarac)).toEqual(['phone', 'address', 'city', 'county']);
  });

  it('firma care are TOTUL de la registru tot nu sare pasul', () => {
    // Cazul opus: registrul nimereşte până şi telefonul. Atunci lacătul
    // câmpurilor nu mai are ce prinde — rămâne doar cel al confirmării.
    const totDeLaRegistru = { ...randMasuratDupaPlata, phone: '0268123456' };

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

  it('NU sare pasul pe marcajele provizorii de la provizionare', () => {
    expect(pasul1EGata({ ...randComplet, company_name: 'Companie nouă' }, true)).toBe(false);
    expect(pasul1EGata({ ...randComplet, cui: 'TEMP_abc' }, true)).toBe(false);
  });

  it('nu crapă pe rând lipsă', () => {
    expect(pasul1EGata(null, true)).toBe(false);
    expect(pasul1EGata(undefined, false)).toBe(false);
  });
});
