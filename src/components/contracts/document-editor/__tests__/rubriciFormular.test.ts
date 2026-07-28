import { describe, expect, it } from 'vitest';
import { buildResolver } from '@/components/contracts/document-editor/documentVariablesContext';
import type { Contract } from '@/hooks/useContracts';
import { RUBRICA_NEAPLICABILA, RUBRICA_NEAPLICABILA_SCURTA } from '@/lib/documentFieldMarkers';

/**
 * Regulile rubricilor de pe formularele tipizate.
 *
 * Un formular oficial are perechi de rubrici — „Subsemnatul(a)" pentru omul care
 * cumpără în nume propriu, „Subscrisa" pentru firmă — și se completează doar
 * cea potrivită. Cealaltă rămâne punctată, cum e tipărită. La fel, „bl./sc./
 * et./ap." rămân punctate pentru cine stă la casă: acolo nu lipsește o
 * informație, pur și simplu nu există bloc.
 *
 * Ambele reguli au fost încălcate în versiuni anterioare, în feluri opuse: o
 * dată firma s-a tipărit în rubrica omului, altă dată rubricile goale au ieșit
 * cu „—", adică „nu știm" — o afirmație falsă despre cineva care locuiește la
 * casă.
 */

const CLIENT_PF = {
  id: 'c1',
  customer_type: 'individual',
  first_name: 'Andrei',
  last_name: 'Ionescu',
  company_name: null,
  street: 'Aviatorilor',
  street_number: '12',
  building: 'A',
  staircase: '2',
  floor: '3',
  apartment: '15',
  city: 'București',
  county: 'București',
  postal_code: '011853',
  representative_first_name: null,
  representative_last_name: null,
} as unknown as NonNullable<Contract['customer']>;

const CLIENT_PJ = {
  ...CLIENT_PF,
  customer_type: 'business',
  company_name: 'Control Pozitiv Auto SRL',
  representative_first_name: 'Maria',
  representative_last_name: 'Georgescu',
} as unknown as NonNullable<Contract['customer']>;

const contractCu = (customer: NonNullable<Contract['customer']>): Contract =>
  ({ document_type: 'cvc_national', status: 'draft', customer, car: null }) as unknown as Contract;

const rezolva = (customer: NonNullable<Contract['customer']>) =>
  buildResolver(contractCu(customer), null, null, null);

describe('rubricile pereche ale cumpărătorului', () => {
  it('la persoană fizică se completează omul, firma rămâne punctată', () => {
    const r = rezolva(CLIENT_PF);
    expect(r('customer', 'individual_name')).toBe('Andrei Ionescu');
    expect(r('customer', 'company_name')).toBe(RUBRICA_NEAPLICABILA);
  });

  it('la firmă se completează firma, rubrica omului rămâne punctată', () => {
    // Regresia păzită: reprezentanta scrisă la „Subsemnatul(a)" făcea actul să
    // arate ca și cum ar fi DOI dobânditori — ea și firma. Actul se depune la
    // fisc pentru înmatriculare și pentru impozitul auto.
    const r = rezolva(CLIENT_PJ);
    expect(r('customer', 'company_name')).toBe('Control Pozitiv Auto SRL');
    expect(r('customer', 'individual_name')).toBe(RUBRICA_NEAPLICABILA);
  });

  it('exact una dintre cele două rubrici e completată, niciodată amândouă', () => {
    for (const client of [CLIENT_PF, CLIENT_PJ]) {
      const r = rezolva(client);
      const completate = (['individual_name', 'company_name'] as const).filter(
        (camp) => r('customer', camp) !== RUBRICA_NEAPLICABILA
      );
      expect(completate).toHaveLength(1);
    }
  });

  it('numele reprezentantei apare o singură dată pe formular', () => {
    // „Subsemnatul(a)" trebuie să tacă la firmă, ca să rămână doar la
    // „reprezentată prin".
    const r = rezolva(CLIENT_PJ);
    expect(r('customer', 'individual_name')).not.toContain('Maria');
    expect(r('customer', 'representative_name')).toBe('Maria Georgescu');
  });
});

describe('căsuțele înguste de adresă', () => {
  it('completate, ies ca atare', () => {
    const r = rezolva(CLIENT_PF);
    expect(r('customer', 'building')).toBe('A');
    expect(r('customer', 'staircase')).toBe('2');
    expect(r('customer', 'floor')).toBe('3');
    expect(r('customer', 'apartment')).toBe('15');
  });

  it('goale, rămân punctate — cine stă la casă nu are bloc', () => {
    const laCasa = { ...CLIENT_PF, building: null, staircase: null, floor: null, apartment: null };
    const r = rezolva(laCasa as NonNullable<Contract['customer']>);
    for (const camp of ['building', 'staircase', 'floor', 'apartment'] as const) {
      expect(r('customer', camp), camp).toBe(RUBRICA_NEAPLICABILA_SCURTA);
    }
  });

  it('punctele scurte chiar sunt scurte — patru rubrici nu umplu rândul', () => {
    // Runul lung, repetat de patru ori, făcea adresa ilizibilă.
    expect(RUBRICA_NEAPLICABILA_SCURTA.length).toBeLessThan(RUBRICA_NEAPLICABILA.length / 2);
  });

  it('strada și numărul NU se punctează — acolo chiar lipsește ceva', () => {
    // Distincția care ține poarta de dinaintea generării utilă: bloc lipsă e
    // normal, stradă lipsă e o gaură care trebuie semnalată.
    const faraStrada = { ...CLIENT_PF, street: null, street_number: null };
    const r = rezolva(faraStrada as NonNullable<Contract['customer']>);
    expect(r('customer', 'street')).toBeNull();
    expect(r('customer', 'street_number')).toBeNull();
  });
});

describe('rândul de semnătură — partea și cine semnează pentru ea', () => {
  it('la persoană fizică e doar numele, identic cu înainte', () => {
    // Proprietatea care ţine documentele pentru persoane fizice neschimbate:
    // `party_signature` şi `full_name` întorc exact acelaşi lucru.
    const r = rezolva(CLIENT_PF);
    expect(r('customer', 'party_signature')).toBe('Andrei Ionescu');
    expect(r('customer', 'party_signature')).toBe(r('customer', 'full_name'));
  });

  it('la firmă spune şi CUI-ul, şi omul care semnează', () => {
    // Înainte scria doar denumirea: contabilul primea o hârtie pe care n-avea
    // cum s-o lege de firmă, iar din act nu reieşea cine a semnat.
    const cuActe = {
      ...CLIENT_PJ,
      cui: 'RO45123208',
      reg_commerce: 'J40/1234/2019',
      representative_position: 'Administrator',
    } as NonNullable<Contract['customer']>;
    expect(rezolva(cuActe)('customer', 'party_signature')).toBe(
      'Control Pozitiv Auto SRL, CUI RO45123208, J40/1234/2019, prin Maria Georgescu, în calitate de Administrator'
    );
  });

  it('firma fără reprezentant completat nu tipăreşte un „prin" gol', () => {
    const faraReprezentant = {
      ...CLIENT_PJ,
      cui: 'RO45123208',
      reg_commerce: null,
      representative_first_name: null,
      representative_last_name: null,
    } as NonNullable<Contract['customer']>;
    const linie = rezolva(faraReprezentant)('customer', 'party_signature');
    expect(linie).toBe('Control Pozitiv Auto SRL, CUI RO45123208');
    expect(linie).not.toMatch(/prin\s*$/);
  });
});
