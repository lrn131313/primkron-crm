import { renderHook } from '@testing-library/react';
import { format } from 'date-fns';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import {
  DocumentVariablesProvider,
  useDocumentVariables,
} from '@/components/contracts/document-editor/documentVariablesContext';
import type { BnrRate } from '@/hooks/useBnrRate';
import type { Contract } from '@/hooks/useContracts';
import type { DocumentVariablesSideData } from '@/hooks/useDocumentVariablesData';
import { formatContractPriceEUR } from '@/lib/contractFieldFormat';
import { FILL_IN_BLANK, RUBRICA_NEAPLICABILA } from '@/lib/documentFieldMarkers';

/**
 * Resolver unit tests for the chip catalog (Tasks 8–10 of the default
 * document templates plan). Exercised through the public provider API —
 * `useDocumentVariables().resolve(table, field)` — with a fully-typed
 * fixture contract, NOT casts.
 */

const fullCustomer: NonNullable<Contract['customer']> = {
  id: 'cust-1',
  first_name: 'Ion',
  last_name: 'Popescu',
  company_name: null,
  customer_type: 'individual',
  email: 'ion@example.com',
  phone: '0722000000',
  cnp: '1900101123456',
  // populated even on the PF fixture so the catalog-alignment test can
  // assert non-null for every chip; PF/PJ branching is covered separately
  cui: 'RO5555555',
  reg_commerce: 'J40/555/2018',
  legal_form: null,
  id_series: 'RX',
  id_number: '123456',
  id_issued_by: 'SPCEP Sector 1',
  street: 'Aviatorilor',
  street_number: '10',
  building: 'A2',
  staircase: 'B',
  floor: '3',
  apartment: '12',
  city: 'București',
  county: 'Ilfov',
  postal_code: '010101',
  country: 'România',
  iban: 'RO49AAAA1B31007593840000',
  bank: 'Banca Transilvania',
  driving_license_number: 'B00123456',
  birth_date: '1990-01-01',
  representative_first_name: 'Ana',
  representative_last_name: 'Ionescu',
  representative_position: 'Director',
  representative_cnp: null,
  representative_id_series: null,
  representative_id_number: null,
};

const pjCustomer: NonNullable<Contract['customer']> = {
  ...fullCustomer,
  customer_type: 'business',
  company_name: 'Eco Mobility SRL',
  cui: 'ro9876543',
  reg_commerce: 'J12/345/2015',
  // Actele reprezentantului legal, nu decor: la o firmă, chip-urile de persoană
  // fizică (CNP, C.I., permis) cad pe reprezentant. Fără ele, fixture-ul „PJ
  // complet" nu era complet, iar testul de aliniere nu putea cere ca fiecare
  // chip să se rezolve și la firme.
  representative_cnp: '2900321123456',
  representative_id_series: 'RD',
  representative_id_number: '112233',
  representative_driving_license: 'B998877',
};

const fullCar: NonNullable<Contract['car']> = {
  id: 'car-1',
  make: 'Dacia',
  model: 'Duster',
  trim: 'Prestige',
  year: 2020,
  vin: 'UU1HSDCVG12345678',
  stock_number: 'STK-01',
  fabrication_date: '2020-01-10',
  first_registration_date: '2021-03-15',
  color_exterior: 'Albastru',
  vat_deductible: true,
  tva_la_marja: false,
  engine: '1.5 dCi',
  engine_serial: 'K9K-123456',
  mileage: 125000,
  engine_capacity_cc: 1998,
  fuel_type: 'Diesel',
  battery: 'LFP – Litiu-fier-fosfat',
  horsepower: 150,
  transmission: 'Manuală',
  body_type: 'SUV',
  drivetrain: '4x4',
  co2_emissions: 120,
  emission_standard: 'Euro 6',
  itp_expiry_date: '2027-04-30',
  civ_series: 'K123456',
  registration_number: 'B-123-XYZ',
  features: ['Climatronic', 'Scaune încălzite'],
  documents: ['Cartea de identitate a vehiculului (C.I.V.)', 'Certificatul de înmatriculare'],
  list_price: 16500,
};

const baseContract: Contract = {
  // Fixtura „date complete" — dacă adaugi o coloană nouă, completeaz-o AICI,
  // altfel testele de catalog încep să mintă: „chip nerezolvat" ar însemna
  // atunci „lipsesc datele din fixtură", nu „chip-ul nu aduce datele".
  offer_benefits: ['12 luni garanție', 'Revizie gratuită la 15.000 km'],
  id: 'c-1',
  dealership_id: 'd-1',
  customer_id: 'cust-1',
  car_id: 'car-1',
  parent_contract_id: null,
  contract_number: 'CVCC-2026-0001',
  document_type: 'cvc_cadru',
  document_number: null,
  sale_price: 15000,
  down_payment: null,
  discount: 1200,
  payment_method: 'transfer bancar',
  status: 'draft',
  signed_date: '2026-06-05T00:00:00.000Z',
  pdf_url: null,
  notes: null,
  cost_at_signing: null,
  list_price_at_signing: null,
  test_drive_date: '2026-06-10T14:30:00.000Z',
  test_drive_route: 'București — Otopeni — București',
  test_drive_duration: 90,
  test_drive_km_start: 68400,
  test_drive_interested: null,
  assigned_agent_id: 'agent-1',
  lei_rate_mode: null,
  lei_manual_rate: null,
  lei_rate_used: null,
  fx_rate_at_signing: null,
  contract_data: null,
  body_json: null,
  body_html: null,
  version: 1,
  original_pdf_path: null,
  signed_pdf_path: null,
  created_at: '2026-06-01T10:00:00.000Z',
  updated_at: '2026-06-01T10:00:00.000Z',
  created_by: null,
  customer: fullCustomer,
  car: fullCar,
};

