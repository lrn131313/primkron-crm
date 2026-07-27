/**
 * Ce ar respinge ANAF la datele CLIENTULUI.
 *
 * Perechea lui `identitateFurnizor`, pentru celălalt capăt al facturii. Aceeaşi
 * problemă de amplasare: adresa şi codul fiscal ale clientului se scriu în fişa
 * lui, dar erorile apăreau doar pe factură, la trimitere.
 *
 * ## De ce nu e acelaşi lucru cu `getMissingFields`
 *
 * `ContractReadinessBadge.getMissingFields` răspunde la „pot genera
 * contractul?" — cere serie şi număr de CI, reprezentant legal, registrul
 * comerţului. Întrebarea de aici e alta: „pot factura asta la ANAF?".
 *
 * Se despart în două locuri care contează:
 *   · pentru persoane JURIDICE, `getMissingFields` nu cere deloc adresa — dar
 *     ANAF o cere (BR-RO-080/090);
 *   · niciunde nu se verifica cifra de control a CUI-ului, deşi ANAF respinge
 *     factura cu „CUI cumparator incorect" (ERRIdentif).
 *
 * Măsurat pe baza asta: din 131 de clienţi, doar **52 au datele de bază**. 69
 * n-au stradă, iar 48 de persoane fizice n-au CNP. (Toate persoanele juridice
 * au CUI — dar asta nu spune nimic despre cifra lui de control.)
 *
 * `customer_address` de pe factură se compune din `street + street_number`
 * (`useInvoices`), deci `street` e câmpul care alimentează BT-50.
 */

import { cuiAreCifraDeControlValida, parseCui } from './cui';
import { codJudet } from './judete';
import type { ValidationError } from './validateInvoice';

export interface IdentitateCumparator {
  /**
   * `individual` → CNP; `business` → CUI. Factura fotografiază doar pe cel
   * potrivit (vezi `useInvoices`).
   *
   * `null` înseamnă „nu se ştie": aşa arată o factură deja emisă, care poartă
   * ambele coloane fără să spună ce tip a fost clientul. Atunci regula slăbeşte
   * exact cât spune BR-RO-120 — e nevoie de UNUL dintre ele — dar verificarea
   * cifrei de control rămâne, dacă un CUI există.
   */
  customer_type: string | null | undefined;
  cui: string | null | undefined;
  cnp: string | null | undefined;
  /** Strada — BT-50. Numărul se adaugă la compunere, dar strada e cea obligatorie. */
  street: string | null | undefined;
  city: string | null | undefined;
  county: string | null | undefined;
}

export function verificaIdentitateaCumparatorului(date: IdentitateCumparator): ValidationError[] {
  const erori: ValidationError[] = [];
  const eroare = (field: string, message: string, regula?: string) =>
    erori.push({ field, message, severity: 'error', regula });

  if (!date.street) {
    eroare('address', 'Strada clientului este obligatorie pe factură.', 'BR-RO-080');
  }
  if (!date.city) {
    eroare('city', 'Localitatea clientului este obligatorie pe factură.', 'BR-RO-090');
  }

  const judet = codJudet(date.county);
  if (date.county && judet == null) {
    eroare(
      'county',
      `Județul clientului („${date.county}") nu poate fi tradus într-un cod ISO 3166-2:RO.`,
      'BR-RO-110'
    );
  }

  // Factura ia CUI-ul doar pentru persoane juridice şi CNP-ul doar pentru
  // fizice (vezi `useInvoices`), deci verificăm exact câmpul care va ajunge
  // acolo — nu „oricare dintre ele".
  const cui = parseCui(date.cui);

  if (date.customer_type === 'business' && cui.numeric == null) {
    eroare('cui', 'Clientul este persoană juridică, deci are nevoie de CUI.', 'BR-RO-120');
  } else if (date.customer_type === 'individual' && !date.cnp) {
    eroare('cnp', 'Clientul este persoană fizică, deci are nevoie de CNP.', 'BR-RO-120');
  } else if (date.customer_type == null && cui.numeric == null && !date.cnp) {
    eroare(
      'cui',
      'Clientul are nevoie de CUI (persoană juridică) sau CNP (persoană fizică).',
      'BR-RO-120'
    );
  }

  // „Am scris ceva care nu e un CUI" e altceva decât „n-am scris nimic", iar
  // mesajul trebuie să spună care dintre ele. Fără ramura asta, un CUI de tipul
  // „ABC" ar fi raportat drept identificator LIPSĂ.
  const aScrisCeva = (date.cui ?? '').trim() !== '';
  if (aScrisCeva && cui.numeric == null) {
    eroare('cui', `„${date.cui}" nu este un CUI.`, 'BR-CO-09');
  }

  // Cifra de control se verifică ORICÂND există un CUI, indiferent de tip: un
  // CUI greşit e greşit şi pe o factură care nu-şi mai aminteşte tipul.
  if (cui.numeric != null && !cuiAreCifraDeControlValida(date.cui)) {
    eroare(
      'cui',
      `CUI-ul clientului (${cui.numeric}) are cifra de control greșită. ` +
        'ANAF respinge factura cu „CUI cumparator incorect".',
      'ERRIdentif'
    );
  }

  return erori;
}
