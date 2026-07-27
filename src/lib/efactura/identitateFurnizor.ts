/**
 * Ce ar respinge ANAF la datele TALE de vânzător.
 *
 * ## De ce e separat de validarea facturii
 *
 * Datele furnizorului nu se schimbă de la o factură la alta: sunt adresa și
 * CUI-ul firmei, scrise o dată în Setări → Firmă. Dar erorile lor apăreau doar
 * per factură, la încercarea de trimitere — adică de N ori, la capătul greșit
 * al fluxului, pentru o problemă care se rezolvă o singură dată, în alt ecran.
 *
 * Măsurat pe baza asta: ambele dealerships din București au CUI-ul cu cifra de
 * control greșită şi niciunul n-are sectorul completat. Validatorul public ANAF
 * a raportat BR-RO-100 pe amândouă facturile cu linii — dar cauza era una
 * singură, în profilul firmei.
 *
 * Aceleaşi verificări rulează şi în `validateInvoice`, importate de aici, ca să
 * nu existe două păreri despre acelaşi CUI.
 */

import { cuiAreCifraDeControlValida, parseCui } from './cui';
import { codJudet, codSector } from './judete';
import type { ValidationError } from './validateInvoice';

/** Doar câmpurile care ajung în XML ca date ale vânzătorului. */
export interface IdentitateFurnizor {
  cui: string | null | undefined;
  address: string | null | undefined;
  city: string | null | undefined;
  county: string | null | undefined;
}

/**
 * Verificările pe partea de VÂNZĂTOR, folosite din două locuri:
 * factura (unde contează la trimitere) şi Setări → Firmă (unde se repară).
 *
 * `eticheta` schimbă doar cuvintele: „furnizorului" pe factură, „firmei tale"
 * în setări. Regulile şi codurile rămân identice.
 */
export function verificaIdentitateaFurnizorului(
  date: IdentitateFurnizor,
  eticheta: 'furnizor' | 'firma' = 'furnizor'
): ValidationError[] {
  const erori: ValidationError[] = [];
  const posesiv = eticheta === 'firma' ? 'firmei tale' : 'furnizorului';

  const eroare = (field: string, message: string, regula?: string) =>
    erori.push({ field, message, severity: 'error', regula });

  const cui = parseCui(date.cui);
  if (cui.numeric == null) {
    eroare('cui', `CUI-ul ${posesiv} lipsește sau nu este un CUI.`, 'BR-CO-09');
  } else if (!cuiAreCifraDeControlValida(date.cui)) {
    eroare(
      'cui',
      `CUI-ul ${posesiv} (${cui.numeric}) are cifra de control greșită. ` +
        'ANAF respinge factura cu „CUI incorect".',
      'ERRIdentif'
    );
  }

  if (!date.address) {
    eroare('address', `Adresa ${posesiv} este obligatorie.`, 'BR-RO-070');
  }

  const judet = codJudet(date.county);
  if (date.county && judet == null) {
    eroare(
      'county',
      `Județul („${date.county}") nu poate fi tradus într-un cod ISO 3166-2:RO.`,
      'BR-RO-060'
    );
  }

  if (!date.city) {
    eroare('city', `Localitatea ${posesiv} este obligatorie.`, 'BR-RO-070');
  } else if (judet === 'RO-B' && codSector(date.city) == null && codSector(date.address) == null) {
    // Regula pe care validatorul ANAF a raportat-o efectiv, pe ambele facturi
    // cu linii din bază. „București" singur nu e o localitate validă pentru el.
    eroare(
      'city',
      'Pentru București, localitatea trebuie să fie sectorul (Sector 1…6). ' +
        'Scrie sectorul în oraș („Sector 3") sau în adresă.',
      'BR-RO-100'
    );
  }

  return erori;
}