const fullSideData: DocumentVariablesSideData = {
  dealership: {
    company_name: 'HardTech SRL',
    cui: 'RO12345678',
    reg_commerce: 'J40/123/2010',
    address: 'Str. Exemplu nr. 1',
    city: 'București',
    county: 'Sector 1',
    postal_code: '010101',
    country: 'România',
    phone: '0212220000',
    email: 'office@hardtech.ro',
    // Chip-urile `dealership.iban/bank_name/bank_branch` rezolvă din contul
    // PRINCIPAL — preambulul contractului cadru vorbește despre un singur cont.
    // Subsolul e cel care le tipărește pe toate.
    bank_accounts: [
      { iban: 'RO49BBBB1B31007593840000', bank_name: 'BCR', bank_branch: 'Sucursala Unirii' },
    ],
    vat_payer: true,
    representative_name: 'Vasile Georgescu',
    representative_title: 'Administrator',
    // Actul reprezentantului — cerut de formularul ITL 054. „Date
    // complete\" înseamnă și pe astea, altfel testul de catalog ar
    // raporta o gaură care e a fixturii, nu a chip-ului.
    representative_id_series: 'BV',
    representative_id_number: '445566',
    website: 'https://hardtech.ro',
    logo_url: null,
    signature_url: null,
  },
  agent: { full_name: 'Agent Unu', email: 'agent@hardtech.ro', phone: '0733000000' },
  parentContract: {
    contract_number: 'CVCC-2026-0009',
    created_at: '2026-05-01T00:00:00.000Z',
    signed_date: '2026-05-03T00:00:00.000Z',
  },
};

const fullBnr: BnrRate = { rate: 4.9752, date: '2026-06-10' };

function resolveWith(
  contract: Contract,
  side: DocumentVariablesSideData | null = fullSideData,
  bnr: BnrRate | null = null
): (table: string, field: string) => string | null {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <DocumentVariablesProvider contract={contract} sideData={side} bnr={bnr}>
      {children}
    </DocumentVariablesProvider>
  );
  const { result } = renderHook(() => useDocumentVariables(), { wrapper });
  return result.current.resolve;
}

const nf = (n: number) => new Intl.NumberFormat('ro-RO').format(n);

// =============================================================================
// „Nu se aplică" vs „—" (2026-07-25). A dash claims „we don't know"; on a field
// the car structurally cannot have (traction battery on a diesel, cylinder
// capacity on a pure EV) that is a false claim, and it also makes the
// pre-generation completeness gate demand data that does not exist. So
// structural inapplicability is STATED and the dash is kept for data that is
// genuinely absent — the case the gate must surface.
// =============================================================================

// =============================================================================
// The buyer block of the three sale contracts (2026-07-25). It composes segments
// and drops the empty ones, so a missing CNP used to VANISH: the contract read
// „Ion Popescu, domiciliul: …, telefon: …", looked complete, and left the party
// legally unidentified — and because the resolver returned a non-null string, the
// pre-generation gate could not see it either. Required segments now print a
// fill-in blank; genuinely optional ones still drop.
// =============================================================================

describe('resolver — customer.party_identity keeps required segments visible', () => {
  const withCustomer = (over: Partial<NonNullable<Contract['customer']>>): Contract =>
    ({ ...baseContract, customer: { ...baseContract.customer, ...over } }) as Contract;

  it('an individual with no CNP shows a blank to fill, not a vanished segment', () => {
    const resolve = resolveWith(withCustomer({ customer_type: 'individual', cnp: null }));
    const value = resolve('customer', 'party_identity') as string;

    expect(value).toContain('CNP: ________');
    // The whole block is still produced — the good parts are not lost.
    expect(value).toContain('Popescu');
  });

  it('a fully identified individual prints no blanks at all', () => {
    const resolve = resolveWith(
      withCustomer({
        customer_type: 'individual',
        cnp: '1900101123456',
        id_series: 'RX',
        id_number: '123456',
      })
    );
    const value = resolve('customer', 'party_identity') as string;

    expect(value).toContain('CNP: 1900101123456');
    expect(value).not.toContain('________');
  });

  it('a company with no CUI or reg. com. shows blanks for both', () => {
    const resolve = resolveWith(
      withCustomer({ customer_type: 'business', cui: null, reg_commerce: null })
    );
    const value = resolve('customer', 'party_identity') as string;

    expect(value).toContain('CUI: ________');
    expect(value).toContain('Nr. Reg. Com.: ________');
  });

  it('a missing phone still drops silently — a contract without one is complete', () => {
    const resolve = resolveWith(withCustomer({ customer_type: 'individual', phone: null }));
    const value = resolve('customer', 'party_identity') as string;

    expect(value).not.toContain('telefon');
    expect(value).not.toContain('telefon: ________');
  });

  it('a company with no representative shows the blank instead of dropping the clause', () => {
    const resolve = resolveWith(
      withCustomer({
        customer_type: 'business',
        representative_first_name: null,
        representative_last_name: null,
        representative_position: 'administrator',
      })
    );
    const value = resolve('customer', 'party_identity') as string;

    // Labelled blank, not a „Reprezentată prin" line with an empty subject —
    // that reads as a drafting error.
    expect(value).toContain('reprezentant: ________');
    // And no dangling „, în calitate de administrator" hanging off a blank name.
    expect(value).not.toContain('în calitate de');
  });

  it('prints one labelled line per field, as in the partner draft', () => {
    // Motivul pentru care blocul rămâne UN chip, nu cinci rânduri de șablon: un
    // cumpărător PJ are alt set de câmpuri, iar un șablon static nu poate ascunde
    // rânduri. Chip-ul comută pe `customer_type` (decizie user 2026-07-25, care
    // răstoarnă comasarea din Task 14c).
    const pf = resolveWith(withCustomer({ customer_type: 'individual' }));
    const pfLines = (pf('customer', 'party_identity_block') as string).split('\n');
    expect(pfLines[0]).toMatch(/^Persoană fizică: /);
    expect(pfLines.map((l) => l.split(':')[0])).toEqual([
      'Persoană fizică',
      'CNP',
      'Serie și număr C.I.',
      'Adresa',
      'Telefon',
    ]);

    const pj = resolveWith(withCustomer({ customer_type: 'business' }));
    const pjLines = (pj('customer', 'party_identity_block') as string).split('\n');
    // Nicio firmă nu primește vreodată rând de „CNP".
    expect(pjLines.map((l) => l.split(':')[0])).toEqual([
      'Persoană juridică',
      'CUI',
      'Nr. Reg. Com.',
      'Sediul social',
      'Reprezentată prin',
      'Telefon',
    ]);
  });
});

