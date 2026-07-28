# Specificație — reaprinderea transmiterii e-Factura în SPV

**Data:** 28 iulie 2026 · **Stare:** specificație, nimic implementat
**Comutator:** `src/lib/features/launchScope.ts:30` — `CONEXIUNE_SPV_ACTIVA = false`

## Cum se citește documentul

Fiecare afirmație e marcată:

| Marcaj | Înseamnă |
|---|---|
| **MĂSURAT** | am rulat comanda / am citit linia de cod în această sesiune; dovada e în text |
| **DOCUMENTAT** | scrie negru pe alb într-o sursă oficială ANAF/MF/legislativă, cu URL |
| **PRESUPUS** | deducție rezonabilă, nedovedită |
| **NEVERIFICAT** | n-am putut verifica; nu construi pe el fără să confirmi |

---

## 0. Rezumatul deciziei

**Trimiterea automată nu e „aproape gata, mai trebuie aprinsă". Nu există.** Codul de upload e scris pe jumătate, n-a fost apelat niciodată, iar din cele trei funcții care ar face treaba, două parsează greșit răspunsul ANAF — ar fi eșuat de la primul apel.

Vestea bună: **există mediu de test real, gratuit, și e viu** (MĂSURAT, §4). Nu e nevoie să trimiți facturi reale ca să validezi fluxul. Ce nu se poate ocoli e certificatul digital calificat — se cere o singură dată, la autorizarea OAuth inițială, și pentru TEST și pentru PROD.

---

## 1. Starea reală a codului — verificare punct cu punct

### 1.1 Cele trei afirmații de verificat: **AMBELE CONFIRMATE**

#### ✅ CONFIRMAT: `uploadInvoiceToAnaf`, `checkInvoiceStatus`, `downloadAnafResponse` au ZERO apelanți

**MĂSURAT** — `grep -rn` peste `src/ supabase/ api/ scripts/`, fiecare nume în parte. Singurele apariții:

| Simbol | Definiție | Apelanți |
|---|---|---|
| `uploadInvoiceToAnaf` | `src/lib/efactura/anafClient.ts:28` | **0** |
| `checkInvoiceStatus` | `src/lib/efactura/anafClient.ts:45` | **0** |
| `downloadAnafResponse` | `src/lib/efactura/anafClient.ts:62` | **0** |
| `getAnafBaseUrl` | `src/lib/efactura/anafClient.ts:80` | **0** |

Mai mult: **`anafClient.ts` nu e importat de nicăieri.** `grep -rn "anafClient"` întoarce o singură linie în afara fișierului însuși — un comentariu în `src/lib/features/launchScope.ts:25`. Fișierul e complet mort, nu doar parțial neapelat.

Butonul „Trimite la ANAF" există (`src/pages/invoices/InvoiceDetailPage.tsx:1151`), dar deschide un dialog care spune singur adevărul (`InvoiceDetailPage.tsx:1327-1339`):

> „Trimiterea automată la ANAF necesită configurarea unei Edge Function cu certificat digital. Între timp, poți descărca XML-ul și îl poți încărca manual în portalul e-Factura ANAF."

Cele două butoane din dialog sunt „Descarcă XML pentru upload manual" și „Marchează ca trimis". `anaf_status = 'sent'` se scrie exclusiv manual, din `handleMarkSent` (`InvoiceDetailPage.tsx:282-314`), cu `index_incarcare` **tastat de utilizator** într-un input.

#### ✅ CONFIRMAT: `anaf-proxy` scrie exact 8 câmpuri în `received_invoices`

**MĂSURAT** — `supabase/functions/anaf-proxy/index.ts:493-502`:

```
dealership_id, anaf_message_id, anaf_upload_index, message_type,
message_details, sender_cui, receiver_cui, anaf_created_at
```

Tabela are **26 de coloane** (`src/integrations/supabase/types.ts:4148-4172`). Cele 11 care descriu efectiv factura rămân `null` pentru totdeauna:

`invoice_number` · `invoice_date` · `supplier_name` · `total_without_vat` · `vat_total` · `total_with_vat` · `currency` · `customer_id` · `xml_storage_path` · `processed_at` · (`status` primește doar default-ul)

#### ✅ CONFIRMAT: `case 'download'` doar streamuiește ZIP-ul, nu-l deschide

**MĂSURAT** — `anaf-proxy/index.ts:351-378`. Verifică `Content-Type`, citește `arrayBuffer()`, îl întoarce cu `Content-Disposition: attachment`. Nicio dezarhivare, niciun parse XML, niciun `UPDATE` pe `received_invoices` în afară de `status` (scris în client, `useReceivedInvoices.ts:263-266`).

### 1.2 Ce am găsit ÎN PLUS — trei defecte pe care auditul anterior nu le-a prins

Astea nu erau în lista de verificat. Sunt măsurate și schimbă estimarea de efort.

#### 🟥 D1 — `upload` și `status` parsează XML ca JSON. Ar fi eșuat la primul apel.

**MĂSURAT în cod** — `anaf-proxy/index.ts:330` (upload) și `:344` (status):

```ts
result = await response.json();
```

**DOCUMENTAT** — ANAF returnează `application/xml` pe 200, la ambele. Extras direct din specificația OpenAPI publicată de MF:

- `upload` — https://mfinante.gov.ro/static/10/eFactura/upload.html
  ```
  "200": { "content": { "application/xml": { ... } } }
  value: <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
         <header xmlns="mfp:anaf:dgti:spv:respUploadFisier:v1"
                 dateResponse="202108051140" ExecutionStatus="0" index_incarcare="3828"/>
  ```
- `stareMesaj` — https://mfinante.gov.ro/static/10/eFactura/staremesaj.html
  ```
  "200": { "content": { "application/xml": { ... } } }
  value: <header xmlns="mfp:anaf:dgti:efactura:stareMesajFactura:v1" stare="ok" id_descarcare="1234"/>
  ```

`response.json()` pe un corp XML aruncă `SyntaxError`, prins de `catch`-ul global de la linia 663 și returnat ca HTTP 500 generic. **Nicio factură nu s-ar fi încărcat vreodată**, iar mesajul de eroare n-ar fi spus de ce.

Tipul `AnafUploadResult` din `anafClient.ts:13-17` descrie corect câmpurile (`dateResponse`, `ExecutionStatus`, `index_incarcare`) — dar ca obiect JSON. Sunt **atribute XML**, nu chei JSON.

