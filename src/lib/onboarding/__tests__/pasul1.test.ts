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