describe('resolver — structurally inapplicable vs genuinely missing', () => {
  const withCar = (over: Partial<NonNullable<Contract['car']>>): Contract =>
    ({ ...baseContract, car: { ...baseContract.car, ...over } }) as Contract;

  it('battery: a diesel STATES „Nu se aplică" instead of a dash', () => {
    const resolve = resolveWith(withCar({ fuel_type: 'Diesel', battery: null }));
    expect(resolve('car', 'battery')).toBe('Nu se aplică');
  });

  it('battery: an EV with no data keeps the dash — it is missing, not inapplicable', () => {
    const resolve = resolveWith(withCar({ fuel_type: 'Electric', battery: null }));
    expect(resolve('car', 'battery')).toBeNull();
  });

  it('battery: a hybrid is NOT exempt — it has one, so empty means missing', () => {
    const resolve = resolveWith(withCar({ fuel_type: 'Hibrid', battery: null }));
    expect(resolve('car', 'battery')).toBeNull();
  });

  it('battery: a real value always wins over any classification', () => {
    const resolve = resolveWith(withCar({ fuel_type: 'Diesel', battery: 'LFP 55 kWh' }));
    expect(resolve('car', 'battery')).toBe('LFP 55 kWh');
  });

  it('cylinders: a pure EV STATES „Nu se aplică"', () => {
    const resolve = resolveWith(withCar({ fuel_type: 'Electric', engine_capacity_cc: null }));
    expect(resolve('car', 'engine_capacity')).toBe('Nu se aplică');
  });

  it('cylinders: a diesel with no data keeps the dash', () => {
    const resolve = resolveWith(withCar({ fuel_type: 'Diesel', engine_capacity_cc: null }));
    expect(resolve('car', 'engine_capacity')).toBeNull();
  });

  it('an unrecognized fuel type makes no claim — dash, never a false statement', () => {
    const resolve = resolveWith(withCar({ fuel_type: 'Hidrogen', battery: null }));
    expect(resolve('car', 'battery')).toBeNull();
  });

  it('a car with no fuel type at all makes no claim either', () => {
    const resolve = resolveWith(withCar({ fuel_type: null, battery: null }));
    expect(resolve('car', 'battery')).toBeNull();
  });
});

