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
  // referință. Coloanele plate rămân goale: `resolveBankAccounts` preferă lista.
  bank_accounts: [
    { iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: 'BT' },
    { iban: 'RO86RZBR0000060029080609', bank_name: 'Raiffeisen' },
  ],
  iban: null,
  bank_name: null,
  bank_branch: null,
  logo_base64: null,
};

/** Aceeași firmă, dar cu contul încă în cele trei coloane vechi (pre-migrare). */
const legacyIdentity: DealershipChromeIdentity = {
  ...fullIdentity,
  bank_accounts: [],
  iban: 'RO61 BTRL RONC RT0C Q716 1901',
  bank_name: 'BT',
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
    const lines = buildDealershipFooterLines({
      ...fullIdentity,
      bank_accounts: [{ iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: 'BT' }],
    });
    expect(lines[1]).toBe('Cont BT: RO61 BTRL RONC RT0C Q716 1901');
  });

  it('citește coloanele vechi cât timp lista nouă e goală (faza 2 a migrării)', () => {
    expect(buildDealershipFooterLines(legacyIdentity)[1]).toBe(
      'Cont BT: RO61 BTRL RONC RT0C Q716 1901'
    );
  });

  it('grupează IBAN-ul în 4, chiar dacă în coloană e lipit', () => {
    // Regresie: până pe 26.07.2026 rândul lua coloana brută și ieșea
    // „RO61BTRLRONCRT0CQ7161901", nicăieri așa în drafturile partenerului.
    const lines = buildDealershipFooterLines({
      ...legacyIdentity,
      iban: 'ro61btrlroncrt0cq7161901',
    });
    expect(lines[1]).toBe('Cont BT: RO61 BTRL RONC RT0C Q716 1901');
  });

  it('omits line 2 entirely when there is no IBAN', () => {
    const lines = buildDealershipFooterLines({ ...legacyIdentity, iban: null });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('HardTech Motors SRL');
    expect(lines[1]).toBe('office@hardtechmotors.com • hardtech.ro • 0723114114');
  });

  it("falls back to 'bancar' when the IBAN has no bank name", () => {
    const lines = buildDealershipFooterLines({ ...legacyIdentity, bank_name: null });
    expect(lines[1]).toBe('Cont bancar: RO61 BTRL RONC RT0C Q716 1901');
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