#### 🟥 D2 — `sync_inbox` citește două câmpuri care nu există în răspunsul ANAF

**MĂSURAT în cod** — `anaf-proxy/index.ts:499-500`:

```ts
sender_cui:   msg.cif_emitent    ? String(msg.cif_emitent)    : null,
receiver_cui: msg.cif_beneficiar ? String(msg.cif_beneficiar) : null,
```

**DOCUMENTAT** — schema oficială a unui mesaj are **șase** câmpuri, și niciunul nu se numește așa. Extras din specificația OpenAPI de la https://mfinante.gov.ro/static/10/eFactura/listamesaje.html:

```js
Mesaj: { type: "object", properties: {
  data_creare: {type:"string"}, cif:     {type:"string"},
  id_solicitare:{type:"string"}, detalii: {type:"string"},
  tip:         {type:"string"}, id:      {type:"string"} } }
```

Exemplul de răspuns, din aceeași sursă:
```js
mesaje: [ { data_creare:"202210311452", cif:"8000000000", id_solicitare:"5001120362",
            detalii:"Erori de validare identificate la factura primita cu id_incarcare=5001120362",
            tip:"ERORI FACTURA", id:"3001474425" } ]
```

Consecințe măsurabile:
- `sender_cui` și `receiver_cui` sunt **întotdeauna `null`**, la orice dealer, cu orice token.
- Potrivirea automată cu clienții (`useReceivedInvoices.ts:97-124`, `customerMap[inv.sender_cui]`) **nu poate potrivi nimic niciodată** — cheia e mereu `null`.
- Singurul CUI pe care ANAF îl trimite, `cif`, e **aruncat**: nu e citit nicăieri.

Comentariul din `launchScope.ts:27-28` atribuie coloanele goale din „Primite" faptului că ZIP-ul nu e deschis. Corect pentru sume și numărul facturii — **incomplet pentru furnizor**: `sender_cui` vine din lista de mesaje, nu din ZIP, și e null dintr-un motiv separat.

*Ce e corect, ca să nu se rescrie degeaba:* `anaf_message_id ← msg.id` și `anaf_upload_index ← msg.id_solicitare` sunt **corecte**. `msg.id` chiar e id-ul de descărcare — DOCUMENTAT: „val1 = id (se ia din răspunsul primit de la apelul făcut pe lista mesaje – «id»)". Deci `useDownloadReceivedInvoice`, care pasează `anaf_message_id` ca `idDescarcare`, folosește id-ul potrivit.

#### 🟠 D3 — `standard=UBL` e hardcodat; `extern` / `autofactura` nu se trimit deloc

**MĂSURAT** — `anaf-proxy/index.ts:322`:
```ts
fetch(`${base}/upload?standard=UBL&cif=${cui}`, ...)
```

- `standard=UBL` e **corect azi**, fiindcă generatorul emite rădăcină `<Invoice>` (`generateInvoiceXml.ts:270`) și pune 381 în `cbc:InvoiceTypeCode` pentru storno (`mapInvoiceToXmlData.ts:114`) — nu produce document `<CreditNote>`. Cuplajul e implicit și nescris: **dacă cineva trece vreodată la rădăcină `<CreditNote>`, `standard` trebuie să devină `CN`**, altfel ANAF respinge cu „Fisierul transmis nu este valid".
- `extern=DA` lipsește ⇒ o factură către un cumpărător fără CUI/NIF românesc va fi respinsă. Într-un dealer auto care vinde la export, nu e caz teoretic.
- `cui` vine din corpul cererii, controlat de client, și nu e verificat față de dealership-ul apelantului (`anaf-proxy/index.ts:178`). Verificarea de proprietate acoperă `dealershipId`, nu `cui`. Risc real **scăzut** — ANAF respinge oricum un CIF pentru care tokenul n-are drept — dar e input necontrolat pe un flux fiscal și trebuie legat de `dealerships.cui` la reaprindere.

### 1.3 Ce funcționează și nu trebuie atins

- **Generarea XML** — singura parte dovedită. `scripts/validate-efactura-xml.ts` întreabă validatorul public ANAF (§2.6) și primește verdict real.
- **OAuth2** — `anaf-oauth-init` + `anaf-oauth-callback` implementează Authorization Code corect: `token_content_type=jwt` pe `/authorize` (`anaf-oauth-init/index.ts:123`), schimb de cod la `logincert.anaf.ro/anaf-oauth2/v1/token`, salvare `access_token` + `refresh_token`, `state` semnat HMAC. Corespunde procedurii oficiale.
- **Izolarea secretelor** — `dealership_spv_credentials` e write-only pentru aplicație; tokenul nu mai trece prin browser. Rezolvat în `aff10ea0` / `8dacc98a`.
- **Reîmprospătarea tokenului** — `getSpvToken` (`anaf-proxy/index.ts:55-131`) reîmprospătează cu 5 minute înainte de expirare și **salvează noul `refresh_token`** când vine (`:107-109`). Corect: ANAF rotește ambele token-uri la refresh (§2.3).

### 1.4 Comutatorul de lansare

`CONEXIUNE_SPV_ACTIVA` e consumat în trei locuri (MĂSURAT, `grep` la 28 iul 2026):
`src/pages/settings/sections/IntegrationsSection.tsx:8` · `src/pages/invoices/InvoicesPage.tsx:387,571` · `src/pages/invoices/InvoiceDetailPage.tsx:367`

Testul `src/lib/features/__tests__/launchScope.test.ts:25` păzește `false`. La reaprindere pică intenționat — **nu se „repară" testul**, se schimbă așteptarea, după ce §4 e bifat.

---

## 2. Protocolul ANAF real — surse oficiale 2026

### 2.0 Unde e documentația (nu unde crede toată lumea)

**MĂSURAT** — `static.anaf.ro/static/10/Anaf/Informatii_R/API/` dă **403** la listare; patru nume plauzibile de „Ghid API e-Factura" dau **404**. Documentul canonic e pe **mfinante.gov.ro**, nu pe anaf.ro:

| Ce | URL |
|---|---|
| **Prezentare servicii web RO e-Factura** (PDF canonic) | https://mfinante.gov.ro/static/10/eFactura/prezentare%20api%20efactura.pdf |
| Hub „Informații tehnice" | https://mfinante.gov.ro/web/efactura/informatii-tehnice |
| OpenAPI `upload` / `stareMesaj` / `listaMesaje` / `descarcare` / `validare` | `https://mfinante.gov.ro/static/10/eFactura/{upload,staremesaj,listamesaje,descarcare,validare}.html` |
| **Limite de apeluri** | https://mfinante.gov.ro/static/10/eFactura/limiteApeluriAPI.txt |
| **OAuth 2.0 — procedura oficială** (35 p.) | https://static.anaf.ro/static/10/Anaf/Informatii_R/API/Oauth_procedura_inregistrare_aplicatii_portal_ANAF.pdf |

### 2.1 Trei host-uri, trei profiluri de autentificare — **MĂSURAT**

Asta e informația pe care se sprijină tot restul. Cea mai des greșită.

| Host | Autentificare | Are `/test`? |
|---|---|---|
| `api.anaf.ro` | **OAuth2 Bearer JWT** | DA (`/prod` + `/test`) |
| `webserviceapl.anaf.ro` | **certificat client mTLS în handshake** | DA (`/prod` + `/test`) |
| `webservicesp.anaf.ro` | **niciuna** (public) | NU — doar `/prod` |

**Dovada, măsurată azi.** `openssl s_client -tls1_2 -msg`:

```
########## api.anaf.ro ##########
<<< TLS 1.2, Handshake, ServerHello
<<< TLS 1.2, Handshake, Certificate
<<< TLS 1.2, Handshake, ServerKeyExchange
<<< TLS 1.2, Handshake, ServerHelloDone          ← fără CertificateRequest
    Verify return code: 0 (ok)

########## webserviceapl.anaf.ro ##########
<<< TLS 1.2, Handshake, ServerKeyExchange
<<< TLS 1.2, Handshake, CertificateRequest        ← cere certificat client
<<< TLS 1.2, Alert, fatal handshake_failure
```

Confirmat independent cu `curl -v`, fără certificat:
```
api.anaf.ro/prod/FCTEL/rest/stareMesaj  → < HTTP/1.1 401 Unauthorized
                                          {"message":"Unauthorized","status":"401"}
webserviceapl.anaf.ro/prod/…            → TLSv1.2 (IN), TLS handshake, Request CERT (13)
                                          TLSv1.2 (IN), TLS alert, handshake failure (552)
```

⚠️ **Capcană de măsurare, notată ca să nu se repete:** `openssl s_client` fără `-tls1_2` tipărește „No client certificate CA names sent" pentru **toate** host-urile, inclusiv cele care chiar cer certificat. Prima mea probă a ieșit astfel și era înșelătoare. Verdictul de încredere se ia din `-msg` (caută linia `CertificateRequest`) sau din `curl -v` (caută `Request CERT (13)`).

Comentariul existent din `anaf-proxy/index.ts:7-13` descrie corect situația. **Confirmat, nu contrazis.**

**Concluzie operațională: aplicația folosește `api.anaf.ro`, deci Bearer-ul OAuth2 E SUFICIENT pentru upload.** Certificatul calificat nu intră niciodată în handshake-ul de upload — se prezintă o singură dată, interactiv, la `/authorize` pe `logincert.anaf.ro`. `logincert.anaf.ro` nu cere nici el certificat client în TLS (MĂSURAT: răspunde `400 {"error":"invalid_client"}`), deci refresh-ul e pur server-to-server.

### 2.2 Endpoint-urile care ne interesează (profilul OAuth)

`{env}` = `prod` | `test`

```
POST https://api.anaf.ro/{env}/FCTEL/rest/upload?standard={UBL|CN|CII|RASP}&cif={cif}
     [&extern=DA][&autofactura=DA][&executare=DA]              body: XML brut, max 10 MB
POST https://api.anaf.ro/{env}/FCTEL/rest/uploadb2c?standard=…&cif=…       ← separat, pentru B2C
GET  https://api.anaf.ro/{env}/FCTEL/rest/stareMesaj?id_incarcare={index_incarcare}
GET  https://api.anaf.ro/{env}/FCTEL/rest/listaMesajeFactura?zile={1..60}&cif={cif}[&filtru={E|P|T|R}]
GET  https://api.anaf.ro/{env}/FCTEL/rest/listaMesajePaginatieFactura?startTime=&endTime=&cif=&pagina=[&filtru=]
GET  https://api.anaf.ro/{env}/FCTEL/rest/descarcare?id={id_descarcare}
```

Public, **fără niciun token**, doar `/prod`:
```
POST https://webservicesp.anaf.ro/prod/FCTEL/rest/validare/{FACT1|FCN}     Content-Type: text/plain, max 5 MB
POST https://webservicesp.anaf.ro/prod/FCTEL/rest/transformare/{FACT1|FCN}[/DA]   → PDF
```

Toate URL-urile din cod sunt **corecte** (`anaf-proxy/index.ts:4-5, 15`).