describe('documentVariablesContext resolver — car chips', () => {
  it('resolves plain car identity fields', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('car', 'make')).toBe('Dacia');
    expect(resolve('car', 'model')).toBe('Duster');
    expect(resolve('car', 'year')).toBe('2020');
    expect(resolve('car', 'color')).toBe('Albastru');
    expect(resolve('car', 'engine_serial')).toBe('K9K-123456');
    expect(resolve('car', 'fuel_type')).toBe('Diesel');
    expect(resolve('car', 'transmission')).toBe('Manuală');
    expect(resolve('car', 'body_type')).toBe('SUV');
    expect(resolve('car', 'drivetrain')).toBe('4x4');
    expect(resolve('car', 'emission_standard')).toBe('Euro 6');
    expect(resolve('car', 'civ_series')).toBe('K123456');
    expect(resolve('car', 'registration_number')).toBe('B-123-XYZ');
  });

  it('names the VAT regime per car, and refuses to guess it', () => {
    // Partenerul a confirmat (2026-07-25) exact două variante, stabilite per
    // mașină; a treia ipoteză (vânzător neplătitor) „nu mai există". Textele sunt
    // cele îngroșate din mesajul trimis lui, verbatim — restul rândurilor de
    // acolo erau explicații pentru el, nu text de contract.
    const withCar = (over: Partial<NonNullable<Contract['car']>>) =>
      resolveWith({ ...baseContract, car: { ...fullCar, ...over } });

    expect(withCar({ vat_deductible: true, tva_la_marja: false })('car', 'vat_regime')).toBe(
      'TVA inclus deductibil'
    );
    expect(withCar({ vat_deductible: false, tva_la_marja: true })('car', 'vat_regime')).toBe(
      'regim special de taxare la marja de profit'
    );

    // Cele două coloane sunt bife independente. Nicio combinație ambiguă nu
    // produce o afirmație fiscală — un drept de deducere inexistent pe un
    // contract semnat e expunere pentru cumpărătorul PJ.
    expect(withCar({ vat_deductible: false, tva_la_marja: false })('car', 'vat_regime')).toBe(
      FILL_IN_BLANK
    );
    expect(withCar({ vat_deductible: true, tva_la_marja: true })('car', 'vat_regime')).toBe(
      FILL_IN_BLANK
    );
    // Mașini vechi, dinainte ca ambele coloane să fie completate.
    expect(withCar({ vat_deductible: null, tva_la_marja: null })('car', 'vat_regime')).toBe(
      FILL_IN_BLANK
    );
  });

  it('appends the paint finish to the colour, as in the partner draft', () => {
    // Draftul scrie „Verde (Vopsea Metalizata)" — finisajul e parte din culoarea
    // din acte (audit 2026-07-25), nu un rând separat.
    const withType = resolveWith({
      ...baseContract,
      car: { ...fullCar, color_type: 'metallic' },
    });
    expect(withType('car', 'color')).toBe('Albastru (vopsea metalizată)');

    // Fără tip nu apare paranteză goală; o valoare veche/necunoscută trece ca atare.
    expect(resolveWith(baseContract)('car', 'color')).toBe('Albastru');
    const legacy = resolveWith({
      ...baseContract,
      car: { ...fullCar, color_type: 'crom lucios' },
    });
    expect(legacy('car', 'color')).toBe('Albastru (crom lucios)');
  });

  it('formats numeric specs with Romanian separators and units', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('car', 'mileage')).toBe(`${nf(125000)} km`);
    expect(resolve('car', 'engine_capacity')).toBe(`${nf(1998)} cmc`);
    expect(resolve('car', 'horsepower')).toBe('150 CP');
    expect(resolve('car', 'co2_emissions')).toBe('120 g/km');
  });

  it('cilindreea are DOUĂ unități, fiindcă drafturile o scriu diferit', () => {
    // Anexa 1 și oferta scriu „cmc", formularul de ghișeu ITL 054 scrie „cm³" —
    // câte o apariție în fiecare, măsurate în drafturi. Formularul e un tipizat
    // pe care un funcționar îl citește rând cu rând, deci acolo se tipărește
    // exact ce scrie pe hârtia lui.
    const resolve = resolveWith(baseContract);
    expect(resolve('car', 'engine_capacity')).toBe(`${nf(1998)} cmc`);
    expect(resolve('car', 'engine_capacity_cm3')).toBe(`${nf(1998)} cm³`);
    // Aceeași cifră, aceeași purtare când lipsește: un electric SPUNE „Nu se
    // aplică", un diesel fără date lasă liniuța.
    const cuMasina = (over: Partial<NonNullable<Contract['car']>>) =>
      resolveWith({ ...baseContract, car: { ...fullCar, ...over } });
    expect(
      cuMasina({ fuel_type: 'Electric', engine_capacity_cc: null })('car', 'engine_capacity_cm3')
    ).toBe('Nu se aplică');
    expect(
      cuMasina({ fuel_type: 'Diesel', engine_capacity_cc: null })('car', 'engine_capacity_cm3')
    ).toBeNull();
  });

  it('formats year_with_first_registration with and without the date', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('car', 'year_with_first_registration')).toBe(
      '2020 (prima înmatriculare la 15.03.2021)'
    );
    const noFr = resolveWith({
      ...baseContract,
      car: { ...fullCar, first_registration_date: null },
    });
    expect(noFr('car', 'year_with_first_registration')).toBe('2020');
  });

  it('formats itp_expiry_date as dd.MM.yyyy', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('car', 'itp_expiry_date')).toBe('30.04.2027');
  });

  it('formats first_registration_date as dd.MM.yyyy and nulls when missing', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('car', 'first_registration_date')).toBe('15.03.2021');
    const noFr = resolveWith({
      ...baseContract,
      car: { ...fullCar, first_registration_date: null },
    });
    expect(noFr('car', 'first_registration_date')).toBeNull();
  });

  it('joins features and nulls empty feature lists', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('car', 'features')).toBe('Climatronic, Scaune încălzite');
    const empty = resolveWith({ ...baseContract, car: { ...fullCar, features: [] } });
    expect(empty('car', 'features')).toBeNull();
  });

  it('scrie actele unul pe rând, prefixate cu liniuță', () => {
    // Chip-ul e un atom inline și nu poate emite `<li>`-uri; rândurile ajung pe
    // hârtie prin `\n` + `white-space: pre-wrap`, la fel în editor și în PDF.
    const resolve = resolveWith(baseContract);
    expect(resolve('car', 'documents')).toBe(
      '– Cartea de identitate a vehiculului (C.I.V.);\n– Certificatul de înmatriculare;'
    );
  });

  it('mașina fără acte bifate lasă chip-ul gol, ca să pornească avertizarea', () => {
    // Nu „—" tăcut: `collectEmptyChips` trebuie să-l prindă înainte de generare,
    // altfel art. 3.3 iese cu o listă goală fără ca nimeni să afle.
    const empty = resolveWith({ ...baseContract, car: { ...fullCar, documents: [] } });
    expect(empty('car', 'documents')).toBeNull();
  });

  it('formats list_price as EUR', () => {
    // `baseContract.list_price_at_signing` e null aici, deci se testează exact
    // calea de revenire pe mașină — documentele create înainte de trigger-ul de
    // poză (41 din 328) trec pe acolo.
    const resolve = resolveWith(baseContract);
    expect(resolve('car', 'list_price')).toBe(formatContractPriceEUR(16500));
  });

  it('prețul de listă vine din poza documentului, nu din mașina live', () => {
    // Scurgerea reparată: chip-urile îngheață abia la generare, deci cât timp
    // chip-ul citea `cars.list_price`, o modificare a prețului mașinii schimba
    // prețul tipărit pe ofertele-ciornă ale TUTUROR celorlalți clienți.
    const resolve = resolveWith({ ...baseContract, list_price_at_signing: 21500 });
    expect(resolve('car', 'list_price')).toBe(formatContractPriceEUR(21500));
  });

  it('is null-safe without a car (list_price degrades to the shared dash)', () => {
    const resolve = resolveWith({ ...baseContract, car: undefined, car_id: null });
    expect(resolve('car', 'make')).toBeNull();
    expect(resolve('car', 'year')).toBeNull();
    expect(resolve('car', 'year_with_first_registration')).toBeNull();
    expect(resolve('car', 'mileage')).toBeNull();
    expect(resolve('car', 'features')).toBeNull();
    expect(resolve('car', 'itp_expiry_date')).toBeNull();
    // plan-mandated: list_price goes through formatContractPriceEUR(null) → '—'
    expect(resolve('car', 'list_price')).toBe(formatContractPriceEUR(null));
  });
});

describe('documentVariablesContext resolver — dealership representative chips', () => {
  it('resolves representative and website from side data', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('dealership', 'representative_name')).toBe('Vasile Georgescu');
    expect(resolve('dealership', 'representative_title')).toBe('Administrator');
    expect(resolve('dealership', 'website')).toBe('https://hardtech.ro');
  });

  it('is null-safe without side data', () => {
    const resolve = resolveWith(baseContract, null);
    expect(resolve('dealership', 'representative_name')).toBeNull();
    expect(resolve('dealership', 'representative_title')).toBeNull();
    expect(resolve('dealership', 'website')).toBeNull();
  });
});

