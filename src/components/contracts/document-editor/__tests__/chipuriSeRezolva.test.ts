import { describe, expect, it } from 'vitest';
import type { Contract } from '@/hooks/useContracts';
import type { DocumentVariablesSideData } from '@/hooks/useDocumentVariablesData';
import { buildResolver, CHIP_CATALOG } from '../documentVariablesContext';

/**
 * Fiecare chip din catalog trebuie să întoarcă o valoare pentru date COMPLETE.
 *
 * ## De ce testul ăsta există
 *
 * Un chip care se rezolvă la `null` nu aruncă și nu strică nimic vizibil în
 * cod: lasă o gaură în documentul tipărit, iar gaura se vede abia la client.
 *
 * Iar „a funcționat pe contractul cadru" nu spune nimic despre restul:
 * măsurat pe documentele din bază, **CVC naţional foloseşte 15 chip-uri pe care
 * cadrul, oferta şi PV-ul nu le ating deloc** (serie CIV, normă de poluare,
 * expirare ITP, CNP, preţul în lei şi în litere…), formularul de test drive
 * încă 7, iar GDPR-ul 4.
 */

const DEALER: NonNullable<DocumentVariablesSideData['dealership']> = {
  company_name: 'Test Dealership SRL',
  cui: 'RO12345674',
  reg_commerce: 'J40/1234/2020',
  address: 'Strada Exemplu 10',
  city: 'Sector 1',
  county: 'București',
  postal_code: '010101',
  country: 'România',
  phone: '+40 700 000 000',
  email: 'contact@example.ro',
  bank_accounts: [
    { iban: 'RO49AAAA1B31007593840000', bank_name: 'Banca Exemplu', bank_branch: 'Sucursala Nord' },
  ],
  vat_payer: true,
  representative_name: 'Andrei Pop',
  representative_title: 'Administrator',
  // Actul reprezentantului — cerut de formularul ITL 054. „Date
  // complete\" înseamnă și pe astea, altfel testul de catalog ar
  // raporta o gaură care e a fixturii, nu a chip-ului.
  representative_id_series: 'BV',
  representative_id_number: '445566',
  website: 'https://example.ro',
  // Nu sunt chip-uri (se randează ca imagini, nu ca text), dar tipul le cere —
  // iar un fixture „complet" cu ele lipsă ar minți exact acolo unde nu trebuie.
  logo_url: 'https://example.ro/logo.png',
  signature_url: 'https://example.ro/semnatura.png',
};

const SIDE: DocumentVariablesSideData = {
  dealership: DEALER,
  agent: { full_name: 'Maria Agent', email: 'maria@example.ro', phone: '+40 700 000 001' },
  parentContract: {
    contract_number: 'CC-2026-000001',
    created_at: '2026-07-01T10:00:00Z',
    signed_date: '2026-07-02',
  },
};

/** Contract complet, cu client persoană juridică și mașină cu toate câmpurile. */
function contractComplet(peste: Partial<Contract> = {}): Contract {
  return {
    id: 'c-1',
    contract_number: 'CVCN-2026-000001',
    document_type: 'cvc_national',
    status: 'draft',
    dealership_id: 'd-1',
    customer_id: 'cl-1',
    car_id: 'm-1',
    created_at: '2026-07-27T08:00:00Z',
    signed_date: '2026-07-27',
    // Formularul cere data ȘI ORA (câmp obligatoriu), plus traseu, durată și
    // kilometrajul de la plecare — deci „date complete" le include pe toate.
    test_drive_date: '2026-07-26T14:30:00.000Z',
    test_drive_route: 'București — Otopeni — București',
    test_drive_duration: 90,
    test_drive_km_start: 68400,
    sale_price: 26000,
    // „Date complete" înseamnă și beneficiile: chip-ul le citește din
    // `contracts.offer_benefits`. Fără ele aici, testul ar raporta o gaură
    // care e a fixturii, nu a chip-ului.
    offer_benefits: ['12 luni garanție', 'Revizie gratuită la 15.000 km'],
    list_price_at_signing: 31000,
    discount: 5000,
    down_payment: 5000,
    payment_method: 'transfer',
    lei_rate_used: 5.2348,
    lei_rate_mode: 'bnr',

    customer: {
      id: 'cl-1',
      customer_type: 'business',
      company_name: 'QA Complet Auto SRL',
      first_name: 'Dan',
      last_name: 'Reprezentant',
      cui: 'RO45123208',
      cnp: '1900101410011',
      reg_commerce: 'J12/1000/2020',
      email: 'client@example.ro',
      phone: '+40 700 000 004',
      street: 'Lalelelor',
      street_number: '12',
      building: 'A2',
      staircase: '1',
      floor: '3',
      apartment: '14',
      city: 'Cluj-Napoca',
      county: 'Cluj',
      postal_code: '400117',
      country: 'România',
      iban: 'RO49BBBB1B31007593840000',
      bank: 'Banca Clientului',
      id_series: 'CJ',
      id_number: '123456',
      id_issued_by: 'SPCLEP Cluj',
      driving_license_number: 'C1234567',
      birth_date: '1990-01-01',
      legal_form: 'SRL',
      representative_first_name: 'Dan',
      representative_last_name: 'Reprezentant',
      representative_position: 'Administrator',
      representative_cnp: '1900101410011',
      representative_id_series: 'CJ',
      representative_id_number: '654321',
      representative_driving_license: 'C7654321',
    },

    car: {
      id: 'm-1',
      make: 'Dacia',
      model: 'Duster',
      year: 2021,
      vin: 'UU1HSDCVG67912345',
      stock_number: 'SEED-001',
      color_exterior: 'Alb',
      color_type: 'Metalizat',
      engine: '1.5 dCi',
      transmission: 'Manuală',
      mileage: 45200,
      list_price: 26000,
      horsepower: 115,
      drivetrain: '4x2',
      fuel_type: 'Diesel',
      body_type: 'SUV',
      battery: '—',
      engine_serial: 'K9K-123456',
      engine_capacity_cc: 1461,
      emission_standard: 'Euro 6',
      co2_emissions: 130,
      civ_series: 'K123456',
      features: ['Climatronic', 'Senzori parcare'],
      documents: ['Carte de identitate', 'Certificat de înmatriculare'],
      num_keys: 2,
      trim: 'Prestige',
      doors: 5,
      generation: 'II',
      fabrication_date: '2021-03-15',
      first_registration_date: '2021-04-01',
      itp_expiry_date: '2027-04-01',
      registration_number: 'CJ-01-ABC',
      vat_deductible: true,
      tva_la_marja: false,
      registered_in_romania: true,
      certificat_autenticitate_seria: 'RAR',
      certificat_autenticitate_numar: '987654',
    },
    ...peste,
  } as unknown as Contract;
}

