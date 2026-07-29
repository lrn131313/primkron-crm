import { describe, expect, it } from 'vitest';
import type { DealershipChipData } from '@/hooks/useDocumentVariablesData';
import { buildDealershipFooterLines, hasDocumentChrome } from '@/lib/documentChrome';
import {
  buildDealershipFooterLines as buildServerLines,
  escapeHtml,
} from '../../../api/_pdf/utils/footer.js';

/**
 * Subsolul documentelor există în DOUĂ exemplare identice: `src/lib/documentChrome.ts`
 * (previzualizarea din editor) și `api/_pdf/utils/footer.ts` (PDF-ul real).
 * Duplicarea e deliberată — `api/*` nu importă din `src/*` — dar până pe 26 iulie
 * 2026 doar varianta de server avea teste, iar o modificare într-o singură copie
 * trecea de typecheck, de suită și de ochiul liber: PDF-ul ieșea corect,
 * previzualizarea rămânea pe formatul vechi (sau invers).
 *
 * Testul ăsta importă AMBELE implementări și le cere aceeași ieșire. Importul
 * din `api/` e legal aici fiindcă un test nu ajunge niciodată în bundle-ul
 * deployat — restricția e despre ce se împachetează, nu despre ce se rulează la
 * verificare.
 */

const identity: DealershipChipData = {
  company_name: 'HardTech Motors SRL',
  cui: '49548767',
  reg_commerce: 'J2024000398080',
  address: 'Str. Buzesti 11',
  city: 'Brasov',
  county: 'Brasov',
  postal_code: '500001',
  country: 'Romania',
  phone: '0723114114',
  email: 'office@hardtechmotors.com',
  website: 'hardtech.ro',
  bank_accounts: [
    { iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: 'BT' },
    { iban: 'RO86RZBR0000060029080609', bank_name: 'Raiffeisen' },
  ],
  vat_payer: true,
  representative_name: 'Ion Popescu',
  representative_title: 'Administrator',
  // Actul reprezentantului — cerut de formularul ITL 054. „Date
  // complete\" înseamnă și pe astea, altfel testul de catalog ar
  // raporta o gaură care e a fixturii, nu a chip-ului.
  representative_id_series: 'BV',
  representative_id_number: '445566',
  logo_url: null,
  signature_url: null,
};

describe('buildDealershipFooterLines (previzualizare)', () => {
  it('scrie ambele conturi pe rândul 2, ca în footer1.xml al partenerului', () => {
    expect(buildDealershipFooterLines(identity)).toEqual([
      'HardTech Motors SRL • Brasov, Str. Buzesti 11 • J2024000398080 • CUI 49548767',
      'Cont BT: RO61 BTRL RONC RT0C Q716 1901 • Cont Raiffeisen: RO86 RZBR 0000 0600 2908 0609',
      'office@hardtechmotors.com • hardtech.ro • 0723114114',
    ]);
  });

  it('un singur cont dă un singur „Cont X: …"', () => {
    const lines = buildDealershipFooterLines({
      ...identity,
      bank_accounts: [{ iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: 'BT' }],
    });
    expect(lines[1]).toBe('Cont BT: RO61 BTRL RONC RT0C Q716 1901');
  });

  it('sare rândul 2 de tot când nu există niciun cont', () => {
    const lines = buildDealershipFooterLines({ ...identity, bank_accounts: [] });
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('office@hardtechmotors.com • hardtech.ro • 0723114114');
  });

  it('contractul național se tipărește gol, fără antet și subsol', () => {
    expect(hasDocumentChrome('cvc_national')).toBe(false);
    expect(hasDocumentChrome('cvc_cadru')).toBe(true);
  });
});

describe('paritate previzualizare ↔ PDF', () => {
  // Singura diferență permisă între cele două: varianta de server escapează
  // HTML, fiindcă renderer-ul îi concatenează rândurile verbatim în
  // footerTemplate; React escapează singur. Deci comparăm ieșirea de client
  // trecută prin același escape.
  const cases: Array<[string, Partial<DealershipChipData>]> = [
    ['două conturi', {}],
    ['un cont', { bank_accounts: [{ iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: 'BT' }] }],
    ['niciun cont', { bank_accounts: [] }],
    ['cont stricat, sărit', { bank_accounts: [{ iban: 'RO61BTRLRONCRT0CQ7161901' }] }],
    ['IBAN nevalid, sărit', { bank_accounts: [{ iban: 'gresit', bank_name: 'BT' }] }],
    ['fără website', { website: null }],
    ['fără oraș', { city: null }],
    ['fără adresă', { address: null }],
    ['spații goale', { reg_commerce: '   ', website: '\t' }],
    ['caractere HTML', { company_name: 'Moga & Fiii <SRL>', website: 'moga.ro?a=1&b=2' }],
    ['bancă cu &', { bank_accounts: [{ iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: 'A & B' }] }],
  ];

  it.each(cases)('%s — aceleași rânduri în ambele exemplare', (_name, override) => {
    const input = { ...identity, ...override };
    const client = buildDealershipFooterLines(input).map(escapeHtml);
    const server = buildServerLines(input);
    expect(client).toEqual(server);
  });
});
