/**
 * Ce nu intră în lansare.
 *
 * Integrările ANAF n-au fost exersate niciodată contra sistemului real: nicio
 * factură trimisă în SPV, nicio declarație e-Transport depusă. Decizia din
 * 28 iulie 2026 e să nu le arătăm până nu le testăm pe bune — nu să le ștergem.
 * Codul, migrările, tabelele și testele rămân neatinse; doar intrările din
 * interfață dispar, ca dealerul să nu poată porni un flux pe care nu-l putem
 * garanta.
 *
 * Sunt două comutatoare, nu unul, pentru că se reaprind în momente diferite:
 * conexiunea SPV are nevoie doar de o rundă de probe cu un certificat real,
 * pe când e-Transport are nevoie de rescriere (vezi mai jos).
 */

/**
 * Conectarea la SPV (OAuth2 sau token manual) și fila „Primite" de la facturi.
 *
 * NU acoperă generarea și descărcarea XML-ului e-Factura, care rămân pornite:
 * sunt singura parte verificată — XML-ul trece validatorul public ANAF
 * (`scripts/validate-efactura-xml.ts`) — și singura cale prin care dealerul se
 * poate conforma până când trimiterea automată există: generează XML-ul, îl
 * încarcă el în portalul SPV, marchează statusul în aplicație.
 *
 * De reținut la reaprindere: `anafClient.ts` (`uploadInvoiceToAnaf`,
 * `checkInvoiceStatus`, `downloadAnafResponse`) încă n-are niciun apelant, iar
 * `anaf-proxy` nu deschide ZIP-ul descărcat — de asta coloanele cu furnizor și
 * sume din „Primite" sunt goale la orice dealer real.
 */
export const CONEXIUNE_SPV_ACTIVA = false;

/**
 * Fila „e-Transport" dintr-o vânzare.
 *
 * Aici nu e doar netestat, e și greșit: modulul avertizează despre o obligație
 * inexistentă (autoturismele, cod NC 8703, nu sunt bunuri cu risc fiscal
 * ridicat conform OPANAF 802/2022) și ratează exact cazul obligatoriu —
 * achiziția intracomunitară, unde lipsa codului UIT înseamnă amendă de
 * 10.000-100.000 lei plus confiscare. Se reaprinde după ce fluxul de achiziție
 * intracomunitară e scris, nu înainte.
 */
export const ETRANSPORT_ACTIV = false;