describe('toate chip-urile din catalog se rezolvă pe date complete', () => {
  const resolve = buildResolver(contractComplet(), SIDE, null, 5.2348);

  const nerezolvate = CHIP_CATALOG.filter((chip) => {
    const v = resolve(chip.sourceTable, chip.sourceField);
    return v == null || String(v).trim() === '';
  }).map((c) => `${c.sourceTable}.${c.sourceField} („${c.label}")`);

  it('catalogul nu e gol — altfel testul ar trece degeaba', () => {
    expect(CHIP_CATALOG.length).toBeGreaterThan(50);
  });

  it('niciun chip nu lasă o gaură în document', () => {
    expect(nerezolvate).toEqual([]);
  });
});

describe('chip-urile specifice tipurilor mai puțin folosite', () => {
  const resolve = buildResolver(contractComplet(), SIDE, null, 5.2348);

  // Cele 15 pe care CVC naţional le foloseşte, iar cadrul/oferta/PV-ul nu.
  it.each([
    'car.civ_series',
    'car.emission_standard',
    'car.first_registration_date',
    'car.itp_expiry_date',
    'car.registration_number',
    'customer.cnp',
    'customer.email',
    'customer.fiscal_id',
    'customer.id_full',
    'customer.phone',
    'dealership.address',
    'dealership.email',
    'dealership.postal_code',
    'sale.price_lei',
    'sale.price_lei_words',
  ])('CVC național: %s', (chip) => {
    const [tabela, camp] = chip.split('.');
    expect(resolve(tabela, camp)).toBeTruthy();
  });

  it.each([
    'agent.full_name',
    'car.registration_number',
    'contract.test_drive_date',
    'contract.test_drive_route',
    'contract.test_drive_duration',
    'contract.test_drive_km_start',
    'customer.cnp',
    'customer.driving_license',
    'customer.id_full',
    'customer.signatory_name',
  ])('test drive: %s', (chip) => {
    const [tabela, camp] = chip.split('.');
    expect(resolve(tabela, camp)).toBeTruthy();
  });

  it.each([
    'contract.parent_number',
    'customer.signatory_name',
    'dealership.website',
  ])('GDPR: %s', (chip) => {
    const [tabela, camp] = chip.split('.');
    expect(resolve(tabela, camp)).toBeTruthy();
  });

  it.each(['contract.parent_date', 'contract.parent_number'])('anexă: %s', (chip) => {
    const [tabela, camp] = chip.split('.');
    expect(resolve(tabela, camp)).toBeTruthy();
  });
});

describe('prețul în lei vine din cursul dat, nu dintr-unul inventat', () => {
  it('fără curs, chip-ul NU inventează o cifră', () => {
    const faraCurs = buildResolver(contractComplet(), SIDE, null, null);
    const lei = faraCurs('sale', 'price_lei');
    // Poate fi `null` sau un semn de lipsă — dar nu o sumă plauzibilă.
    if (lei != null) expect(lei).not.toMatch(/\d/);
  });
});