describe('documentVariablesContext resolver — contract chips', () => {
  /**
   * Datele se scriu CU CIFRE, la fel peste tot.
   *
   * Toate cele șase drafturi ale partenerului scriu data cu cifre —
   * „18.05.2026" pe ofertă și pe Anexa 1, „06.06.2026" pe contractul cadru și
   * pe procesul-verbal — și niciunul n-are vreo dată în litere. Noi scriam
   * „05 iunie 2026" pentru data semnării și „03.05.2026" pentru toate
   * celelalte, deci ACELAȘI act avea două feluri de dată: în titlul Anexei 1
   * cifre, în josul ei litere.
   */
  it('scrie data semnării și data emiterii cu cifre, ca restul datelor', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('contract', 'signed_date')).toBe('05.06.2026');
    expect(resolve('contract', 'created_at')).toBe('01.06.2026');
    // Control: aceleași cifre ca datele care erau deja bune.
    expect(resolve('contract', 'parent_date')).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
  });

  it('nu mai scrie nicio lună în litere pe niciun câmp de dată al actului', () => {
    const resolve = resolveWith(baseContract);
    const LUNI =
      /ianuarie|februarie|martie|aprilie|mai|iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie/i;
    for (const camp of ['signed_date', 'created_at', 'parent_date', 'today']) {
      expect(String(resolve('contract', camp) ?? ''), `contract.${camp}`).not.toMatch(LUNI);
    }
  });

  it('resolves parent contract number and date (prefers signed_date)', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('contract', 'parent_number')).toBe('CVCC-2026-0009');
    expect(resolve('contract', 'parent_date')).toBe('03.05.2026');
  });

  it('falls back to created_at when the parent is unsigned', () => {
    const resolve = resolveWith(baseContract, {
      ...fullSideData,
      parentContract: {
        contract_number: 'CVCC-2026-0009',
        created_at: '2026-05-01T00:00:00.000Z',
        signed_date: null,
      },
    });
    expect(resolve('contract', 'parent_date')).toBe('01.05.2026');
  });

  it('returns null parent chips for standalone documents', () => {
    const resolve = resolveWith(baseContract, { ...fullSideData, parentContract: null });
    expect(resolve('contract', 'parent_number')).toBeNull();
    expect(resolve('contract', 'parent_date')).toBeNull();
  });

  it('resolves today as the current date in dd.MM.yyyy', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('contract', 'today')).toBe(format(new Date(), 'dd.MM.yyyy'));
  });
});

