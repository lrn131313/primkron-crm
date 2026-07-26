/**
 * GEAMĂNUL de server al lui `src/lib/bankAccounts.ts`.
 *
 * `api/*` nu importă din `src/*` — convenția e respectată în tot repo-ul, iar
 * lanțul de tipuri al renderer-ului trage puppeteer-core, deci o legătură între
 * cele două arbori ar risca bundle-ul funcției. Aici e duplicat DOAR subsetul de
 * care are nevoie subsolul PDF-ului.
 *
 * ⚠️ Cele două copii sunt ținute în pas de un TEST DE PARITATE
 * (`api/_pdf/utils/__tests__/bankAccountsParity.test.ts`), care rulează ambele
 * implementări pe aceleași intrări și cere ieșiri identice. Testul poate importa
 * din `src/` fiindcă nu ajunge niciodată în bundle-ul deployat. Dacă modifici
 * fișierul ăsta fără perechea lui, testul cade — exact scenariul pe care
 * duplicarea îl face altfel invizibil.
 */

export type BankAccount = {
  iban: string;
  bank_name: string;
  bank_branch: string | null;
  currency: string | null;
};

const IBAN_ENVELOPE = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;

export const normalizeIban = (raw: string | null | undefined): string =>
  (raw ?? '').replace(/\s+/g, '').toUpperCase();

export const formatIban = (raw: string | null | undefined): string => {
  const normalized = normalizeIban(raw);
  if (!normalized) return '';
  return normalized.replace(/(.{4})/g, '$1 ').trim();
};

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

export const parseBankAccounts = (value: unknown): BankAccount[] => {
  if (!Array.isArray(value)) return [];
  const accounts: BankAccount[] = [];
  for (const raw of value) {
    if (typeof raw !== 'object' || raw === null) continue;
    const entry = raw as Record<string, unknown>;
    const iban = normalizeIban(typeof entry.iban === 'string' ? entry.iban : null);
    if (!IBAN_ENVELOPE.test(iban)) continue;
    if (!isNonEmptyString(entry.bank_name)) continue;
    accounts.push({
      iban,
      bank_name: entry.bank_name.trim(),
      bank_branch: isNonEmptyString(entry.bank_branch) ? entry.bank_branch.trim() : null,
      currency: isNonEmptyString(entry.currency) ? entry.currency.trim() : null,
    });
  }
  return accounts;
};

export const resolveBankAccounts = (
  stored: unknown,
  legacy: { iban?: string | null; bank_name?: string | null; bank_branch?: string | null }
): BankAccount[] => {
  const accounts = parseBankAccounts(stored);
  if (accounts.length > 0) return accounts;

  const iban = normalizeIban(legacy.iban);
  if (!IBAN_ENVELOPE.test(iban)) return [];
  // Numele băncii NU e obligatoriu pe calea veche (coloanele n-au constrângere);
  // subsolul cade pe „Cont bancar: …". Vezi perechea din src/lib/bankAccounts.ts.
  return [
    {
      iban,
      bank_name: isNonEmptyString(legacy.bank_name) ? legacy.bank_name.trim() : '',
      bank_branch: isNonEmptyString(legacy.bank_branch) ? legacy.bank_branch.trim() : null,
      currency: 'RON',
    },
  ];
};
