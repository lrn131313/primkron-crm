import { describe, expect, it } from 'vitest';
import {
  formatIban,
  legacyColumnsFromAccounts,
  normalizeIban,
  parseBankAccounts,
  primaryBankAccount,
  resolveBankAccounts,
} from '@/lib/bankAccounts';

const BT = 'RO61BTRLRONCRT0CQ7161901';
const RZB = 'RO86RZBR0000060029080609';

describe('normalizeIban / formatIban', () => {
  it('stochează fără spații și cu majuscule', () => {
    expect(normalizeIban('ro61 btrl roncrt0c q716 1901')).toBe(BT);
  });

  it('afișează în grupe de 4, fără spațiu la coadă', () => {
    expect(formatIban(BT)).toBe('RO61 BTRL RONC RT0C Q716 1901');
    expect(formatIban(BT).endsWith('1901')).toBe(true);
  });

  it('întoarce șir gol pe null, nu „undefined"', () => {
    expect(formatIban(null)).toBe('');
    expect(normalizeIban(undefined)).toBe('');
  });
});

describe('parseBankAccounts', () => {
  it('citește lista stocată și normalizează IBAN-ul', () => {
    const parsed = parseBankAccounts([
      { iban: 'ro61 btrl roncrt0c q716 1901', bank_name: '  BT  ' },
      { iban: RZB, bank_name: 'Raiffeisen', bank_branch: 'Unirii', currency: 'RON' },
    ]);
    expect(parsed).toEqual([
      { iban: BT, bank_name: 'BT', bank_branch: null, currency: null },
      { iban: RZB, bank_name: 'Raiffeisen', bank_branch: 'Unirii', currency: 'RON' },
    ]);
  });

  it('SARE peste elemente stricate în loc să tipărească „Cont : "', () => {
    const parsed = parseBankAccounts([
      { iban: null, bank_name: 'BT' },
      { iban: BT, bank_name: '   ' },
      { iban: 'nuEsteIban', bank_name: 'BT' },
      'text în loc de obiect',
      { iban: RZB, bank_name: 'Raiffeisen' },
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].iban).toBe(RZB);
  });

  it('întoarce listă goală pe orice altceva decât un array', () => {
    expect(parseBankAccounts(null)).toEqual([]);
    expect(parseBankAccounts({ iban: BT, bank_name: 'BT' })).toEqual([]);
    expect(parseBankAccounts('[]')).toEqual([]);
  });
});

describe('resolveBankAccounts — puntea peste faza 2', () => {
  it('preferă lista nouă când există', () => {
    const accounts = resolveBankAccounts([{ iban: RZB, bank_name: 'Raiffeisen' }], {
      iban: BT,
      bank_name: 'BT',
    });
    expect(accounts).toHaveLength(1);
    expect(accounts[0].iban).toBe(RZB);
  });

  it('cade pe coloanele vechi cât timp lista e goală', () => {
    const accounts = resolveBankAccounts([], {
      iban: 'RO61 BTRL RONC RT0C Q716 1901',
      bank_name: 'Banca Transilvania',
      bank_branch: 'Cluj',
    });
    expect(accounts).toEqual([
      { iban: BT, bank_name: 'Banca Transilvania', bank_branch: 'Cluj', currency: 'RON' },
    ]);
  });

  it('un dealership fără niciun cont dă listă goală, nu un cont fantomă', () => {
    expect(resolveBankAccounts([], { iban: null, bank_name: null })).toEqual([]);
  });

  it('păstrează un IBAN vechi fără nume de bancă — subsolul îl scrie „Cont bancar:"', () => {
    // Coloanele plate n-au avut niciodată constrângere, deci rândurile cu IBAN
    // și fără bancă există. A le sări ar șterge linia de plată de pe documentele
    // acelui dealer; banca se citește oricum din IBAN.
    expect(resolveBankAccounts([], { iban: BT, bank_name: null })).toEqual([
      { iban: BT, bank_name: '', bank_branch: null, currency: 'RON' },
    ]);
  });

  it('dar în lista STOCATĂ un element fără bancă e sărit — acolo CHECK-ul o cere', () => {
    expect(parseBankAccounts([{ iban: BT }])).toEqual([]);
  });
});

describe('primaryBankAccount / legacyColumnsFromAccounts', () => {
  it('principalul e primul din listă, fără flag', () => {
    const accounts = parseBankAccounts([
      { iban: BT, bank_name: 'BT' },
      { iban: RZB, bank_name: 'Raiffeisen' },
    ]);
    expect(primaryBankAccount(accounts)?.bank_name).toBe('BT');
  });

  it('coloanele vechi se derivă din principal, ca porțile nemutate să meargă', () => {
    const accounts = parseBankAccounts([
      { iban: BT, bank_name: 'BT', bank_branch: 'Centrală' },
      { iban: RZB, bank_name: 'Raiffeisen' },
    ]);
    expect(legacyColumnsFromAccounts(accounts)).toEqual({
      iban: BT,
      bank_name: 'BT',
      bank_branch: 'Centrală',
    });
  });

  it('listă goală → coloane null, nu șiruri goale (poarta verifică !!iban)', () => {
    expect(legacyColumnsFromAccounts([])).toEqual({
      iban: null,
      bank_name: null,
      bank_branch: null,
    });
  });
});