describe('documentVariablesContext resolver — customer chips', () => {
  it('composes the full PF address', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('customer', 'address')).toBe(
      'str. Aviatorilor, nr. 10, bl. A2, sc. B, et. 3, ap. 12, București, jud. Ilfov, cod poștal 010101'
    );
  });

  it('address composer skips missing segments gracefully', () => {
    const streetOnly = resolveWith({
      ...baseContract,
      customer: {
        ...fullCustomer,
        building: null,
        staircase: null,
        floor: null,
        apartment: null,
        city: undefined,
        county: null,
        postal_code: null,
      },
    });
    expect(streetOnly('customer', 'address')).toBe('str. Aviatorilor, nr. 10');

    const cityOnly = resolveWith({
      ...baseContract,
      customer: {
        ...fullCustomer,
        street: null,
        street_number: null,
        building: null,
        staircase: null,
        floor: null,
        apartment: null,
        county: null,
        postal_code: null,
      },
    });
    expect(cityOnly('customer', 'address')).toBe('București');

    const nothing = resolveWith({
      ...baseContract,
      customer: {
        ...fullCustomer,
        street: null,
        street_number: null,
        building: null,
        staircase: null,
        floor: null,
        apartment: null,
        city: undefined,
        county: null,
        postal_code: null,
      },
    });
    expect(nothing('customer', 'address')).toBeNull();
  });

  it('resolves identity document fields', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('customer', 'id_full')).toBe('seria RX nr. 123456');
    expect(resolve('customer', 'id_issued_by')).toBe('SPCEP Sector 1');
    const noSeries = resolveWith({
      ...baseContract,
      customer: { ...fullCustomer, id_series: null },
    });
    expect(noSeries('customer', 'id_full')).toBe('seria — nr. 123456');
    const noId = resolveWith({
      ...baseContract,
      customer: { ...fullCustomer, id_series: null, id_number: null },
    });
    expect(noId('customer', 'id_full')).toBeNull();
  });

  it('prints a hand-fill blank for a missing customer IBAN, not a dash', () => {
    // The partner's draft leaves „Cont IBAN:" empty for a buyer who has none (a
    // cash sale needs no account), so „—" would claim „we don't know" about
    // something that is simply optional. User decision 2026-07-25.
    const noIban = resolveWith({
      ...baseContract,
      customer: { ...fullCustomer, iban: null },
    });
    expect(noIban('customer', 'iban')).toBe(FILL_IN_BLANK);
  });

  it('resolves banking, license, birth date, fiscal fields', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('customer', 'iban')).toBe('RO49 AAAA 1B31 0075 9384 0000');
    expect(resolve('customer', 'bank')).toBe('Banca Transilvania');
    expect(resolve('customer', 'driving_license')).toBe('B00123456');
    expect(resolve('customer', 'birth_date')).toBe('01.01.1990');
    expect(resolve('customer', 'cui')).toBe('RO5555555');
    expect(resolve('customer', 'reg_commerce')).toBe('J40/555/2018');
  });

  it('resolves the company representative with optional position', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('customer', 'representative')).toBe('Ana Ionescu, în calitate de Director');
    const noPos = resolveWith({
      ...baseContract,
      customer: { ...fullCustomer, representative_position: null },
    });
    expect(noPos('customer', 'representative')).toBe('Ana Ionescu');
    const noRep = resolveWith({
      ...baseContract,
      customer: {
        ...fullCustomer,
        representative_first_name: null,
        representative_last_name: null,
      },
    });
    expect(noRep('customer', 'representative')).toBeNull();
  });

  it('party_identity — PF scrie exact fraza din draft: domiciliu, act, CNP', () => {
    // Testul ăsta ASERTEAZĂ ALTCEVA decât înainte, dinadins. Vechea variantă
    // cerea „nume, CNP, C.I., domiciliu, telefon" — ordinea noastră, nu a
    // partenerului. Draftul procesului-verbal (paragraful 6) scrie:
    //
    //   „……, cu domiciliul ……, legitimat cu ……, CNP: …… in calitate de
    //    cumparator."
    //
    // și n-are rubrică de telefon nicăieri. Clientul semnează paragraful
    // convenit, nu o rescriere a lui. Decizie utilizator, 29 iulie 2026:
    // „procesul verbal si orice alt document trebuie sa fie 1:1 cu
    // documentele din folder" + „de ce ai nevoie de rubrica de telefon?".
    const resolve = resolveWith(baseContract);
    expect(resolve('customer', 'party_identity')).toBe(
      'Ion Popescu, cu domiciliul str. Aviatorilor, nr. 10, bl. A2, sc. B, et. 3, ap. 12, ' +
        'București, jud. Ilfov, cod poștal 010101, ' +
        'legitimat cu C.I. seria RX nr. 123456, CNP: 1900101123456'
    );
  });

  it('party_identity — PF nu mai tipărește telefonul, nici când există', () => {
    // Control explicit: numărul E în date (`baseContract` îl are), deci dacă
    // reapare pe hârtie nu e din lipsă de date, ci fiindcă cineva l-a pus la
    // loc. Fără testul ăsta, revenirea ar fi tăcută.
    const resolve = resolveWith(baseContract);
    const valoare = resolve('customer', 'party_identity') as string;
    expect(valoare).not.toContain('telefon');
    expect(valoare).not.toContain('0722000000');
  });

  it('party_identity_block — PF pe rânduri etichetate, ca în draftul cadru', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('customer', 'party_identity_block')).toBe(
      'Persoană fizică: Ion Popescu\n' +
        'CNP: 1900101123456\n' +
        'Serie și număr C.I.: RX 123456\n' +
        'Adresa: str. Aviatorilor, nr. 10, bl. A2, sc. B, et. 3, ap. 12, ' +
        'București, jud. Ilfov, cod poștal 010101\n' +
        'Telefon: 0722000000'
    );
  });

  // Renamed 2026-07-25: this used to assert that a PF with no CNP, no C.I. and no
  // address collapsed to „Ion Popescu, telefon: …" — which is precisely the bug.
  // A contract cannot silently drop the party's legal identifiers; they now print
  // as fill-in blanks and the pre-generation gate reports them.
  it('party_identity — PF keeps required identifiers as blanks, drops only the optional', () => {
    const resolve = resolveWith({
      ...baseContract,
      customer: {
        ...fullCustomer,
        cnp: null,
        id_series: null,
        id_number: null,
        street: null,
        street_number: null,
        building: null,
        staircase: null,
        floor: null,
        apartment: null,
        city: undefined,
        county: null,
        postal_code: null,
      },
    });
    expect(resolve('customer', 'party_identity')).toBe(
      'Ion Popescu, cu domiciliul ________, ' +
        'legitimat cu C.I. seria ________ nr. ________, CNP: ________'
    );
  });

  it('party_identity — PJ compune firma, CUI, Reg. Com., sediu, reprezentant', () => {
    // Draftul procesului-verbal e „auto rulat P.F." — n-are variantă pentru
    // firme, deci ordinea de aici rămâne a noastră. Telefonul iese și aici:
    // dacă nu e cerut de actul unui om, nu e cerut nici de al unei firme.
    const resolve = resolveWith({ ...baseContract, customer: pjCustomer });
    expect(resolve('customer', 'party_identity')).toBe(
      'Eco Mobility SRL, CUI: RO9876543, Nr. Reg. Com.: J12/345/2015, ' +
        'sediul: str. Aviatorilor, nr. 10, bl. A2, sc. B, et. 3, ap. 12, ' +
        'București, jud. Ilfov, cod poștal 010101, ' +
        'reprezentată prin Ana Ionescu, în calitate de Director'
    );
  });

  it('party_identity_block — PJ pe rânduri, fără să inventeze un CNP', () => {
    const resolve = resolveWith({ ...baseContract, customer: pjCustomer });
    expect(resolve('customer', 'party_identity_block')).toBe(
      'Persoană juridică: Eco Mobility SRL\n' +
        'CUI: RO9876543\n' +
        'Nr. Reg. Com.: J12/345/2015\n' +
        'Sediul social: str. Aviatorilor, nr. 10, bl. A2, sc. B, et. 3, ap. 12, ' +
        'București, jud. Ilfov, cod poștal 010101\n' +
        'Reprezentată prin: Ana Ionescu, în calitate de Director\n' +
        'Telefon: 0722000000'
    );
  });

  it('party_identity — null without a customer', () => {
    const resolve = resolveWith({ ...baseContract, customer: undefined });
    expect(resolve('customer', 'party_identity')).toBeNull();
    expect(resolve('customer', 'party_identity_block')).toBeNull();
    expect(resolve('customer', 'address')).toBeNull();
  });
});

