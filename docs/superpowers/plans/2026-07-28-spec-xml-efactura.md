# Audit de conformitate XML e-Factura — 2026-07-28

**Metodă.** Fiecare afirmație de mai jos e etichetată MĂSURAT (ieșirea validatorului public
ANAF `POST webservicesp.anaf.ro/prod/FCTEL/rest/validare/FACT1`, ~25 de cereri), CITIT
(cod/schemă/sursă oficială) sau PRESUPUS. Instrumente: `scripts/validate-efactura-xml.ts`
(`--fixture`, integral, `--invoice`, `--dump`) plus mutații izolate pe fixture-ul acceptat —
fiecare mutație schimbă UN singur lucru față de un XML care trece, ca să izoleze regula.
Niciun fișier din `src/` nu a fost modificat; baza doar citită.

---

## 1. Verdictul validatorului pe facturile din bază — MĂSURAT

**Concluzie: 0 din 20 de facturi din bază trec validatorul ANAF azi.** Generatorul în sine e
corect — fixture-ul sintetic complet trece — dar datele nu sunt niciodată complete, iar pentru
facturile în EUR nici datele perfecte n-ar ajunge (vezi §2.4).

Inventarul bazei (SELECT pe `public.invoices`, `deleted_at IS NULL`):

| Categorie | Nr. | Verdict |
|---|---|---|
| Număr fiscal real, cu linii (`PKR-2026-0002`) | 1 | ❌ nok |
| Număr fiscal real, FĂRĂ linii (`PKR-2026-0001`) | 1 | negenerabil (BR-16, nicio linie) |
| `DRAFT-<uuid>` / `TEST-LIVE` cu linii | 5 | ❌ nok toate |
| `DRAFT-<uuid>` / proforme / `TEST-LIVE` fără linii | 13 | negenerabile |

```
─── Rezultat: 0/6 acceptate de validatorul ANAF ───   (rulare integrală)
    6×  BR-RO-082  Adresa Cumparatorului - Linia 1 (BT-50) trebuie furnizata
    6×  BR-RO-100  (report) Bucuresti fara SECTOR1..6 la Vanzator
    5×  BR-CO-25   suma pozitiva fara scadenta (BT-9) si fara termen de plata (BT-20)
    5×  BR-10      An Invoice shall contain the Buyer postal address (BG-8)
    5×  BR-RO-092  Localitatea Cumparatorului (BT-52) trebuie furnizata
    5×  BR-RO-120  Identificatorul de inregistrare legala (BT-47) si/sau de TVA (BT-48) al Cumparatorului
    4×  BR-RO-030  moneda != RON cere TaxCurrencyCode (BT-6) = RON
```

Singura factură reală cu linii, izolat (`--invoice 954fa46e-…`):

```
❌ PKR-2026-0002 (standard, RON)  [nok]
   · FailedAssert;      codEroare=BR-RO-082; Adresa Cumparatorului - Linia 1 (BT-50) trebuie furnizata
   · SuccessfulReport;  codEroare=BR-RO-100; Localitatea Vanzatorului trebuie codificata SECTOR-RO
```

Adică: îi lipsește strada cumpărătorului (are doar oraș+județ) și vânzătorul are
`CityName=București` cu `RO-B` în loc de `SECTOR1..6`. Două câmpuri de date, zero bug de generator.

**Fixture-ul complet trece — MĂSURAT:** `npx tsx scripts/validate-efactura-xml.ts --fixture` →
`✅ fixture-completa … 1/1 acceptate`. Deci calea „date complete → XML acceptat" funcționează.

---

## 2. Blocantele susținute de auditul anterior — fiecare, izolat — MĂSURAT

Metodă: mutație unică pe fixture-ul acceptat. Toate patru **CONFIRMATE**:

| Mutația unică | Verdict | Regula |
|---|---|---|
| șters `StreetName` cumpărător | nok | `BR-RO-082` — FailedAssert, singura eroare |
| șters `DueDate` ȘI `PaymentTerms` | nok | `BR-CO-25` — singura eroare |
| `SECTOR1` → `București` (județ `RO-B`) | nok | `BR-RO-100` — singura „eroare" |
| `DocumentCurrencyCode` RON → EUR | nok | `BR-RO-030` — singura eroare |

