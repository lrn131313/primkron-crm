import { describe, expect, it } from 'vitest';
import {
  buildContractChrome,
  buildDealershipFooterLines,
  CHROMELESS_DOCUMENT_TYPES,
  type DealershipChromeIdentity,
} from '../footer.js';

/** Partner reference data (HardTech Motors footer1.xml). */
const fullIdentity: DealershipChromeIdentity = {
  company_name: 'HardTech Motors SRL',
  cui: '49548767',
  reg_commerce: 'J2024000398080',
  address: 'Str. Buzesti 11',
  city: 'Brasov',
  phone: '0723114114',
  email: 'office@hardtechmotors.com',
  website: 'hardtech.ro',
  // Draftul partenerului are DOUA conturi pe rândul 2 — acesta e cazul de
  // referință.
  bank_accounts: [
    { iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: 'BT' },
    { iban: 'RO86RZBR0000060029080609', bank_name: 'Raiffeisen' },
  ],
  logo_base64: null,
};

/** Un singur cont — cazul obișnuit al unui dealer mic. */
const oneAccount: DealershipChromeIdentity = {
  ...fullIdentity,
  bank_accounts: [{ iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: 'BT' }],
};

describe('buildDealershipFooterLines', () => {
  it('renders the 3 partner-parity lines exactly, cu AMBELE conturi pe rândul 2', () => {
    // Byte-identic cu word/footer1.xml al partenerului, inclusiv separatorul
    // dintre conturi (același „ • " ca între celelalte segmente).
    expect(buildDealershipFooterLines(fullIdentity)).toEqual([
      'HardTech Motors SRL • Brasov, Str. Buzesti 11 • J2024000398080 • CUI 49548767',
      'Cont BT: RO61 BTRL RONC RT0C Q716 1901 • Cont Raiffeisen: RO86 RZBR 0000 0600 2908 0609',
      'office@hardtechmotors.com • hardtech.ro • 0723114114',
    ]);
  });

  it('un singur cont dă exact rândul de dinainte', () => {
    expect(buildDealershipFooterLines(oneAccount)[1]).toBe(
      'Cont BT: RO61 BTRL RONC RT0C Q716 1901'
    );
  });

  it('grupează IBAN-ul în 4, chiar dacă în coloană e stocat lipit', () => {
    // Regresie: până pe 26.07.2026 rândul lua valoarea brută și ieșea
    // „RO61BTRLRONCRT0CQ7161901", nicăieri așa în drafturile partenerului.
    const lines = buildDealershipFooterLines({
      ...fullIdentity,
      bank_accounts: [{ iban: 'ro61btrlroncrt0cq7161901', bank_name: 'BT' }],
    });
    expect(lines[1]).toBe('Cont BT: RO61 BTRL RONC RT0C Q716 1901');
  });

  it('omits line 2 entirely when there is no account', () => {
    const lines = buildDealershipFooterLines({ ...fullIdentity, bank_accounts: [] });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('HardTech Motors SRL');
    expect(lines[1]).toBe('office@hardtechmotors.com • hardtech.ro • 0723114114');
  });

  it('sare peste un cont stricat în loc să tipărească „Cont : "', () => {
    const lines = buildDealershipFooterLines({
      ...fullIdentity,
      bank_accounts: [{ iban: 'RO61BTRLRONCRT0CQ7161901' }, { iban: 'gresit', bank_name: 'X' }],
    });
    expect(lines).toHaveLength(2);
  });

  it('skips a missing website without a dangling bullet', () => {
    const lines = buildDealershipFooterLines({ ...fullIdentity, website: null });
    expect(lines[2]).toBe('office@hardtechmotors.com • 0723114114');
  });

  it('skips missing city/address halves of the location segment', () => {
    const noCity = buildDealershipFooterLines({ ...fullIdentity, city: null });
    expect(noCity[0]).toBe('HardTech Motors SRL • Str. Buzesti 11 • J2024000398080 • CUI 49548767');

    const noAddress = buildDealershipFooterLines({ ...fullIdentity, address: null });
    expect(noAddress[0]).toBe('HardTech Motors SRL • Brasov • J2024000398080 • CUI 49548767');

    const neither = buildDealershipFooterLines({ ...fullIdentity, city: null, address: null });
    expect(neither[0]).toBe('HardTech Motors SRL • J2024000398080 • CUI 49548767');
  });

  it('treats whitespace-only values as missing', () => {
    const lines = buildDealershipFooterLines({
      ...fullIdentity,
      reg_commerce: '   ',
      website: '\t',
    });
    expect(lines[0]).toBe('HardTech Motors SRL • Brasov, Str. Buzesti 11 • CUI 49548767');
    expect(lines[2]).toBe('office@hardtechmotors.com • 0723114114');
  });

  it('HTML-escapes values (&, <)', () => {
    const lines = buildDealershipFooterLines({
      ...fullIdentity,
      company_name: 'Moga & Fiii <SRL>',
      website: 'moga.ro?a=1&b=2',
    });
    expect(lines[0]).toContain('Moga &amp; Fiii &lt;SRL&gt;');
    expect(lines[0]).not.toContain('<SRL>');
    expect(lines[2]).toContain('moga.ro?a=1&amp;b=2');
  });
});

describe('buildContractChrome', () => {
  it('returns undefined (bare render) for cvc_national', () => {
    expect(CHROMELESS_DOCUMENT_TYPES.has('cvc_national')).toBe(true);
    expect(buildContractChrome(fullIdentity, 'cvc_national')).toBeUndefined();
  });

  it('builds full chrome for chromed types, normalising the logo data URI', () => {
    const chrome = buildContractChrome({ ...fullIdentity, logo_base64: 'aGVsbG8=' }, 'oferta');
    expect(chrome).toBeDefined();
    expect(chrome?.logoBase64).toBe('data:image/png;base64,aGVsbG8=');
    expect(chrome?.companyName).toBe('HardTech Motors SRL');
    expect(chrome?.showPageNumbers).toBe(true);
    expect(chrome?.footerLines).toHaveLength(3);
  });

  it('keeps an already-prefixed data URI and a null logo as-is', () => {
    const dataUri = 'data:image/jpeg;base64,aGVsbG8=';
    expect(buildContractChrome({ ...fullIdentity, logo_base64: dataUri }, 'gdpr')?.logoBase64).toBe(
      dataUri
    );
    expect(buildContractChrome(fullIdentity, 'gdpr')?.logoBase64).toBeNull();
  });
});