describe('documentVariablesContext resolver — sale lei chips (BNR)', () => {
  it('resolves discount and payment_method without a rate', () => {
    const resolve = resolveWith(baseContract);
    expect(resolve('sale', 'discount')).toBe(formatContractPriceEUR(1200));
    expect(resolve('sale', 'payment_method')).toBe('transfer bancar');
    const noPm = resolveWith({ ...baseContract, payment_method: null });
    expect(noPm('sale', 'payment_method')).toBeNull();
  });

  it('resolves the Oferta „CONDIȚII PLATĂ" chips (avans + rest de plată)', () => {
    // No advance on the base fixture → both dash (nothing is split).
    const noAdvance = resolveWith(baseContract);
    expect(noAdvance('sale', 'down_payment')).toBe(formatContractPriceEUR(null));
    expect(noAdvance('sale', 'remaining_payment')).toBe(formatContractPriceEUR(null));

    // With an advance: rest = sale_price − advance (15000 − 5000).
    const withAdvance = resolveWith({ ...baseContract, down_payment: 5000 });
    expect(withAdvance('sale', 'down_payment')).toBe(formatContractPriceEUR(5000));
    expect(withAdvance('sale', 'remaining_payment')).toBe(formatContractPriceEUR(10000));

    // An advance covering the whole price leaves nothing to pay.
    const fullyPaid = resolveWith({ ...baseContract, down_payment: 15000 });
    expect(fullyPaid('sale', 'remaining_payment')).toBe(formatContractPriceEUR(0));
  });

  it('payment_method prints the Romanian label, not the stored slug', () => {
    // The chip goes into documents (Oferta „CONDIȚII PLATĂ") — a raw
    // `credit_bancar` in a client-facing PDF was the pre-2026-07-25 behaviour.
    for (const [slug, label] of [
      ['cash', 'Numerar'],
      ['bank_transfer', 'Transfer bancar'],
      ['leasing', 'Leasing'],
      ['credit_bancar', 'Credit bancar'],
      ['rate_dealer', 'Rate dealer'],
      ['financing', 'Finanțare'],
    ] as const) {
      const resolve = resolveWith({ ...baseContract, payment_method: slug });
      expect(resolve('sale', 'payment_method')).toBe(label);
    }
    // Unknown/legacy free text passes through instead of vanishing.
    const legacy = resolveWith({ ...baseContract, payment_method: 'ceva vechi' });
    expect(legacy('sale', 'payment_method')).toBe('ceva vechi');
  });

  it('null discount degrades to the shared dash (plan semantics)', () => {
    const resolve = resolveWith({ ...baseContract, discount: null });
    expect(resolve('sale', 'discount')).toBe(formatContractPriceEUR(null));
  });

  it('resolves the BNR rate chip with rate and date', () => {
    const resolve = resolveWith(baseContract, fullSideData, fullBnr);
    expect(resolve('sale', 'bnr_rate')).toBe('4.9752 lei/€ (BNR 10.06.2026)');
  });

  it('converts the sale price to lei (rounded, ro-RO formatted)', () => {
    const resolve = resolveWith(baseContract, fullSideData, fullBnr);
    // 15000 * 4.9752 = 74628
    expect(resolve('sale', 'price_lei')).toBe(`${nf(74628)} lei`);
  });

  it('spells the lei amount in Romanian words', () => {
    const resolve = resolveWith(baseContract, fullSideData, fullBnr);
    expect(resolve('sale', 'price_lei_words')).toBe(
      'șaptezeci și patru de mii șase sute douăzeci și opt lei'
    );
  });

  it('names the rate source per mode, as a phrase that fits art. 4.1', () => {
    // Draftul partenerului marchează „BNR" ca variabilă — fraza trebuie să redea
    // modul efectiv ales pe contract, nu unul fix (audit 2026-07-25).
    const bnr = resolveWith(baseContract, fullSideData, fullBnr);
    expect(bnr('sale', 'lei_rate_source')).toBe('cursul BNR euro din ziua efectuării plății');

    const plus1 = resolveWith(
      { ...baseContract, lei_rate_mode: 'bnr_plus1' },
      fullSideData,
      fullBnr
    );
    expect(plus1('sale', 'lei_rate_source')).toBe(
      'cursul BNR euro din ziua efectuării plății, majorat cu 1%'
    );

    const manual = resolveWith(
      { ...baseContract, lei_rate_mode: 'manual', lei_manual_rate: 5.1 },
      fullSideData,
      fullBnr
    );
    expect(manual('sale', 'lei_rate_source')).toBe('cursul convenit de Părți, de 5.1000 lei/€');
  });

  it('the rate source survives a missing rate — the mode alone carries it', () => {
    // Spre deosebire de chip-urile în lei, ăsta nu depinde de o cifră: fraza 4.1
    // ar rămâne ciuntită („va fi .") dacă s-ar goli.
    const noFeed = resolveWith(baseContract, fullSideData, null);
    expect(noFeed('sale', 'lei_rate_source')).toBe('cursul BNR euro din ziua efectuării plății');

    const manualNoRate = resolveWith(
      { ...baseContract, lei_rate_mode: 'manual', lei_manual_rate: null },
      fullSideData,
      null
    );
    expect(manualNoRate('sale', 'lei_rate_source')).toBe('cursul convenit de Părți');
  });

  it('all BNR-dependent chips stay unresolved without a legal rate', () => {
    const resolve = resolveWith(baseContract, fullSideData, null);
    expect(resolve('sale', 'bnr_rate')).toBeNull();
    expect(resolve('sale', 'price_lei')).toBeNull();
    expect(resolve('sale', 'price_lei_words')).toBeNull();
    const nullRate = resolveWith(baseContract, fullSideData, { rate: null, date: null });
    expect(nullRate('sale', 'bnr_rate')).toBeNull();
    expect(nullRate('sale', 'price_lei')).toBeNull();
    expect(nullRate('sale', 'price_lei_words')).toBeNull();
  });
});

