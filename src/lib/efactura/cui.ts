/**
 * Normalizarea codului de identificare fiscală românesc.
 *
 * ## De ce există fișierul ăsta
 *
 * `generateInvoiceXml.ts` scria necondiționat `` `RO${cui}` ``. În bază, CUI-ul
 * are DEJA prefixul pe majoritatea rândurilor (`dealerships.cui` =
 * `'RO12345678'`, la fel toate cele 16 `invoices.supplier_cui`), deci în XML
 * ieșea `RORO12345678`. Regula BR-CO-09 cere prefix de țară ISO 3166-1 alpha-2
 * valid ⇒ **nicio factură n-ar fi trecut de validatorul ANAF.**
 *
 * Reparația evidentă — „scoate RO" sau „nu mai pune RO" — e greșită în ambele
 * variante, fiindcă datele sunt inconsistente în ambele sensuri. Măsurat pe
 * 2026-07-27: `'RO12345678'`, `'49548767'` (fără prefix), `'ro34254632'`
 * (minuscule), `'\tRO5509723'` (tab în față), plus substituenți de onboarding
 * `'TEMP_<timestamp>'` care nu sunt CUI deloc.
 *
 * Singura variantă corectă e să DESFACI valoarea în părțile ei și să
 * reconstruiești forma cerută de fiecare câmp:
 *   - `cbc:CompanyID` din `cac:PartyTaxScheme` (BT-31 / BT-48) = identificator
 *     de TVA, **cu** prefix de țară → `vatId`
 *   - restul locurilor (căutări, comparații, afișare) vor cifrele → `numeric`
 *
 * ## Cifra de control
 *
 * ANAF **chiar o verifică**: validatorul public respinge factura cu
 * `codEroare=ERRIdentif; textEroare=CUI cumparator incorect`. Măsurat, nu
 * presupus. De-asta funcția de verificare stă aici și e folosită înainte de
 * trimitere — un utilizator care află de la ANAF că a greșit o cifră a pierdut
 * deja un drum.
 *
 * Atenție: datele de test din proiect (`RO12345678`, `RO99000001`) NU trec de
 * ea. E corect să nu treacă — sunt inventate. De-aceea verificarea e o funcție
 * separată, apelată de validator, nu o condiție în `parseCui`: normalizarea
 * formei și corectitudinea conținutului sunt două întrebări diferite.
 */

export interface CuiParts {
  /** Doar cifrele, fără prefix. `null` dacă valoarea nu e un CUI. */
  readonly numeric: string | null;
  /** Forma cu prefix de țară, pentru identificatorul de TVA. `null` dacă nu e un CUI. */
  readonly vatId: string | null;
}

const NU_E_CUI: CuiParts = { numeric: null, vatId: null };

/**
 * CUI-ul românesc are între 2 și 10 cifre. Limita superioară contează: ea e
 * ceea ce împiedică un CNP (13 cifre) să fie tratat drept cod de TVA — greșeală
 * pe care XML-ul o făcea, punând CNP-ul persoanei fizice în `CompanyID`.
 */
const DOAR_CIFRE_CUI = /^\d{2,10}$/;

/** Orice spațiu alb, inclusiv U+00A0 (cel neîntrerupt, invizibil la citire). */
const SPATIU_ALB = /[\s ]/g;

/** Unul sau mai multe prefixe „RO" lipite — inclusiv dublarea produsă de bug. */
const PREFIX_TARA = /^(?:RO)+/;

export function parseCui(raw: string | null | undefined): CuiParts {
  if (raw == null) return NU_E_CUI;

  const curatat = raw.replace(SPATIU_ALB, '').toUpperCase();
  if (curatat === '') return NU_E_CUI;

  const numeric = curatat.replace(PREFIX_TARA, '');
  if (!DOAR_CIFRE_CUI.test(numeric)) return NU_E_CUI;

  return { numeric, vatId: `RO${numeric}` };
}

/**
 * Identificatorul de TVA pentru XML — `RO` + cifre, exact o dată.
 * `null` când valoarea nu e un CUI, caz în care blocul `PartyTaxScheme` NU
 * trebuie emis deloc (o persoană fizică nu are cod de TVA).
 */
export function cuiVatId(raw: string | null | undefined): string | null {
  return parseCui(raw).vatId;
}

/** Cifrele CUI-ului, fără prefix. Pentru căutări, comparații și afișare. */
export function cuiNumeric(raw: string | null | undefined): string | null {
  return parseCui(raw).numeric;
}

/**
 * Ponderile oficiale ale cifrei de control, aliniate la DREAPTA față de cifrele
 * CUI-ului fără ultima. Alinierea la dreapta e ceea ce face algoritmul să
 * meargă și pentru CUI-uri scurte — `361` are trei cifre și e real (verificat
 * prin serviciul public ANAF: SOCIETATE COOPERATIVA MESTESUGAREASCA ARTA
 * DECORATIVA).
 */
const PONDERI = [7, 5, 3, 2, 1, 7, 5, 3, 2];

/**
 * Verifică cifra de control a unui CUI românesc.
 *
 * Confirmat pe 4 din 4 CUI-uri reale, a căror existență a fost dovedită prin
 * serviciul public ANAF de interogare (returnează denumirea firmei):
 * 1590082 OMV Petrom, 14399840 Dante International (eMAG), 5022670 Banca
 * Transilvania, 361 Arta Decorativă.
 */
export function cuiAreCifraDeControlValida(raw: string | null | undefined): boolean {
  const numeric = parseCui(raw).numeric;
  if (numeric == null || numeric.length < 2) return false;

  const cifre = numeric.slice(0, -1).split('').map(Number);
  const cifraDeControl = Number(numeric.slice(-1));
  const ponderi = PONDERI.slice(PONDERI.length - cifre.length);

  const suma = cifre.reduce((acc, cifra, i) => acc + cifra * ponderi[i], 0);
  const rest = (suma * 10) % 11;

  return (rest === 10 ? 0 : rest) === cifraDeControl;
}
