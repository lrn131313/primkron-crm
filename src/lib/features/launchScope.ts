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
 * Aceeași regulă se aplică și lucrurilor pur și simplu neterminate, nu doar
 * celor netestate: trade-in-ul (mașina primită la schimb) e construit pe
 * jumătate, așa că se stinge cu același fel de întrerupător.
 *
 * Sunt trei comutatoare, nu unul, pentru că se reaprind în momente diferite:
 * conexiunea SPV are nevoie doar de o rundă de probe cu un certificat real,
 * e-Transport are nevoie de rescriere (vezi mai jos), iar trade-in-ul are
 * nevoie de restul modulului. Sunt trei întrerupătoare pe perete, nu unul
 * singur pentru toată casa: stingi camera nezugrăvită fără să lași pe
 * întuneric și bucătăria.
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

/**
 * Rubricile de trade-in (mașina primită la schimb) din CINCI ecrane. Patru doar
 * AFIȘEAZĂ; al cincilea e singurul prin care se pot CREA date noi, și de-aia e
 * cel mai important:
 *
 * - `src/components/sales/SaleFormBasicsTab.tsx` — 🟥 **poarta de intrare**:
 *   opțiunea „Trade-in" din lista „Tip vânzare". Cât timp rămâne selectabilă,
 *   ascunderea celorlalte patru e degeaba: omul tot poate crea vânzări de
 *   trade-in, doar că apoi nu le mai vede nicăieri. Prima încercare de stingere
 *   (4 aug 2026) a ratat exact ecranul ăsta.
 * - `src/features/car-form/components/pricing/PricingTab.tsx` — „Valoare la
 *   Schimb (RON)", fila „Prețuri", cardul „Valoare & Piață".
 * - `src/features/customer-form/components/contact/VehicleInterestSection.tsx`
 *   — bifa „Dorește trade-in" + „Descriere trade-in", cardul „Interes Vehicul".
 * - `src/components/customers/DealContextBlock.tsx` — aceleași două, în blocul
 *   „Context Vânzare" de pe fișa clientului (două locuri: editare și citire,
 *   plus condiția `hasData`).
 * - `src/components/sales/detail/SaleInfoTab.tsx` — bara laterală „Trade-in"
 *   din fila „Info" a unei vânzări.
 *
 * Lista asta e ținută în viață de `__tests__/launchScope.test.ts`, care cere ca
 * fiecare fișier de mai sus să pomenească `TRADE_IN_ACTIV`. Adaugi un al șaselea
 * ecran, îl adaugi și acolo — altfel nimic nu te oprește să-l uiți aprins.
 *
 * CE RĂMÂNE VIZIBIL, INTENȚIONAT: pe lista de vânzări, pastila și coloana „Tip"
 * arată în continuare eticheta „Trade-in" pe vânzările VECHI
 * (`SalesList.tsx:288` și `:447`, prin `getSaleTypeLabel`). E corect: rândul
 * chiar are tipul ăla, iar a-l ascunde ar însemna să minți despre o vânzare
 * existentă. Ce nu se mai poate e să faci una nouă.
 *
 * Aici nu e vorba de netestat, ci de neterminat: nu există niciun ecran care să
 * SCRIE `sales.trade_in_car_id` sau `sales.trade_in_value` — mapperul
 * `formValuesToSalePayload` nu le trimite deloc, deci bara laterală se aprinde
 * doar pentru rânduri puse de mână în bază. E jumătate de modul, iar până la
 * lansare nu mai e timp să-l ducem la capăt. De asta se stinge, NU se șterge.
 *
 * Rămân neatinse coloanele (`cars.trade_in_value`, `customers.trade_in` și
 * `customers.trade_in_descriere`, `sales.trade_in_value`), migrările, schemele
 * Zod, mapperele și testele. Dispar doar intrările din interfață. Regula asta
 * nu e cosmetică: dacă scoți câmpul din schemă sau din mapper, prima editare a
 * unui client care avea bifa pusă i-o rescrie pe `false`, iar
 * `formValuesToInsert` îi șterge și descrierea — datele vechi se pierd tăcut.
 * Cât timp ascunderea e doar pe randare, valorile se reîncarcă din bază și se
 * rescriu identic.
 *
 * De reținut la reaprindere:
 * - `trade_in` RĂMÂNE în `SALE_TYPES` (`src/features/sale-form/schema.ts`); se
 *   filtrează doar la randarea listei din `SaleFormBasicsTab`. Scos din array,
 *   `getSaleTypeLabel` tipărește slug-ul brut `trade_in` în lista de vânzări,
 *   iar `Select`-ul Radix arată placeholderul „Selectează tipul" pe vânzările
 *   vechi și le rescrie tipul tăcut la prima salvare.
 * - În `SaleInfoTab`, comutatorul de layout e `hasSidebar`
 *   (`!!sale.trade_in_car_id`), nu cardul. Ascunzi doar cardul și grid-ul
 *   păstrează o coloană goală de 360 px.
 * - În `DealContextBlock`, `customer.trade_in` face parte din condiția
 *   `hasData`. Lăsată acolo, un client care are DOAR trade-in bifat deschide un
 *   card cu antet și corp complet gol.
 * - Cele două grid-uri de câte două coloane (vecinii „Valoare Estimată Piață"
 *   la mașină și „Competitor" la client) au fost trecute pe o coloană ca să nu
 *   rămână jumătate de rând gol; la reaprindere se pun la loc pe două.
 * - `TAB_FIELDS.pret` (`src/features/car-form/schema.ts`) încă listează
 *   `trade_in_value`, iar validarea `.max(10000000)` rămâne activă. Dacă o
 *   valoare veche din bază o încalcă, formularul duce omul pe fila „Prețuri",
 *   unde rubrica e ascunsă — fundătură invizibilă cât timp comutatorul e stins.
 * - `currencyRegistry` păstrează ambele coloane declarate (`cars.trade_in_value`
 *   în RON, `sales.trade_in_value` în EUR): testul cere ca orice coloană de bani
 *   din bază să-și declare moneda. Cât e stins, comentariul de acolo citează
 *   eticheta „Valoare la Schimb (RON)", care nu se mai vede pe ecran.
 * - Nimic de refăcut în documente sau rapoarte: trade-in-ul nu apare în niciun
 *   chip, în niciun PDF și în nicio formulă de venit, cost sau marjă. Stins sau
 *   aprins, nu se schimbă niciun număr raportat dealerului.
 */
