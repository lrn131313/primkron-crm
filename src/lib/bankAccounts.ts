/**
 * Conturile bancare ale dealershipului — forma stocată în
 * `dealerships.bank_accounts` (jsonb, migrarea 20260726080912) și helperele care
 * o citesc, o normalizează și o formatează.
 *
 * ORDINEA E SEMNIFICATIVĂ. Elementul [0] e contul principal: cel de pe facturi,
 * din e-Factura și din preambulul contractului cadru. Subsolul documentelor le
 * listează pe toate. Nu există flag `is_primary` — ordinea îl înlocuiește, și de
 * aceea nu poate exista ambiguitate „două conturi principale".
 *
 * ⚠️ `api/_pdf/utils/footer.ts` NU poate importa din `src/` (ar lega bundle-ul
 * de client de puppeteer, prin lanțul de tipuri al renderer-ului), deci partea
 * de care are nevoie subsolul e duplicată acolo deliberat, cu un test de
 * paritate între cele două. Vezi comentariul din capul acelui fișier.
 */

/**
 * `type`, nu `interface`, DELIBERAT: o interfață nu e atribuibilă tipului `Json`
 * generat de Supabase (care are index signature), deci scrierea coloanei n-ar
 * mai compila. Un alias de tip e.
 */
export type BankAccount = {
  /** NORMALIZAT la scriere: majuscule, fără spații. Formatarea e la afișare. */
  iban: string;
  bank_name: string;
  bank_branch: string | null;
  currency: string | null;
};

/**
 * Câte conturi acceptă interfața. Baza permite 5; limita de aici e dictată de
 * subsolul PDF-ului, măsurat cu Chrome real: blocul de identitate are 136mm
 * lățime și un buget sigur de 4 rânduri, dintre care unul e deja rezervat
 * înfășurării adresei. Două conturi cu nume scurte ocupă 102mm pe un rând; trei
 * rup rândul și subsolul urcă peste text — nu se taie, se SUPRAPUNE, deci nu se
 * observă la corectură. Documentele partenerului au exact două conturi.
 *
 * Ca să crească peste 2, trebuie mărită marginea de jos a paginii
 * (`api/_pdf/renderer.ts`) ȘI oglindită în ghidul de paginare al editorului —
 * ceea ce reașază textul pe toate documentele existente.
 */
export const MAX_BANK_ACCOUNTS = 2;

/** Plicul ISO 13616, nu regula românească — aceeași lărgime ca CHECK-ul din DB. */
const IBAN_ENVELOPE = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;
/** Regula strictă cerută în formulare (24 de caractere, prefix RO). */
export const ROMANIAN_IBAN = /^RO\d{2}[A-Z]{4}[A-Z0-9]{16}$/;

/** Majuscule, fără spații — forma în care IBAN-ul se STOCHEAZĂ. */
export const normalizeIban = (raw: string | null | undefined): string =>
  (raw ?? '').replace(/\s+/g, '').toUpperCase();

/** Grupe de 4, forma în care IBAN-ul se CITEȘTE pe hârtie. */
export const formatIban = (raw: string | null | undefined): string => {
  const normalized = normalizeIban(raw);
  if (!normalized) return '';
  return normalized.replace(/(.{4})/g, '$1 ').trim();
};

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/**
 * Citire tolerantă a coloanei jsonb. Elementele care nu au IBAN valid și nume de
 * bancă sunt SĂRITE, nu reparate: CHECK-ul din bază le respinge deja la scriere,
 * iar un element stricat strecurat pe altă cale ar tipări „Cont : " pe un
 * document dat clientului. Mai bine lipsește un rând decât să apară unul gol.
 */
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

/**
 * Sursa unică pentru cititori, cât timp coloanele vechi mai există (faza 2).
 * Dacă lista nouă e goală — dealership neatins de la migrare, sau un rând scris
 * de un formular încă nemutat — cade înapoi pe cele trei coloane plate. Astfel
 * niciun cititor nu trebuie să știe în ce fază e migrarea.
 *
 * Dispare la faza 3, odată cu `iban` / `bank_name` / `bank_branch`.
 */
export const resolveBankAccounts = (
  stored: unknown,
  legacy: { iban?: string | null; bank_name?: string | null; bank_branch?: string | null }
): BankAccount[] => {
  const accounts = parseBankAccounts(stored);
  if (accounts.length > 0) return accounts;

  const iban = normalizeIban(legacy.iban);
  if (!IBAN_ENVELOPE.test(iban)) return [];
  // Numele băncii NU e obligatoriu pe calea veche, spre deosebire de lista
  // stocată (unde CHECK-ul îl cere). Cele trei coloane n-au avut niciodată vreo
  // constrângere, deci există rânduri cu IBAN și fără bancă — iar subsolul le
  // tipărea „Cont bancar: RO61…", ceea ce e perfect utilizabil: clientul are
  // unde plăti, iar banca se citește oricum din IBAN. Le-am fi pierdut tăcut.
  return [
    {
      iban,
      bank_name: isNonEmptyString(legacy.bank_name) ? legacy.bank_name.trim() : '',
      bank_branch: isNonEmptyString(legacy.bank_branch) ? legacy.bank_branch.trim() : null,
      currency: 'RON',
    },
  ];
};

/** Contul de pe facturi, din e-Factura și din preambulul contractului cadru. */
export const primaryBankAccount = (accounts: BankAccount[]): BankAccount | null =>
  accounts[0] ?? null;

/**
 * Cele trei coloane vechi, derivate din contul principal. Formularele scriu ȘI
 * lista nouă, ȘI coloanele astea, în același UPDATE — altfel poarta de
 * finalizare a onboarding-ului (care verifică literal `dealerships.iban`) și
 * ceilalți cititori nemutați încă s-ar rupe tăcut la mijlocul migrării.
 */
export const legacyColumnsFromAccounts = (accounts: BankAccount[]) => {
  const primary = primaryBankAccount(accounts);
  return {
    iban: primary?.iban ?? null,
    bank_name: primary?.bank_name ?? null,
    bank_branch: primary?.bank_branch ?? null,
  };
};