**2.1 Adresa cumpărătorului — CONFIRMAT, blocant.** Strada (BT-50) și localitatea (BT-52)
sunt cerute separat (`BR-RO-082`/`BR-RO-092`); lipsa întregului bloc adaugă și `BR-10`.
Județul cumpărătorului însă NU e blocant: facturile din bază fără județ n-au primit nicio
eroare pe BT-54 (MĂSURAT implicit — nicio regulă de county în cele 7 de mai sus).

**2.2 Scadența/termenul — CONFIRMAT, blocant.** `BR-CO-25`: sumă pozitivă fără BT-9 și fără
BT-20 → nok. `PKR-2026-0002` are `payment_terms`, de-asta doar 5/6 pică aici.

**2.3 SECTOR1..6 — CONFIRMAT, blocant, cu o subtilitate.** ANAF îl raportează ca
`tipAssert=SuccessfulReport`, nu `FailedAssert` — dar **verdictul e tot `nok` chiar când e
singura problemă** (mutația B de mai sus a avut doar acest mesaj). Deci e blocant deplin.
Codul tratează deja cazul (`codSector` în `src/lib/efactura/judete.ts:112`, aplicat în
`mapInvoiceToXmlData.ts:255-262`), dar numai dacă „sector N" apare în oraș sau în adresă.
Dealerul de test are doar „București" → sectorul nu se poate deduce → factura pică. Golul e de
DATE + UI (nu se cere sectorul nicăieri), nu de generator.

**2.4 Bonus, mai grav decât toate: facturile în EUR sunt imposibile azi.** Generatorul nu
emite niciodată `cbc:TaxCurrencyCode` (BT-6) — nu există în `generateInvoiceXml.ts` — deci
orice factură non-RON pică `BR-RO-030` **indiferent cât de complete sunt datele**. 4 din cele
6 facturi cu linii sunt în EUR. Rețeta de reparare, dovedită prin mutații succesive:

```
E  — EUR fără BT-6                     → nok  BR-RO-030
E2 — EUR + TaxCurrencyCode=RON,
     fără suma TVA în RON              → nok  BR-53  (BT-111 obligatoriu când BT-6 există)
E3 — E2 + al doilea cac:TaxTotal cu
     <cbc:TaxAmount currencyID="RON">  → ok ✅
```

Deci reparația = BT-6 `RON` + un al doilea `cac:TaxTotal` doar cu `TaxAmount` în RON.
Sursa datelor există deja: `invoices.exchange_rate_used` (coloană prezentă în schemă — CITIT).

---

## 3. Afirmații din cod care NU se susțin la măsurare

**3.1 „RORO… ⇒ nicio factură n-ar fi trecut de validatorul ANAF" — FALS, MĂSURAT.**
`src/lib/efactura/cui.ts:8-10` și `generateInvoiceXml.ts:112-113` susțin că `RORO12345678`
era respins cu BR-CO-09. Mutații pe fixture-ul acceptat:

```
A1 — PartyTaxScheme furnizor  RO12345674 → RORO12345674   → stare=ok
A2 — PartyTaxScheme cumpărător RO45123208 → RORO45123208  → stare=ok
```

Schematron-ul BR-CO-09 verifică doar primele două litere contra listei de coduri de țară —
`RORO…` începe cu `RO`, deci trece. Reparația din `1f331279` rămâne corectă ca igienă de date
(identificatorul chiar era greșit semantic), dar povestea „ANAF respingea" e falsă; comentariile
din cele două fișiere documentează o respingere care nu a existat.

**3.2 „motivul scutirii e obligatoriu și se emite din generator" — FALS, MĂSURAT.**
`mapInvoiceToXmlData.ts:238-239`. Generatorul NU emite nicăieri `TaxExemptionReason` (grep pe
`generateInvoiceXml.ts`: zero apariții). Mutația G (linie 0%, categoria `E`, totaluri
consistente):

```
G — cotă 0, categoria E, fără motiv  → nok
    BR-E-10: … shall have a VAT exemption reason code (BT-121) or … text (BT-120)
```

Orice factură cu o linie scutită va fi respinsă. Latent azi (nicio linie la 0% în bază), dar
cota `0%` e în lista UI (`cotaTva.ts:34`), deci e la un click distanță de utilizator.

**3.3 „381 e forma pe care validatorul ANAF o acceptă împreună cu cac:BillingReference" —
FALS ca implementare, MĂSURAT.** `mapInvoiceToXmlData.ts:102-104`. Două probleme:
generatorul nu emite niciodată `cac:BillingReference` (nu există în cod, deși
`invoices.original_invoice_id` există în schemă), și oricum rădăcina `Invoice` cu 381 e respinsă:

```
J — InvoiceTypeCode 380 → 381  → nok
    BR-CL-01:    document type code MUST be coded by the invoice … code lists of UNTDID 1001
    BR-RO-020_1: BT-3 trebuie sa fie … 380, 389, 384, 381 (Nota de creditare), 751
```

381 cere documentul UBL **CreditNote** (alt element rădăcină, alt endpoint de validare — FCN),
pe care generatorul nu-l poate produce. Alternativa compatibilă cu rădăcina `Invoice` e 384
(factură corectată) sau practica românească 380 cu sume negative. **Stornarea, ca XML, e azi
imposibilă prin acest generator.**

**3.4 `advance` → 386 — respins, MĂSURAT.** `COD_TIP_DOCUMENT` (`mapInvoiceToXmlData.ts:111-115`)
mapează tipul real de aplicație `advance` la 386:

```
K — InvoiceTypeCode 380 → 386  → nok
    BR-RO-020_1: BT-3 trebuie sa fie … 380, 389, 384, 381, 751
```

CIUS-RO nu acceptă 386. Factura de avans se emite în practică drept 380 cu avansul ca linie.
Al doilea tip de document al aplicației care generează XML refuzat.

**3.5 „ANAF verifică cifra de control" — ADEVĂRAT, RE-MĂSURAT.** Cumpărător cu ultima cifră
schimbată (`…208` → `…209` în ambele câmpuri) → `nok · tipAssert=E; codEroare=ERRIdentif;
textEroare=CUI cumparator incorect`. Confirmă comentariul din `cui.ts:26-28`. (Nuanță: în A2,
`RORO…` doar în PartyTaxScheme, cu `PartyLegalEntity/CompanyID` valid, a trecut — verificarea
pare ancorată pe identificatorul legal.)

**3.6 Alte comentarii verificate — ADEVĂRATE, MĂSURAT.** `PaymentNote` în `PaymentMeans` →
`nok`, `cvc-complex-type.2.4.a` (confirmă `generateInvoiceXml.ts:193-195`). Numele băncii în
`FinancialInstitutionBranch` → `nok`, `UBL-CR-429` **ca eroare blocantă**, nu avertisment
(confirmă decizia din `generateInvoiceXml.ts:200-202`).

**3.7 Numărul `DRAFT-<uuid>` NU e respins de validator — MĂSURAT.** Toate cele 5 DRAFT-uri au
trecut de orice regulă pe BT-1 (nicio eroare de număr/serie în rularea integrală).
`validateInvoice.ts:56-64` îl blochează cu eticheta „BR-RO-010" — blocarea e corectă comercial
(numerotarea legală), dar regula citată nu e impusă de validator; e o convenție a aplicației.

---

## 4. Cota de TVA — CORECTĂ în cod

**Concluzie: codul folosește 21%, iar 21% e cota legală standard în iulie 2026.**

- CITIT (cod): `COTA_TVA_STANDARD = 21` — `src/lib/fiscal/cotaTva.ts:18`, aplicată la crearea
  fiecărei linii în `useInvoices.ts:683`. Lista UI: 21% standard, 11% redusă, plus istorice
  (19/9/5) și 0%.
- MĂSURAT (bază): `invoice_lines.vat_rate` are `column_default = 21`; funcția
  `auto_generate_deal_drafts` nu mai conține `1.19` hardcodat. Deriva „19 în trei locuri"
  reclamată în comentariul din `cotaTva.ts` e reparată peste tot.
