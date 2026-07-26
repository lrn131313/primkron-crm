import type { DealershipChipData } from '@/hooks/useDocumentVariablesData';
import { formatIban, resolveBankAccounts } from '@/lib/bankAccounts';

/**
 * Client-side mirror of the PDF chrome logic in `api/_pdf/utils/footer.ts`.
 *
 * The editor preview (DocumentChromeBands) and the preview dialog need the
 * SAME header/footer the server bakes into the PDF, but `api/*` can't be
 * imported from `src/*` (Vercel bundles them separately). This is a
 * deliberate, small duplication — keep the two in sync. The PDF render
 * stays the source of truth for the final document; this is presentation
 * parity for the on-screen preview.
 *
 * ⚠️ „Keep the two in sync" nu mai e doar o rugăminte:
 * `src/lib/__tests__/documentChrome.test.ts` rulează ambele implementări pe
 * aceleași intrări și cere ieșiri identice (mai puțin escaping-ul, pe care doar
 * varianta de server îl face — React escapează singur). Până pe 26 iulie 2026
 * fișierul ăsta n-avea NICIUN test, iar o modificare într-o singură copie trecea
 * de typecheck, de suită și de ochiul liber: PDF-ul ieșea corect, previzualizarea
 * rămânea pe formatul vechi.
 */

/**
 * The official înstrăinare-dobândire form (cvc_national) prints bare — no
 * header/footer. Mirror of `CHROMELESS_DOCUMENT_TYPES` in footer.ts.
 */
const CHROMELESS_DOCUMENT_TYPES: ReadonlySet<string> = new Set(['cvc_national']);

export function hasDocumentChrome(documentType: string): boolean {
  return !CHROMELESS_DOCUMENT_TYPES.has(documentType);
}

const BULLET = ' • ';

function segment(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function joinSegments(segments: Array<string | null>): string {
  return segments.filter((s): s is string => s !== null).join(BULLET);
}

/**
 * Builds the up-to-3 identity footer lines for a dealership, mirroring
 * `buildDealershipFooterLines` (footer.ts). Empty lines are dropped.
 * Returns plain strings — React escapes them on render.
 */
export function buildDealershipFooterLines(dealership: DealershipChipData): string[] {
  const city = segment(dealership.city);
  const address = segment(dealership.address);
  const location = city && address ? `${city}, ${address}` : (city ?? address);
  const cui = segment(dealership.cui);

  const line1 = joinSegments([
    segment(dealership.company_name),
    location,
    segment(dealership.reg_commerce),
    cui ? `CUI ${cui}` : null,
  ]);

  // Un „Cont X: IBAN" per cont, separate prin același •, exact ca la partener.
  // IBAN-ul în grupe de 4, ca în footer1.xml — până pe 26 iulie ieșea lipit.
  const line2 = joinSegments(
    resolveBankAccounts(dealership.bank_accounts, dealership).map(
      (account) => `Cont ${segment(account.bank_name) ?? 'bancar'}: ${formatIban(account.iban)}`
    )
  );

  const line3 = joinSegments([
    segment(dealership.email),
    segment(dealership.website),
    segment(dealership.phone),
  ]);

  return [line1, line2, line3].filter((line) => line.length > 0);
}
