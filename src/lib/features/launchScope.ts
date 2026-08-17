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
 * iar e-Transport are nevoie de rescriere (vezi mai jos). Sunt două
 * întrerupătoare pe perete, nu unul singur pentru toată casa: stingi camera
 * nezugrăvită fără să lași pe întuneric și bucătăria.
 *
 * 🔁 A fost și un al treilea, `TRADE_IN_ACTIV`. A plecat pe 17 aug 2026: ownerul
 * a cerut ca mașina primită la schimb să iasă din produs de tot, nu doar să
 * stea stinsă. Un comutator stins ani de zile e un bec scos din priză și lăsat
 * atârnat — toată lumea se lovește de el.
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
export const SPV_IN_PRODUCTIE = false;

/**
 * Pe calculatorul nostru se vede oricum.
 *
 * Comutatorul înseamnă „nu arăta clienților un drum pe care nu l-am probat" —
 * nu „ascunde-l și de noi". Stins peste tot, singurul fel de a te uita la ecran
 * era să-l aprinzi de mână, să te uiți, și să-l stingi la loc. Cine uită pasul
 * al treilea îl trimite aprins în producție, exact ce trebuia oprit.
 *
 * `import.meta.env.DEV` e adevărat doar când rulezi `npm run dev`. La `vite
 * build` — deci în ORICE lucru care ajunge la un client, inclusiv
 * previzualizările de pe Vercel — Vite îl înlocuiește cu `false` înainte să
 * existe fișierul. Nu e o verificare care se poate ocoli la rulare; pur și
 * simplu codul nu mai e acolo.
 *
 * Când proba cu certificat real trece, se schimbă `SPV_IN_PRODUCTIE` în `true`
 * și rândul ăsta rămâne cum e.
 */
export const CONEXIUNE_SPV_ACTIVA = SPV_IN_PRODUCTIE || import.meta.env.DEV;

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
