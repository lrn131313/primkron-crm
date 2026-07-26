import { AlertTriangle } from 'lucide-react';
import { formatContractPriceEUR, type PriceCurrencyStyle } from '@/lib/contractFieldFormat';

export interface PriceArithmeticIssue {
  /**
   * `missing-discount` — prețul de vânzare e sub cel de listă, dar câmpul
   * Discount e gol, deci linia „Reducere comercială" iese „—" și diferența
   * rămâne neexplicată pe hârtie.
   * `mismatch` — toate trei sunt completate, dar nu se adună.
   */
  kind: 'missing-discount' | 'mismatch';
  listPrice: number;
  discount: number;
  salePrice: number;
  /** Cât ar trebui să fie prețul de vânzare: listă − reducere. */
  implied: number;
}

/**
 * Verificarea aritmetică între cele trei sume tipărite (user 2026-07-26:
 * „Facem verificarea de sume între ele").
 *
 * Ofertă și Anexa 1 tipăresc, una sub alta: Preț Listă Autoturism / Reducere
 * comercială / VALOARE PLATĂ. În draftul partenerului aritmetica se închide —
 * 21.900 − 300 = 21.600. La noi prețul de listă vine de pe mașină, iar reducerea
 * și prețul de vânzare sunt câmpuri independente în formular, deci nimic nu
 * împiedica emiterea unui document în care cele trei cifre nu se adună. Clientul
 * le vede pe hârtie; noi nu.
 *
 * Compară valorile ROTUNJITE fiindcă exact așa se tipăresc (zero zecimale, vezi
 * `formatContractPriceEUR`) — altfel 21.500,40 − 300 = 21.200,40 ar fi semnalat
 * ca eroare deși pe document scrie 21.500 − 300 = 21.200.
 */
export function checkPriceArithmetic(input: {
  listPrice: number | null | undefined;
  discount: number | null | undefined;
  salePrice: number | null | undefined;
}): PriceArithmeticIssue | null {
  const listPrice = Number(input.listPrice);
  const salePrice = Number(input.salePrice);
  // Fără preț de listă pe mașină nu există al treilea termen de comparat, iar
  // fără preț de vânzare formularul se oprește oricum în schema (preț > 0).
  if (!(listPrice > 0) || !(salePrice > 0)) return null;

  const discount = Number(input.discount) || 0;
  if (Math.round(listPrice) - Math.round(discount) === Math.round(salePrice)) return null;

  return {
    kind: discount === 0 && salePrice < listPrice ? 'missing-discount' : 'mismatch',
    listPrice,
    discount,
    salePrice,
    implied: listPrice - discount,
  };
}

/**
 * Avertizare, NU blocare (aceeași alegere ca la `DuplicateDocumentWarning`):
 * diferența poate fi intenționată — extraopțiuni montate, taxe, o mașină vândută
 * peste prețul de listă. Dealerul vede cifra care nu se potrivește și decide.
 * Stilul urmează convenția de notă chihlimbarie din formularele de documente.
 */
export function PriceArithmeticWarning({
  issue,
  currencyStyle,
}: {
  issue: PriceArithmeticIssue | null;
  /** Aceeași monedă pe care o va tipări documentul — altfel avertizarea ar
   * cita „21.500€" acolo unde pe hârtie scrie „21.500 euro". */
  currencyStyle: PriceCurrencyStyle;
}) {
  if (!issue) return null;

  const money = (v: number) => formatContractPriceEUR(v, currencyStyle);
  const gap = Math.abs(issue.implied - issue.salePrice);

  return (
    <div className="space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
      <p className="flex items-start gap-2 text-sm font-semibold text-foreground">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Sumele de pe document nu se închid</span>
      </p>
      {issue.kind === 'missing-discount' ? (
        <p className="text-sm text-foreground">
          Prețul de vânzare e cu {money(gap)} sub prețul de listă al mașinii (
          {money(issue.listPrice)}), dar „Discount" e gol — pe document, linia „Reducere comercială"
          iese „—", deci diferența rămâne neexplicată.
        </p>
      ) : (
        <p className="text-sm text-foreground">
          {money(issue.listPrice)} − {money(issue.discount)} = {money(issue.implied)}, dar prețul de
          vânzare e {money(issue.salePrice)}.
        </p>
      )}
      <p className="pt-1 text-xs text-muted-foreground">
        Documentul tipărește cele trei sume una sub alta, deci clientul vede diferența. Poți
        continua dacă e intenționată (dotări suplimentare, taxe); altfel corectează discountul sau
        prețul.
      </p>
    </div>
  );
}
