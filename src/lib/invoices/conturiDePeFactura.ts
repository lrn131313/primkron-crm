/**
 * Conturile bancare de tipărit pe o factură.
 *
 * # De ce toate, nu unul
 *
 * Ownerul, 20 aug 2026: *„Pe factura vor aparea ambele conturi bancare."*
 * PRIMKRON are două (BCR şi Banca Transilvania); un dealer poate avea şi el
 * două. Cine plăteşte prin cealaltă bancă, văzând un singur IBAN, face un
 * transfer inter-bancar degeaba — sau sună să întrebe.
 *
 * # De unde vin
 *
 * Din POZA de pe factură (`invoices.supplier_bank_accounts`), niciodată din
 * fişa vie a firmei: o factură din august se retipăreşte în decembrie cu
 * conturile din august. Facturile de dinainte de 20 aug 2026 n-au listă, doar
 * rubrica veche `supplier_iban` — un act emis nu se rescrie, deci pentru ele se
 * citeşte ea.
 *
 * # Eticheta
 *
 * Moneda apare doar dacă o ştim: „IBAN (RON):" pe un cont care spune RON,
 * „IBAN:" pe unul care nu spune nimic. Nu se ghiceşte — un IBAN nu-şi poartă
 * moneda în cifre, iar un cont etichetat greşit trimite banii pe drumul scump.
 *
 * ⚠️ Funcţia asta există de DOUĂ ori: aici, pentru ecran, şi în
 * `api/_pdf/data/fetchInvoiceData.ts`, pentru hârtie. `api/` nu importă din
 * `src/`. Paza care le ţine la fel e `__tests__/conturileDePeFactura.test.ts`.
 */

/** Un cont bancar aşa cum stă îngheţat pe factură. */
export interface ContInghetat {
  iban?: string | null;
  bank_name?: string | null;
  currency?: string | null;
}

export interface ContDeTiparit {
  eticheta: string;
  iban: string;
  banca: string | null;
}

export function conturileDePeFactura(
  lista: unknown,
  ibanVechi: string | null | undefined,
  bancaVeche?: string | null
): ContDeTiparit[] {
  const conturi = Array.isArray(lista) ? (lista as ContInghetat[]) : [];
  const dinLista = conturi
    .filter((c) => typeof c?.iban === 'string' && c.iban.trim() !== '')
    .map((c) => ({
      eticheta: c.currency ? `IBAN (${c.currency}):` : 'IBAN:',
      iban: (c.iban as string).trim(),
      banca: c.bank_name?.trim() || null,
    }));
  if (dinLista.length > 0) return dinLista;
  return ibanVechi
    ? [{ eticheta: 'IBAN:', iban: ibanVechi, banca: bancaVeche?.trim() || null }]
    : [];
}
