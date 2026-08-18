/**
 * Cotele de TVA din România și recalcularea liniilor de factură.
 *
 * ## De ce e un modul, nu un număr
 *
 * Cota era scrisă de mână `19` în trei locuri independente: `useInvoices.ts`,
 * funcția `auto_generate_deal_drafts` din bază (de două ori, ca `/1.19`) și
 * implicitul coloanei `invoice_lines.vat_rate`. Trei locuri care trebuie
 * schimbate împreună înseamnă, în practică, trei locuri care se desincronizează.
 *
 * Cota standard e **21%** din 1 august 2025 (Legea 141/2025). Facturile emise
 * ÎNAINTE de acea dată rămân la cota lor — un document fiscal nu se recalculează
 * niciodată retroactiv. De-aceea cota trăiește pe LINIE, nu global: aceeași bază
 * de date conține legitim facturi la 19% și la 21%.
 */

/** Cota standard aplicabilă facturilor emise ACUM. */
export const COTA_TVA_STANDARD = 21;

/**
 * Cotele pe care utilizatorul le poate alege.
 *
 * 21% standard și 11% redusă sunt cele în vigoare. 0% acoperă operațiunile
 * scutite. Cotele istorice (19%, 9%, 5%) rămân în listă fiindcă o ciornă poate
 * corecta o factură dintr-o perioadă anterioară, iar interfața n-are voie să
 * refuze o cotă care a fost legală atunci.
 */
export const COTE_TVA: ReadonlyArray<{ valoare: number; eticheta: string }> = [
  { valoare: 21, eticheta: '21% — cotă standard' },
  { valoare: 11, eticheta: '11% — cotă redusă' },
  { valoare: 19, eticheta: '19% — standard, până la 31.07.2025' },
  { valoare: 9, eticheta: '9% — redusă, istorică' },
  { valoare: 5, eticheta: '5% — redusă, istorică' },
  { valoare: 0, eticheta: '0% — scutit' },
];

export function esteCotaTvaValida(cota: number): boolean {
  return COTE_TVA.some((c) => c.valoare === cota);
}

/** Rotunjire la bani. Fără ea, sumele nu mai închid la a doua zecimală. */
function laBani(x: number): number {
  return Math.round(x * 100) / 100;
}

/**
 * Descompune o sumă CU TVA în bază și taxă.
 *
 * Folosită la crearea facturii dintr-o vânzare: prețul negociat cu clientul e
 * cel final, cu TVA inclus. Baza se calculează din el, nu invers.
 *
 * Taxa se obține prin scădere, nu prin înmulțire separată — altfel
 * `bază + taxă` poate să nu dea exact totalul, iar regula BR-CO-15 a ANAF
 * verifică fix egalitatea asta.
 */
export function descompuneDinTotal(
  totalCuTva: number,
  cota: number
): { baza: number; tva: number; total: number } {
  const total = laBani(totalCuTva);
  const baza = laBani(total / (1 + cota / 100));
  return { baza, tva: laBani(total - baza), total };
}

/**
 * Recalculează o linie când i se schimbă cota, păstrând TOTALUL CU TVA.
 *
 * Alegerea nu e arbitrară. Factura se naște dintr-o vânzare, iar
 * `sales.sale_price` e prețul negociat cu clientul — suma pe care o plătește
 * efectiv. Dacă schimbarea cotei ar păstra baza și ar mișca totalul, factura
 * ar înceta să corespundă înțelegerii, tăcut. Invers, păstrând totalul, se
 * mișcă doar împărțirea internă între bază și taxă — ceea ce e exact ce
 * înseamnă o corecție de cotă pe o ciornă.
 */