describe('CHIP_CATALOG ↔ resolver alignment', () => {
  /**
   * Unele chip-uri sunt goale PRIN PROIECTARE la un tip de client:
   * `customer.company_name` n-are ce întoarce pentru o persoană fizică, fiindcă
   * formularul ITL are două rubrici distincte („Subsemnatul(a)" / „Subscrisa")
   * și exact asta le ține separate. De-aia cerința e „se rezolvă pe CEL PUȚIN
   * un tip de client", nu „se rezolvă pe fixture-ul PF" — altfel testul ar
   * împinge spre chip-uri care umplu ambele rubrici cu ce se nimerește, adică
   * spre bug-ul pe care tocmai l-am scos.
   */
  const contractPJ: Contract = { ...baseContract, customer: pjCustomer };

  it('every catalog entry resolves for BOTH customer types', () => {
    // Cerința e „și PF, ȘI PJ" — nu „măcar unul". Varianta slabă ar lăsa o
    // gaură exact cât o lipsă care se vede doar la un fel de client: o căsuță
    // stricată pentru persoane fizice ar trece nesemnalată fiindcă merge la
    // firme. Rubricile care nu se aplică unei părți nu au nevoie de scutire —
    // întorc `RUBRICA_NEAPLICABILA` (puncte), adică o valoare, nu un gol.
    const wrapperFor = (contract: Contract) =>
      function Wrapper({ children }: { children: ReactNode }) {
        return (
          <DocumentVariablesProvider contract={contract} sideData={fullSideData} bnr={fullBnr}>
            {children}
          </DocumentVariablesProvider>
        );
      };
    const perTip = {
      PF: renderHook(() => useDocumentVariables(), { wrapper: wrapperFor(baseContract) }),
      PJ: renderHook(() => useDocumentVariables(), { wrapper: wrapperFor(contractPJ) }),
    };

    const { catalog } = perTip.PF.result.current;
    expect(catalog.length).toBeGreaterThan(0);
    for (const entry of catalog) {
      for (const [tip, hook] of Object.entries(perTip)) {
        expect
          .soft(
            hook.result.current.resolve(entry.sourceTable, entry.sourceField),
            `${entry.sourceTable}.${entry.sourceField} (${entry.label}) must resolve for ${tip}`
          )
          .not.toBeNull();
      }
    }
  });

  it('rubricile de persoană fizică și de firmă nu se calcă una pe alta', () => {
    // Bug-ul reparat: firma se tipărea după „Subsemnatul(a)", iar „Subscrisa"
    // rămânea cu puncte. Cele două chip-uri trebuie să fie complementare.
    const wrapperFor = (contract: Contract) =>
      function Wrapper({ children }: { children: ReactNode }) {
        return (
          <DocumentVariablesProvider contract={contract} sideData={fullSideData}>
            {children}
          </DocumentVariablesProvider>
        );
      };
    const pf = renderHook(() => useDocumentVariables(), { wrapper: wrapperFor(baseContract) });
    const pj = renderHook(() => useDocumentVariables(), { wrapper: wrapperFor(contractPJ) });

    // La PF rubrica firmei se tipărește punctată, ca pe formularul tipărit —
    // NU ca „—", care ar susține că nu știm denumirea unei firme inexistente.
    expect(pf.result.current.resolve('customer', 'company_name')).toBe(RUBRICA_NEAPLICABILA);
    expect(pf.result.current.resolve('customer', 'representative_name')).toBe(RUBRICA_NEAPLICABILA);
    expect(pj.result.current.resolve('customer', 'company_name')).toBe('Eco Mobility SRL');
    // Fără sufixul de funcție: formularul îl cere singur imediat după.
    expect(pj.result.current.resolve('customer', 'representative_name')).not.toMatch(
      /în calitate de/
    );
    // „Subsemnatul(a)" rămâne o persoană fizică în ambele cazuri — la un PJ e
    // reprezentantul legal, niciodată firma.
    for (const h of [pf, pj]) {
      const semnatar = h.result.current.resolve('customer', 'signatory_name');
      expect(semnatar).not.toBeNull();
      expect(semnatar).not.toContain('SRL');
    }
  });

  it('catalog has no duplicate (sourceTable, sourceField) pairs', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <DocumentVariablesProvider contract={baseContract} sideData={fullSideData}>
        {children}
      </DocumentVariablesProvider>
    );
    const { result } = renderHook(() => useDocumentVariables(), { wrapper });
    const keys = result.current.catalog.map((e) => `${e.sourceTable}.${e.sourceField}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

// A PJ buyer as the mapper actually stores it: the PF-only identity columns
// are hard-nulled (formValuesToInsert.ts) and the representative's are
// populated. The test_drive + GDPR forms must identify this natural person
// (the representative), while the sale/annex/PV keep naming the company.
const pjRealistic: NonNullable<Contract['customer']> = {
  ...fullCustomer,
  customer_type: 'business',
  company_name: 'Eco Mobility SRL',
  cui: 'ro9876543',
  reg_commerce: 'J12/345/2015',
  cnp: null,
  id_series: null,
  id_number: null,
  id_issued_by: null,
  driving_license_number: null,
  birth_date: null,
  representative_first_name: 'Ana',
  representative_last_name: 'Ionescu',
  representative_position: 'Administrator',
  representative_cnp: '2850515123456',
  representative_id_series: 'XZ',
  representative_id_number: '778899',
  representative_driving_license: 'B99887766',
};

describe('documentVariablesContext resolver — PJ natural-person fixes (F1/F2/F3)', () => {
  const pj = () => resolveWith({ ...baseContract, customer: pjRealistic });

  it('customer.cnp falls back to the representative CNP for a PJ buyer', () => {
    expect(pj()('customer', 'cnp')).toBe('2850515123456');
  });

  it('customer.id_full uses the representative C.I. for a PJ buyer', () => {
    expect(pj()('customer', 'id_full')).toBe('seria XZ nr. 778899');
  });

  it('customer.driving_license uses the representative licence for a PJ buyer', () => {
    expect(pj()('customer', 'driving_license')).toBe('B99887766');
  });

  it('customer.signatory_name is the representative for PJ, the person for PF', () => {
    expect(pj()('customer', 'signatory_name')).toBe('Ana Ionescu');
    expect(resolveWith(baseContract)('customer', 'signatory_name')).toBe('Ion Popescu');
  });

  it('customer.fiscal_id is the company CUI for PJ, the CNP for PF', () => {
    expect(pj()('customer', 'fiscal_id')).toBe('RO9876543');
    expect(resolveWith(baseContract)('customer', 'fiscal_id')).toBe('1900101123456');
  });

  it('customer.full_name still names the COMPANY for a PJ (party, not signer)', () => {
    expect(pj()('customer', 'full_name')).toBe('Eco Mobility SRL');
  });

  it('PF output of the touched chips is byte-identical', () => {
    const r = resolveWith(baseContract);
    expect(r('customer', 'cnp')).toBe('1900101123456');
    expect(r('customer', 'id_full')).toBe('seria RX nr. 123456');
    expect(r('customer', 'driving_license')).toBe('B00123456');
    expect(r('customer', 'full_name')).toBe('Ion Popescu');
  });
});