- VERIFICAT LA SURSĂ (WebSearch, 2026-07-28): Legea 141/2025 (M.Of. 699/25.07.2025, în vigoare
  de la 1 aug 2025) modifică art. 291 Cod fiscal: cota standard **21%**, cota redusă unică
  **11%**. Textul legii pe [static.anaf.ro](https://static.anaf.ro/static/10/Anaf/legislatie/L_141_2025.pdf)
  și [legislatie.just.ro/300022](https://legislatie.just.ro/Public/DetaliiDocument/300022);
  material informativ ANAF semnalat de [CECCAR](https://ceccar.ro/ro/?p=34775).
- MĂSURAT (validator): validatorul ANAF **nu verifică legalitatea cotei față de dată** — o
  factură consistentă la 19% emisă pe 2026-07-27 primește `stare=ok` (mutația F), iar factura
  reală `PKR-2026-0002` (19%, mai 2026) nu primește nicio eroare de cotă. Deci corectitudinea
  cotei stă EXCLUSIV pe aplicație; validatorul nu e plasă de siguranță aici. (Cota per speță —
  ex. regim second-hand/marjă la mașini rulate — rămâne de validat cu contabilul; în afara
  domeniului acestui audit.)

---

## 5. Câmpuri UBL obligatorii care lipsesc din generator

| Câmp UBL (BT) | De unde ar veni în CRM | Blocant? |
|---|---|---|
| `cbc:TaxCurrencyCode` (BT-6) + al 2-lea `cac:TaxTotal` cu `TaxAmount` RON (BT-111) | `invoices.exchange_rate_used` (există în schemă) × `vat_total` | **DA** pentru orice factură non-RON — MĂSURAT (`BR-RO-030`, `BR-53`; rețeta E3 dovedită) |
| `cbc:TaxExemptionReason` / `…Code` (BT-120/121) | **nu există coloană** — cere câmp nou pe linie/factură + UI | **DA** când există linie la 0% — MĂSURAT (`BR-E-10`) |
| `cac:BillingReference` (BT-25) | `invoices.original_invoice_id` (există în schemă) | pentru storno; dar 381 pe rădăcina `Invoice` e oricum respins (§3.3) — storno cere alt tip de document, nu doar câmpul |
| Sectorul în `CityName` pentru RO-B | logică există (`codSector`), dar datele nu conțin sectorul; UI nu-l cere | **DA** — MĂSURAT (`BR-RO-100`) |
| CNP/CUI cumpărător (BT-47/48) pentru persoane fizice | `customers` — 48 din 131 persoane fizice fără CNP (CITIT, comentariu `identitateCumparator.ts`) | **DA** — MĂSURAT (`BR-RO-120`, 5/6 facturi) |

Ne-blocante, verificate implicit: cod poștal (fixture trece fără la ambele părți), județul
cumpărătorului (nicio eroare pe facturile fără el), formatul numărului BT-1.

Acoperit corect de generator (CITIT + confirmat de fixture-ul acceptat): CustomizationID
CIUS-RO 1.0.1, date, monedă, ambele părți cu adresă/TaxScheme/LegalEntity, PaymentMeans cu
IBAN doar la transfer, PaymentTerms, TaxTotal defalcat pe cote, LegalMonetaryTotal, linii cu
unitCode tradus UN/ECE (BUC→H87), VIN în `SellersItemIdentification`.

**NEVERIFICAT:** comportamentul endpoint-ului de *upload* SPV (cere OAuth+certificat; poate
avea verificări suplimentare față de validator — ex. existența reală a CUI-ului, dubluri de
număr); validarea CreditNote pe endpoint-ul FCN; regimul TVA la marjă pentru rulate.

---

## Rezumat

1. **0/20 facturi din bază trec validatorul ANAF azi.** 14 n-au nicio linie; cele 6 cu linii
   pică toate — pe date, nu pe generator (fixture-ul complet trece: 1/1 ok).
2. **Cota de TVA din cod e CORECTĂ**: 21% (Legea 141/2025, verificată la sursă), aliniată în
   cod + implicit DB + funcția din bază. Validatorul NU verifică cota — aplicația e singura gardă.
3. Blocante confirmate prin mutații izolate: strada+localitatea cumpărătorului (`BR-RO-082/092`,
   `BR-10`), scadența/termenul (`BR-CO-25`), `SECTOR1..6` pentru RO-B (`BR-RO-100` — raport,
   dar tot `nok`), CNP/CUI cumpărător (`BR-RO-120`), cifra de control (`ERRIdentif`).
4. **Gol real de generator: facturile în EUR sunt imposibile** — lipsește BT-6 + suma TVA în
   RON (`BR-RO-030`/`BR-53`); rețeta reparării e dovedită (E3 → ok), cursul există în schemă.
5. **Storno (381) și avans (386) generează XML respins** (`BR-RO-020`) — două tipuri de
   document ale aplicației nu pot trece validatorul în forma actuală.
6. Demontate cu măsurători: „RORO… respins de ANAF" (fals — `ok` la ambele părți), „motivul
   scutirii se emite din generator" (fals — `BR-E-10` la orice linie 0%), „DRAFT-<uuid> pică
   BR-RO-010" (validatorul îl acceptă; blocarea e doar a aplicației).