export const TRADE_IN_ACTIV = false;

/**
 * Punctele de lucru (sucursale): selectorul din antet şi secţiunea din
 * Setări → Echipă.
 *
 * Decizia ownerului, 8 aug 2026: **„nu facem asta acum"**. Nu e nici netestat,
 * nici greşit — pur şi simplu nu e o funcţie pe care s-o vândă la lansare, iar
 * un dealer cu un singur showroom vede în antet un selector care nu-i spune
 * nimic.
 *
 * 🟥 Aici stingerea nu e doar cosmetică, cum e la trade-in. Punctul de lucru
 * ales stă în `localStorage` şi **FILTREAZĂ** ce se aduce de pe server: maşini,
 * vânzări şi cifrele de sus de la Vânzări (`useCars`, `useSales`,
 * `useCarMutations`, `SalesKpiCards` — toate prin `useCurrentBranch`).
 *
 * Dacă ascunzi doar selectorul, cine avea deja „Showroom Cluj-Napoca" ales
 * rămâne cu el ales pe veci, vede o parte din maşini şi **nu mai are de unde
 * să-l schimbe**. Un raft întreg dispărut, fără nimic pe ecran care să explice
 * de ce. De-aia `useCurrentBranch` întoarce `null` cât timp comutatorul e
 * stins — filtrarea se stinge la sursă, nu la fiecare consumator.
 *
 * Coloanele `branch_id`, tabela `branches`, migrările şi datele rămân
 * NEATINSE. Cele 4 puncte de lucru ale dealerului de test sunt tot acolo şi se
 * reaprind cu o singură linie schimbată aici.
 */
export const PUNCTE_DE_LUCRU_ACTIVE = false;
