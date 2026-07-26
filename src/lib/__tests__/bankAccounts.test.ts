import { describe, expect, it } from 'vitest';
import {
  formatIban,
  normalizeIban,
  parseBankAccounts,
  primaryBankAccount,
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

describe('primaryBankAccount', () => {
  it('principalul e primul din listă, fără flag', () => {
    const accounts = parseBankAccounts([
      { iban: BT, bank_name: 'BT' },
      { iban: RZB, bank_name: 'Raiffeisen' },
    ]);
    expect(primaryBankAccount(accounts)?.bank_name).toBe('BT');
  });

  it('listă goală → null, nu un cont fantomă', () => {
    expect(primaryBankAccount([])).toBeNull();
  });
});