export function recalculeazaLinieLaCotaNoua(
  linie: { quantity: number; line_total: number; vat_amount: number },
  cotaNoua: number
): { unit_price: number; line_total: number; vat_amount: number } {
  const totalCuTva = laBani(linie.line_total + linie.vat_amount);
  const { baza, tva } = descompuneDinTotal(totalCuTva, cotaNoua);
  const cantitate = linie.quantity > 0 ? linie.quantity : 1;
  return {
    unit_price: laBani(baza / cantitate),
    line_total: baza,
    vat_amount: tva,
  };
}

/**
 * O linie nouă de factură, din ce introduce omul: cantitate, preţ unitar, cotă.
 *
 * # De ce cota NU se alege liber
 *
 * Cota vine de pe FACTURĂ, nu din capul dealerului. O factură în regim de marjă
 * (art. 312) sau emisă de o firmă neplătitoare de TVA (art. 310) n-are TVA pe
 * hârtie; o linie cu 21% pe un astfel de document l-ar contrazice pe el însuşi,
 * iar cifra ar pleca aşa la ANAF. Apelantul citeşte cota de pe factură şi o
 * trimite aici — funcţia doar socoteşte.
 *
 * # Ce înseamnă `pretUnitar`
 *
 * În regim normal e preţul FĂRĂ TVA — aşa scrie şi în capul coloanei de pe
 * factură. La cotă 0 (marjă / neplătitor) taxa e ori înăuntrul preţului, ori
 * inexistentă, iar formula dă `vat_amount = 0` de la sine: acelaşi rezultat pe
 * care-l scrie şi declanşatorul din bază (`v_baza := v_total`).
 */
export function linieNoua(intrare: { cantitate: number; pretUnitar: number; cota: number }): {
  quantity: number;
  unit_price: number;
  line_total: number;
  vat_rate: number;
  vat_amount: number;
} {
  const total = laBani(intrare.cantitate * intrare.pretUnitar);
  return {
    quantity: intrare.cantitate,
    unit_price: laBani(intrare.pretUnitar),
    line_total: total,
    vat_rate: intrare.cota,
    vat_amount: laBani((total * intrare.cota) / 100),
  };
}

/**
 * Cota de TVA a unei facturi — cea pe care o primeşte o linie NOUĂ.
 *
 * Se citeşte de pe factură, în ordinea în care sursele sunt de încredere:
 *   1. cota liniilor care există deja — sigur potriveşte documentul;
 *   2. altfel, dacă factura n-are TVA în antet, cota e 0 (marjă / neplătitor);
 *   3. altfel, cota standard.
 *
 * Pasul 2 nu e o presupunere: `vat_total = 0` pe o factură cu valoare înseamnă
 * exact că documentul a fost emis fără TVA.
 */
export function cotaFacturii(factura: {
  invoice_lines?: ReadonlyArray<{ vat_rate: number }> | null;
  vat_total?: number | null;
  total_with_vat?: number | null;
}): number {
  const cuCota = (factura.invoice_lines ?? []).find((l) => l.vat_rate > 0);
  if (cuCota) return cuCota.vat_rate;
  if ((factura.invoice_lines ?? []).length > 0) return 0;
  if (Number(factura.vat_total ?? 0) === 0 && Number(factura.total_with_vat ?? 0) !== 0) return 0;
  return COTA_TVA_STANDARD;
}

/**
 * Totalurile facturii, recalculate din linii.
 *
 * Antetul nu e o valoare independentă: e suma liniilor. Regulile BR-CO-10 și
 * BR-CO-15 ale ANAF verifică exact asta, iar facturile din bază pică pe ele
 * fiindcă antetul a fost scris de un trigger, iar liniile adăugate separat.
 */
export function totaluriDinLinii(
  linii: ReadonlyArray<{ line_total: number; vat_amount: number }>
): { total_without_vat: number; vat_total: number; total_with_vat: number } {
  const fara = laBani(linii.reduce((s, l) => s + l.line_total, 0));
  const tva = laBani(linii.reduce((s, l) => s + l.vat_amount, 0));
  return { total_without_vat: fara, vat_total: tva, total_with_vat: laBani(fara + tva) };
}