⚠️ **`/uploadb2c` e obligatoriu pentru B2C din 31.03.2025** (DOCUMENTAT, pagina „Informații tehnice"). Aplicația nu-l cunoaște. Vânzarea către persoană fizică e cazul dominant la un dealer auto — vezi §3, L4.

### 2.3 Ciclul de viață al tokenului — **DOCUMENTAT**

Citat verbatim din PDF-ul OAuth oficial, pag. 29:

> „**Access token-ul JWT este emis pe 90 de zile, refresh token-ul este emis pe 365 de zile.** Folosirea refresh token-ului duce la obtinearea unui nou access token JWT."

Reînnoirea: `POST https://logincert.anaf.ro/anaf-oauth2/v1/token`, `x-www-form-urlencoded`, `grant_type=refresh_token` + `refresh_token`, cu client_id/secret. Documentația oficială le cere ca **Basic Auth header**; codul le trimite **în corp** (`anaf-proxy/index.ts:86-95`). Ambele forme sunt admise de spec-ul OAuth2 și ANAF acceptă în practică varianta din corp — dar dacă refresh-ul dă `invalid_client` la prima probă reală, **asta e prima ipoteză de verificat**. (PRESUPUS că varianta din corp merge; NEVERIFICAT contra ANAF.)

> „In Body se găsesc valorile noi pentru `access_token` **și `refresh_token`**. Acestea trebuiesc salvate."

Refresh-ul **rotește ambele**. Codul salvează noul refresh token (`anaf-proxy/index.ts:107-109`) — corect.

🟥 **Consecință de produs, nu de cod:** refresh tokenul expiră la 365 de zile și atunci trebuie reluat flow-ul `/authorize` **cu certificatul fizic**, manual, de către un om cu drept SPV. (PRESUPUS — documentația nu descrie explicit expirarea; deducție din faptul că `/authorize` e singura cale de emitere inițială.) La un an de la lansare, **fiecare dealer conectat se deconectează în aceeași săptămână** dacă nu există o notificare din timp. Vezi §3, L7.

Alte reguli DOCUMENTATE: tokenul identifică **utilizatorul** (prin serialul certificatului), nu firma și nu aplicația (pag. 5); manipularea tokenului îl invalidează; **nu există endpoint de revocare** — compromiterea se raportează la ANAF pe alt canal (pag. 29).

### 2.4 Upload: parametri, răspuns, extragerea `index_incarcare`

**Parametri** — DOCUMENTAT, descrieri verbatim din OpenAPI `upload.html`:

| Param | Oblig. | Valori | Ce înseamnă |
|---|---|---|---|
| `standard` | **DA** | `UBL` `CN` `CII` `RASP` | tipul XML-ului. `CN` = CreditNote; `RASP` = mesaj de la cumpărător |
| `cif` | **DA** | numeric | „CIF-ul la care va ajunge eroarea în cazul în care nu se poate identifica vânzătorul în XML" — **trebuie să ai drept în SPV pentru el** |
| `extern` | nu | doar `DA` | „folosit doar dacă cumpărătorul nu este din ROMÂNIA" |
| `autofactura` | nu | doar `DA` | factură emisă de beneficiar în numele furnizorului |
| `executare` | nu | doar `DA` | organ de executare silită |

Dimensiune maximă: **10 MB** (DOCUMENTAT, `upload.html` actualizat 04.02.2025 — PDF-ul vechi spune 5 MB; 10 e valoarea curentă). `validare`/`transformare` rămân la **5 MB**.

**Răspunsul e XML.** Rădăcina e `<header>` în `mfp:anaf:dgti:spv:respUploadFisier:v1`, iar valorile sunt **atribute**:

```xml
<header xmlns="mfp:anaf:dgti:spv:respUploadFisier:v1"
        dateResponse="202108051140" ExecutionStatus="0" index_incarcare="3828"/>
```

Algoritm de extragere:
1. Parsează XML. Citește atributul **`ExecutionStatus`** — atenție la majuscule, e `ExecutionStatus`, nu `executionStatus`.
2. `"0"` ⇒ succes ⇒ citește `index_incarcare` (int64).
3. `"1"` ⇒ eroare ⇒ `index_incarcare` **lipsește**; mesajul e în copilul `<Errors errorMessage="…"/>`, care poate apărea de mai multe ori.

🟥 **Capcana care sparge orice parser naiv: erorile de business vin cu HTTP 200 și corp XML, dar erorile de protocol vin cu HTTP 400 și corp JSON:**

```json
{"timestamp":"05-08-2021 12:04:01","status":400,"error":"Bad Request",
 "message":"Parametrii standard si cif sunt obligatorii"}
```

Deci parserul trebuie să ramifice pe status HTTP **înainte** de a alege XML sau JSON. Codul actual presupune JSON necondiționat și se rupe pe ambele ramuri.

### 2.5 `stareMesaj` — DOCUMENTAT (`staremesaj.html`)

Răspuns `application/xml`, rădăcină `<header>` în `mfp:anaf:dgti:efactura:stareMesajFactura:v1`:

| `stare` | `id_descarcare` | Ce înseamnă (verbatim din PDF-ul oficial) |
|---|---|---|
| `ok` | **DA** | „fișierul a fost validat și prelucrat […] **factura este disponibilă și pentru cumpărător**" |
| `nok` | **DA** | „au fost identificate erori […] **factura NU ajunge la cumpărător**" — ZIP-ul conține erorile |
| `in prelucrare` | nu | prelucrarea nu s-a terminat — se reinterogează |
| `XML cu erori nepreluat de sistem` | nu | respins încă de la upload |

Fără atribut `stare` + copil `<Errors errorMessage="…"/>` ⇒ eroare de drepturi/parametri, nu stare de factură.

🟥 **Două spații de numerotare care nu trebuie confundate** (a fost sursa unui bug la alți integratori):

```
index_incarcare  (răspunsul la upload)  ==  id_solicitare  (în lista de mesaje)
id_descarcare    (răspunsul la stareMesaj) == id           (în lista de mesaje)   ← se pasează la /descarcare
```

Schema din bază respectă deja distincția: `invoices.anaf_index_incarcare` vs `received_invoices.anaf_message_id`.

### 2.6 Validatorul public — **MĂSURAT, funcțional**

`POST https://webservicesp.anaf.ro/prod/FCTEL/rest/validare/FACT1`, `Content-Type: text/plain`, **fără niciun header de autorizare** → HTTP 200 cu verdict real. Deja folosit de `scripts/validate-efactura-xml.ts:38`.

Validează, în ordine: XSD (UBL 2.1) → Schematron EN 16931 (`BR-CO-*`) → Schematron UBL (`UBL-SR-*`) → **Schematron CIUS-RO** (`BR-RO-*`).

Format: `{"stare":"ok|nok","Messages":[{"message":"tipAssert=…; codEroare=…; textEroare=…"}],"trace_id":"…"}`

🔑 **Distincție care contează pentru cod:** `tipAssert=FailedAssert` = eroare blocantă; `tipAssert=SuccessfulReport` = **avertisment**. Nu trata tot ce e în `Messages` ca eroare.

⚠️ **„ok" de la validator NU garantează acceptarea la upload.** Validatorul nu vede tokenul, deci nu poate verifica regulile de autorizare, care sunt cauza dominantă de respingere în practică:
1. titularul tokenului trebuie să aibă **drept în SPV pentru CIF-ul din `cif=`** — eroare tipică: „Nu există niciun CIF pentru care să aveți drept în SPV";
2. dreptul de *depunere declarații* ≠ dreptul de *acces SPV* (greșeală frecventă la formularul 150);
3. reînnoirea certificatului **nu transferă automat** drepturile în SPV;
4. activarea drepturilor nu e imediată (efect abia a doua zi).

**NEVERIFICAT:** dacă ANAF respinge o factură al cărei `cbc:CompanyID` (CUI emitent din XML) diferă de `cif`-ul din query string. Plauzibil, neprobabil fără token valid.

### 2.7 Limite de apeluri — **DOCUMENTAT**, verbatim din `limiteApeluriAPI.txt`

```
LImita pentru toate metodele
- max. 1000 apeluri/minut

1. /upload      - max. 1000 fisiere tip RASP/zi/CUI · NU exista limita la upload fisiere tip factura
2. /stare       - max 100 interogari/un anumit mesaj/zi · fara limita totala/zi/CUI
3. /lista       - max 1500 interogari/zi/CUI (simpla) · max 100.000/zi/CUI (paginatie)
4. /descarcare  - max 10 descarcari/un anumit mesaj/zi · fara limita totala/zi/CUI
```

> „Ignorarea repetata a mesajelor de depasire […] poate duce la blocarea accesului la API pentru respectivul utilizator si, in cazurile grave, la **blocarea accesului aplicatiei**."

Ultima propoziție e un risc **multi-tenant**: un singur dealer care face polling agresiv poate bloca `client_id`-ul aplicației pentru toți. Vezi §3, L6.

Constrângeri operaționale care rezultă direct:
- **`/descarcare`: 10/mesaj/zi.** Descărcarea trebuie memorată în `xml_storage_path`, nu refăcută la fiecare click.
- **`/stare`: 100/mesaj/zi** ⇒ polling la ≥15 min per factură, cu oprire după stare finală.
- **NU există HTTP 429.** Depășirea vine ca **200 cu text** „S-au facut deja N …". Nu parsa numărul din mesaj — tratează orice `S-au facut deja` ca rate-limit.

`zile` la `listaMesajeFactura` e limitat la **1–60** (DOCUMENTAT). Codul trimite `zile` din corpul cererii fără validare (`anaf-proxy/index.ts:386, 439`); default-urile (7 și 30) sunt în interval, dar `useSyncSpvInbox({zile})` acceptă orice număr.

Peste 500 de mesaje ⇒ ANAF cere explicit endpoint-ul cu paginație: „Lista de mesaje este mai mare decat numarul de 500 elemente permise in pagina."

### 2.8 Conținutul ZIP-ului de la `/descarcare` — DOCUMENTAT parțial

> „se descarcă un **zip ce conține două fișiere tip xml**, unul cu **factura originală sau cu erorile identificate (după caz)**, iar celălalt cu **semnătura electronică a MF**" — PDF oficial, secțiunea 4

Arhiva se numește după id: `9217958.zip`. Semnătura e de tip **detached** (DOCUMENTAT, `validaresemnatura.html`). Ansamblul XML + semnătură e **documentul original din perspectivă legislativă**.

🟥 **NEVERIFICAT: numele fișierelor din interiorul ZIP-ului.** Niciun document oficial nu le specifică. Convenția `semnatura_<id>.xml` circulă în comunitate dar **nu e confirmată de ANAF**. **Nu o codifica hard** — enumeră intrările din arhivă și identifică semnătura după conținut (rădăcină `<Signature>`, namespace XMLDSig), nu după nume.

### 2.9 Termenul legal — **5 zile LUCRĂTOARE, confirmat la sursă**

Afirmația din brief e **CORECTĂ**, dar actul normativ vehiculat anterior nu era.

**Actul: OUG nr. 89/2025**, publicată în **Monitorul Oficial nr. 1203 din 24.12.2025**, art. X pct. 2, care modifică **art. 10 alin. (7) din OUG 120/2021**. În vigoare **1 ianuarie 2026**.

**INFIRMAT:** OUG 138/2025 și Legea 141/2025 **nu** au legătură cu termenul e-Factura. Nu le cita.

Verificat în două surse independente:
- **Forma consolidată**, https://legislatie.just.ro/Public/DetaliiDocument/247243 — art. 10 alin. (7) spune azi „5 zile **lucrătoare**".
- **Tabel comparativ ANAF DGRFP Brașov**, 08.01.2026, https://static.anaf.ro/static/10/Brasov/Brasov/facturare_electronica_89.pdf — citit direct, arată vechi vs nou:

> **ÎNAINTE:** „…este de 5 zile **calendaristice** de la data emiterii facturii, dar nu mai târziu de 5 zile **calendaristice** de la data-limită prevăzută pentru emiterea facturii la art. 319 alin. (16)…"
>
> **DUPĂ:** „…este de 5 zile **lucrătoare** de la data emiterii facturii, dar nu mai târziu de 5 zile **lucrătoare** de la data-limită pentru emiterea facturii prevăzută la art. 319 alin. (16)… **Calculul termenului-limită se efectuează conform Regulamentului (CEE, Euratom) nr. 1182/71** al Consiliului din 3 iunie 1971."

#### 🟥 Termenul e DUBLU, nu simplu

Ambele curg în paralel; **se aplică cel care expiră primul**:

1. 5 zile lucrătoare de la **data emiterii efective**;
2. 5 zile lucrătoare de la **data-limită legală de emitere** = a 15-a zi a lunii următoare faptului generator (art. 319 alin. (16) Cod fiscal).

**Emiterea întârziată nu resetează ceasul.** O factură emisă pe 20 pentru o livrare din luna precedentă are termenul (2) deja depășit în ziua emiterii. Orice implementare trebuie să calculeze ambele și să ia **minimul**. Aceeași regulă a fost extinsă la B2C prin art. 10¹ alin. (2¹), tot din 1 ianuarie 2026.

#### Cum se numără (Regulamentul 1182/71, DIN LEGISLAȚIE)

- **art. 3(1)** — ziua evenimentului „shall not be considered as falling within the period" ⇒ **ziua emiterii NU se numără**; se începe cu prima zi lucrătoare următoare.
- **art. 2(2)** — „working days means all days other than public holidays, Sundays and Saturdays" ⇒ se sar sâmbete, duminici **și sărbători legale**.
- **art. 2(1)** — sărbătorile sunt cele ale statului membru ⇒ pentru România, **art. 139 Codul muncii** (Legea 53/2003). Lista include Paștele și Rusaliile, **care sunt mobile** — un tabel hardcodat pe an se strică tăcut.
- **art. 3(4)** — dacă ultima zi cade nelucrătoare, termenul se prelungește la următoarea zi lucrătoare.

⚠️ Modul concret de calcul **nu e clarificat printr-un ordin ANAF** (DIN PRESĂ DE SPECIALITATE). Recomandarea practicienilor: transmite cât mai devreme, nu miza pe ultima zi.

#### Sancțiuni — art. 13² din OUG 120/2021

Pentru **depășirea termenului** (alin. (1) lit. c, sancționat de alin. (3)):

| Categorie | Amendă |
|---|---|
| Contribuabili mari | 5.000 – 10.000 lei |
| Contribuabili mijlocii | 2.500 – 5.000 lei |
| Restul PJ + persoane fizice | 1.000 – 2.500 lei |

🔑 Contravenția e definită „pentru **una sau mai multe facturi** al căror termen-limită intervine **în cursul unei luni calendaristice**" ⇒ amenda e **per lună, nu per factură**. Schimbă complet calculul de risc: 40 de facturi întârziate într-o lună = o amendă, nu 40.

**Mult mai grea, pentru NEtransmitere** (nu întârziere), art. 13² alin. (2): **15% din valoarea totală a facturii**, aplicabilă **și emitentului, și destinatarului** care înregistrează o factură B2B primită pe alt canal. La o mașină de 25.000 €, sunt ~3.750 € per factură.

**Perioadă de grație în 2026: NU pentru persoane juridice.** Singura amânare (OG 6/2026, MO 30.01.2026) privește doar persoanele fizice identificate prin CNP, până la 1 iunie 2026.

#### Ce nu se transmite

- **Proforma — NU se transmite.** Confirmat. Nu e document fiscal; sistemul acceptă doar codurile UNTDID 1001 380/381/384/389/751. Aplicația tratează deja corect cazul (`tipDocument.ts:10`).
- Excepții exprese (art. 10 alin. (1), (1¹)): bonuri fiscale care îndeplinesc condițiile facturii simplificate; facturi pentru **livrări intracomunitare** unde beneficiarul comunică un cod de TVA din alt stat membru; contracte clasificate.
- **Storno / note de credit — DA, se transmit.** Referința la factura originală e obligatorie prin `cac:BillingReference/cac:InvoiceDocumentReference` (**BT-25** = ID factură anterioară, **BT-26** = data ei).
- **B2C — obligatoriu din 1 ianuarie 2025**, cu sancțiuni din 1 iulie 2025 și termen de 5 zile lucrătoare din 1 ianuarie 2026. **Se depune pe `/uploadb2c`.**

🟥 **Numerotarea legală e cod mort.** `invoice_series` are 0 rânduri (constatat în auditul din 27 iul, `project_audit_facturare_efactura_2026_07_27.md`). Fără serie legală nu există stornare corectă, iar `BT-25` nu poate referi stabil o factură anterioară. **Blochează stornarea, deci blochează corectarea unei facturi greșit trimise** — care e exact scenariul în care ai nevoie de ea cel mai tare. Se rezolvă înainte de trimitere, nu după.

---

## 3. Ce lipsește — listă ordonată

Ordinea e de execuție: fiecare pas presupune precedentul. Efortul e pentru un dezvoltator care cunoaște codul; **nu include** timpul de așteptare administrativă de la ANAF (§4).

### Blocante — fără astea nu pleacă nicio factură

| # | Ce | Unde | Efort |
|---|---|---|---|
| **B1** | **Parser XML pentru răspunsurile ANAF.** Ramifică pe status HTTP: 200 ⇒ XML, 4xx ⇒ JSON. Extrage `ExecutionStatus` / `index_incarcare` / `stare` / `id_descarcare` din **atribute**. Colectează `<Errors errorMessage>` multiplu. | `anaf-proxy` `case 'upload'` (`:330`), `case 'status'` (`:344`) | **0,5–1 zi** |
| **B2** | **Un apelant real pentru upload.** `anafClient.ts` e mort. Mutație care: validează → generează XML → arhivează copia de audit → apelează upload → scrie `anaf_index_incarcare` + `anaf_status='sent'` + `anaf_upload_time`. Erorile ANAF ajung în `anaf_error_message`, nu într-un toast care dispare. | consumator nou pt. `anafClient.ts`; înlocuiește dialogul manual din `InvoiceDetailPage.tsx:1323-1371` | **1–2 zile** |
| **B3** | **Interogarea stării + descărcarea rezultatului.** `stareMesaj` cu backoff (≥15 min/factură, limită 100/zi), oprire la stare finală. La `ok`/`nok` ⇒ `descarcare` ⇒ **dezarhivează**, identifică semnătura după conținut (nu după nume, §2.8), stochează ambele fișiere, mapează `ok→accepted`, `nok→rejected` + erorile în `anaf_error_message`. | `anaf-proxy` + job programat | **2–3 zile** |
| **B4** | **Numerotare legală.** `invoice_series` are 0 rânduri. Fără ea, `BT-25` nu poate referi stabil o factură ⇒ **stornarea e imposibilă**. | `src/lib/invoices/numarFactura.ts`, `AddInvoiceSeriesDialog` | **1–2 zile** |

### Necesare — fără astea merge, dar greșit

| # | Ce | Unde | Efort |
|---|---|---|---|
| **L1** | **`sender_cui` / `receiver_cui` din câmpurile care există.** ANAF trimite `cif`, nu `cif_emitent`/`cif_beneficiar` (§1.2 D2). Fără fix, potrivirea cu clienții nu funcționează niciodată. Sensul lui `cif` depinde de `filtru` (P = primite ⇒ `cif` e al nostru) — CUI-ul furnizorului vine **doar din ZIP**. | `anaf-proxy:499-500` | **0,5 zile** |
| **L2** | **Popularea celor 11 coloane din `received_invoices`** prin parsarea XML-ului din ZIP: număr, dată, furnizor, sume, monedă. Memorează `xml_storage_path` — `/descarcare` are **10 apeluri/mesaj/zi**. | `anaf-proxy` `case 'download'` + `sync_inbox` | **1–2 zile** |
| **L3** | **Calculul termenului legal.** Nu există nicăieri în aplicație (MĂSURAT: `grep "zile lucr\|workingDay\|businessDay"` ⇒ 0 rezultate în `src/`). Trebuie: minimul dintre cele două termene (§2.9), zile lucrătoare per Reg. 1182/71, sărbători din art. 139 Codul muncii **cu Paștele/Rusaliile calculate**, nu hardcodate. Plus un indicator vizibil în listă. | modul nou `src/lib/fiscal/` | **1,5–2 zile** |
| **L4** | **`/uploadb2c` pentru vânzările către persoane fizice.** Obligatoriu din 31.03.2025. La un dealer auto, e cazul dominant — nu o rută marginală. | `anaf-proxy` `case 'upload'` | **0,5 zile** |
| **L5** | **`extern=DA`** când cumpărătorul nu are CUI/NIF românesc, altfel exportul e respins. Și legarea `cif`-ului de `dealerships.cui` pe server, în loc să vină din corpul cererii (§1.2 D3). | `anaf-proxy:322` | **0,5 zile** |
| **L6** | **Protecție de rată multi-tenant.** Depășirea vine ca **200 cu text**, nu 429; abuzul repetat poate bloca `client_id`-ul **pentru toți dealerii**. Detectează `S-au facut deja`, oprește, marchează. Validează `zile ∈ [1,60]`. | `anaf-proxy`, toate ramurile | **1 zi** |
| **L7** | **Avertizare la expirarea refresh tokenului (365 zile).** Altfel toți dealerii conectați în aceeași lună se deconectează în aceeași săptămână, un an mai târziu, iar reconectarea cere certificatul fizic. | notificare + `spv_token_expires_at` | **0,5 zile** |

### De verificat înainte de a scrie cod

| # | Ce | De ce |
|---|---|---|
| **V1** | Numele fișierelor din ZIP | NEVERIFICAT (§2.8). Prima descărcare reală răspunde. Nu hardcoda. |
| **V2** | Refresh cu credențiale în corp vs Basic Auth header | Codul trimite în corp, doc-ul cere header (§2.3). Dacă refresh-ul dă `invalid_client`, asta e cauza. |
| **V3** | ANAF respinge dacă `cbc:CompanyID` ≠ `cif` din query? | NEVERIFICAT. Determină dacă `cif` poate fi luat necondiționat din `dealerships.cui`. |
| **V4** | Paginația peste 500 de mesaje | `listaMesajePaginatieFactura` nu e implementat deloc. Un dealer activ îl atinge. |

**Total blocante: 4,5–8 zile. Blocante + necesare: ~11–17 zile**, plus §4 (calendaristic, în paralel).

---

## 4. Cum se testează fără facturi reale

### 4.1 DA, mediul de test există și e VIU — **MĂSURAT**

Aceasta e informația cea mai importantă pentru decizia de lansare, și e **favorabilă**.

Sondare HTTP azi, 28 iulie 2026:

| URL | HTTP |
|---|---|
| `api.anaf.ro/test/FCTEL/rest/upload` | **401** `{"message":"Unauthorized"}` |
| `api.anaf.ro/test/FCTEL/rest/stareMesaj` | **401** |
| `api.anaf.ro/test/FCTEL/rest/listaMesajeFactura` | **401** |
| `api.anaf.ro/test/FCTEL/rest/descarcare` | **401** |
| `api.anaf.ro/prod/FCTEL/rest/*` | **401** (identic) |
| `api.anaf.ro/**bogus**/FCTEL/rest/upload` | **403** `{"message":"Forbidden"}` |
| `api.anaf.ro/test/**NONSENSE**/rest/upload` | **403** |

**Discriminarea e dovada:** gateway-ul ANAF întoarce **403 pentru namespace nerutat** și **401 pentru namespace rutat dar neautentificat**. `test/FCTEL` dă 401 iar path-urile inventate dau 403 ⇒ **namespace-ul de test e înregistrat și activ**, nu dezafectat.

Aplicația știe deja să comute: `spv_test_mode` alege baza (`anaf-proxy/index.ts:321, 340, 354, 391`). Comutarea e prin **path**, nu prin credențiale — `logincert-test.anaf.ro` **nu rezolvă DNS** (MĂSURAT); există un singur server OAuth.

### 4.2 Ce nu se poate ocoli: certificatul digital calificat

**Și pentru TEST**, autorizarea inițială trece prin `logincert.anaf.ro/anaf-oauth2/v1/authorize`, unde se prezintă certificatul. Nu există cale ocolitoare.

Pași, în ordine, cu ce e sub controlul nostru și ce nu:

1. **Certificat digital calificat** pe persoană fizică, de la un prestator din Lista de Încredere UE (certSIGN, DigiSign, Trans Sped, AlfaSign).
   *Cost ~200–400 lei/an; emitere de la ~5 minute la câteva ore, complet online, cu identificare video.* (DIN PRESĂ DE SPECIALITATE / site-uri prestatori.)
2. **Înrolare în SPV — formularul 150.** https://static.anaf.ro/static/10/Anaf/formulare/C150_2213_2025.pdf, depus la https://www.anaf.ro/Inreg150/. **Timp de aprobare ANAF: NEVERIFICAT** — nu există SLA publicat. Acesta e singurul pas cu durată necontrolabilă; planifică-l primul.
   ⚠️ Cere explicit **drept de acces SPV**, nu doar drept de depunere declarații — confuzia e cauza №2 de respingere la upload (§2.6).
3. **Înregistrarea aplicației OAuth**: https://www.anaf.ro/anaf/internet/ANAF/servicii_online/inreg_api — nume aplicație + **Callback URL exact** + bifat serviciul e-Factura ⇒ `client_id` + `client_secret`.
   ⚠️ URL-ul `https://www.anaf.ro/InregOauth/index.xhtml`, citat în multe ghiduri terțe, **dă 404 azi** (MĂSURAT). E stale.
   Callback-ul nostru: `https://<supabase-url>/functions/v1/anaf-oauth-callback` (`anaf-oauth-init/index.ts:107`).
4. **Authorization Code flow** cu certificatul ⇒ access token 90 zile, refresh token 365 zile.

**Înregistrare OAuth separată pentru test: NEVERIFICAT.** Măsurătoarea arată un singur server OAuth, ceea ce sugerează același `client_id` pentru ambele medii, dar nu e dovedit. Se află la primul apel.

### 4.3 Ce garantează și ce nu garantează mediul de test

- **Efect fiscal: NU** — facturile de test nu se înregistrează la organul fiscal. (DIN DOCUMENTAȚIE TERȚĂ; **NEVERIFICAT** la sursă ANAF. Confirmă înainte de a trimite ceva ce seamănă cu date reale.)
- **Aceleași reguli de validare ca PROD** — același contract API. (DIN DOCUMENTAȚIE TERȚĂ; NEVERIFICAT la ANAF.)
- **`validare` și `transformare` NU au variantă `/test`** — doar `/prod`, dar sunt publice, deci se pot folosi liber.

### 4.4 Ce se poate testa CHIAR ACUM, fără niciun certificat

Nu e puțin, și nu depinde de niciun pas administrativ:

1. **Conformitatea XML** — `npx tsx scripts/validate-efactura-xml.ts --fixture` întreabă validatorul public. Rulează azi, pe orice factură din bază.
2. **Parserul XML din B1** — testabil unitar contra exemplelor **literale** din OpenAPI-urile ANAF citate în §2.4/§2.5: succes, `ExecutionStatus=1` cu `<Errors>`, `in prelucrare`, `nok`, HTTP 400 JSON. Fixture-uri reale, nu inventate.
3. **Calculul termenului legal (L3)** — pur aritmetic. Testează sărbătorile mobile: Paște, Rusalii, cazul „ultima zi cade sâmbătă" (art. 3(4)), și cazul dublu-termen din §2.9 unde factura e emisă după data-limită.
4. **Randarea PDF** — `POST https://webservicesp.anaf.ro/prod/FCTEL/rest/transformare/FACT1`, public, XML → PDF. Ar rezolva și `handleDownloadPdf`, care azi e un `toast.info('Generarea PDF nu este încă disponibilă')` (`InvoiceDetailPage.tsx:351-353`).

### 4.5 Ordinea recomandată

```
ACUM (fără certificat)          ─→  §4.4 pct. 1-4 + B1 + B4 + L3
ÎN PARALEL (calendaristic)      ─→  certificat → formular 150 → înregistrare OAuth
DUPĂ ce vin credențialele TEST  ─→  B2 + B3 + L1 + L2 + L4 + L5 + L6
ÎNAINTE de a aprinde comutatorul─→  un ciclu complet în TEST:
                                    upload → in prelucrare → ok → descărcare → dezarhivare
                                    + un ciclu `nok` deliberat (XML invalid), ca să dovedești
                                      că drumul de eroare scrie în `anaf_error_message`
                                    + un storno cu BT-25 către o factură acceptată
```

**Criteriu de aprindere:** ciclul complet trecut în TEST, pe ambele drumuri (`ok` și `nok`), plus stornarea. Abia atunci se schimbă `CONEXIUNE_SPV_ACTIVA` și așteptarea din `launchScope.test.ts:25`.

---

## 5. Ce rămâne NEVERIFICAT

Rezumat, ca să nu se construiască pe nisip:

1. **Numele fișierelor din ZIP-ul de la `/descarcare`** — niciun document oficial. Identifică semnătura după conținut.
2. **Comportamentul la expirarea refresh tokenului** (365 zile) — PRESUPUS că cere reluarea `/authorize` cu certificat.
3. **Refresh cu credențiale în corp** (cum face codul) vs Basic Auth header (cum cere doc-ul) — nu am putut proba fără credențiale reale.
4. **Facturile din TEST chiar nu au efect fiscal** — sursă terță, nu ANAF.
5. **Client_id separat pentru TEST vs PROD** — măsurătoarea sugerează același, nedovedit.
6. **ANAF respinge dacă `cbc:CompanyID` ≠ `cif` din query string** — plauzibil, neprobabil fără token.
7. **Timpul de aprobare ANAF pentru formularul 150** — niciun SLA publicat. Singurul pas cu durată necontrolabilă.
8. **HTTP 429** — nu apare în nicio documentație ANAF; limitele se manifestă ca 200 + text.

---

## Anexă — sursele folosite

**Oficiale — protocol**
- Prezentare servicii web RO e-Factura — https://mfinante.gov.ro/static/10/eFactura/prezentare%20api%20efactura.pdf
- OpenAPI: `upload` · `staremesaj` · `listamesaje` · `descarcare` · `validare` · `xmltopdf` · `validaresemnatura` — `https://mfinante.gov.ro/static/10/eFactura/{…}.html`
- Limite apeluri API — https://mfinante.gov.ro/static/10/eFactura/limiteApeluriAPI.txt
- OAuth 2.0, procedura de înregistrare — https://static.anaf.ro/static/10/Anaf/Informatii_R/API/Oauth_procedura_inregistrare_aplicatii_portal_ANAF.pdf
- Ghid cod facturi v2.9 — https://static.anaf.ro/static/10/Anaf/Informatii_R/Ghid%20cod%20facturi_final%20v2.9.pdf

**Oficiale — legislație**
- OUG 120/2021, formă consolidată — https://legislatie.just.ro/Public/DetaliiDocument/247243
- OUG 89/2025 (MO 1203/24.12.2025) — https://legislatie.just.ro/Public/DetaliiDocument/305817
- Tabel comparativ ANAF DGRFP Brașov, 08.01.2026 — https://static.anaf.ro/static/10/Brasov/Brasov/facturare_electronica_89.pdf
- Regulamentul (CEE, Euratom) 1182/71, art. 2-3 — https://www.legislation.gov.uk/eur/1971/1182/article/3
- Formular 150 — https://static.anaf.ro/static/10/Anaf/formulare/C150_2213_2025.pdf · depunere: https://www.anaf.ro/Inreg150/
- Înregistrare aplicații API — https://www.anaf.ro/anaf/internet/ANAF/servicii_online/inreg_api

**Neoficiale (marcate ca atare în text)**
- Erori uzuale la comunicarea cu ANAF — https://ajutor.smartbill.ro/article/1139-erori-la-comunicarea-cu-anaf · https://www.purplecat.ro/facturare/intrebari-si-raspunsuri/nu-exista-niciun-cif-pentru-care-sa-aveti-drept-in-spv
- Calculul termenului, ambiguități — https://ro-efactura.ro/maniera-de-calcul-a-termenului-de-transmitere-a-facturile-emise-in-cadrul-ro-e-factura-clarificari-necesare/
- OG 6/2026, amânare persoane fizice — https://www.avocatnet.ro/articol_71193/

**Din repo (măsurat)**
`src/lib/efactura/anafClient.ts` · `supabase/functions/anaf-proxy/index.ts` · `supabase/functions/anaf-oauth-init/index.ts` · `supabase/functions/anaf-oauth-callback/index.ts` · `src/hooks/useEfactura.ts` · `src/hooks/useReceivedInvoices.ts` · `src/pages/invoices/InvoiceDetailPage.tsx` · `src/lib/features/launchScope.ts` · `src/lib/efactura/mapInvoiceToXmlData.ts` · `src/lib/efactura/generateInvoiceXml.ts` · `scripts/validate-efactura-xml.ts` · `src/integrations/supabase/types.ts`
