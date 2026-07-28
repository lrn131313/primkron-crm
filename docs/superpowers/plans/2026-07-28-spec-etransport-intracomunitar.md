# e-Transport: verificarea premisei + specificația modulului corect

**Data:** 28 iulie 2026 · **Autor:** agent `etransport-spec` · **Stare:** specificație, neimplementat
**Domeniu:** `ETRANSPORT_ACTIV` din `src/lib/features/launchScope.ts:42`

Legendă dovezi:
- **[LEGE]** — citit în textul normativ, cu articol + sursă oficială
- **[MĂSURAT]** — rulat contra bazei de date sau citit direct în cod, cu `fișier:linie`
- **[DOCTRINĂ]** — interpretare de specialitate, NU text normativ; marcat explicit
- **[PRESUPUS]** — deducție proprie, neconfirmată

---

## 0. Concluzia

**Premisa este corectă, dar formularea „modulul e pe dos" e prea aspră pentru textele afișate și prea blândă pentru cod.**

Trei constatări separate, care nu trebuie amestecate:

1. **Textele din interfață sunt, în fond, CORECTE.** Cardul din vânzare spune adevărul juridic: autoturismele nu sunt bunuri cu risc fiscal ridicat, vânzarea internă nu se declară, obligația apare la internațional, contează platformă vs. roți proprii. Am verificat fiecare afirmație la sursă și **niciuna nu e falsă**. Sunt imprecizii de detaliu (termenul de obținere a UIT, o listă de sancțiuni incompletă), nu erori de fond. Textul a fost, evident, corectat de o trecere anterioară.
2. **Arhitectura este pe dos.** Modulul e agățat de `sales` — de o vânzare. Singurul caz în care dealerul chiar are o obligație este **achiziția intracomunitară**, care se întâmplă la *intrarea* mașinii în stoc, nu la ieșire. Cardul își recunoaște singur neputința (`EtransportCard.tsx:152-155`: „Fluxul de achiziție intracomunitară nu e acoperit de ecranul de față"). Deci modulul e construit exact pe entitatea greșită.
3. **Codul de transmisie nu ar funcționa.** Auditul anterior care susținea că XML-ul ar eșua la prima trimitere **se confirmă, și subestimează problema**: nu doar XML-ul e greșit, ci și URL-urile, și maparea codurilor de operațiune. Detalii măsurate în §3.

**Regula reală pentru un dealer care aduce mașini din UE** — vezi §1.6.

---

## 1. Verificarea juridică independentă

### 1.1 Autoturismele NU sunt bunuri cu risc fiscal ridicat — **[LEGE], definitiv**

OPANAF nr. 802/2022, anexă (text integral descărcat de la ANAF), stabilește **8 categorii**, exhaustiv:

| # | Categorie | Coduri NC |
|---|---|---|
| 1 | Legume, plante, rădăcini și tuberculi, alimentare | 0701–0714 |
| 2 | Fructe comestibile; coji de citrice sau de pepeni | 0801–0814 |
| 3 | Băuturi, lichide alcoolice și oțet | 2201–2208 |
| 4 | Sare; sulf; pământuri și pietre; ipsos, var și ciment | 2505 și 2517 |
| 5 | Îmbrăcăminte și accesorii, tricotate sau croșetate | 6101–6117 |
| 6 | Îmbrăcăminte și accesorii, altele decât tricotate | 6201–6212 și 6214–6217 |
| 7 | Încălțăminte, ghetre și articole similare | 6401–6405 |
| 8 | Fontă, fier și oțel | 7213 și 7214 |

**Capitolul 87 (vehicule) nu apare deloc.** Codul NC 8703 nu este pe listă.

Sursă: <https://static.anaf.ro/static/10/Anaf/legislatie/OPANAF_802_2022.pdf> (MO Partea I nr. 430 din 3 mai 2022).

**Ordinul nu a fost modificat** — este singurul act care stabilește lista, în temeiul art. 15 alin. (2) din OUG 41/2022. Ghidul ANAF 2025 nu invocă nicio modificare.

### 1.2 Transportul INTERN: mașina nu se declară, indiferent de valoare — **[LEGE]**

OUG 41/2022, **art. 1 alin. (2)** (formă modificată prin OUG 115/2023):

> „Prin Sistemul RO e-Transport sunt monitorizate transporturile rutiere pe teritoriul național ale **bunurilor cu risc fiscal ridicat** și transporturile rutiere **internaționale de bunuri**."

Asimetria e deliberată: **intern → doar risc fiscal ridicat; internațional → toate bunurile.** Se vede și în art. 8 vs. art. 8^1, unde calificativul „cu risc fiscal ridicat" apare sistematic în primul și **dispare complet** în al doilea.

Deci: mașina vândută intern nu se declară, **oricare ar fi prețul** — pragul de 10.000 lei nu se atinge niciodată, pentru că filtrul de risc fiscal se aplică înaintea lui.

### 1.3 Transportul INTERNAȚIONAL: obligația e a dealerului — **[LEGE]**

OUG 41/2022, **art. 8^1** (introdus prin OUG 115/2023, pct. 17):

> „Obligația declarării în Sistemul RO e-Transport a datelor prevăzute la art. 4 alin. (1) lit. a) referitoare la **transportul internațional de bunuri** revine următorilor utilizatori:
> a) destinatarului înscris în declarația vamală de import, respectiv expeditorului înscris în declarația vamală de export […];
> **b) beneficiarului din România, în cazul achizițiilor intracomunitare de bunuri;**
> c) furnizorului din România, în cazul livrărilor intracomunitare de bunuri;
> d) depozitarului […]"

Comparați cu art. 8 alin. (1) lit. b), varianta internă: „beneficiarului din România, în cazul achizițiilor intracomunitare de bunuri **cu risc fiscal ridicat**". În art. 8^1 sintagma lipsește.

**Răspuns la întrebare: obligația e a cumpărătorului român (dealerul), NU a transportatorului.** Transportatorul are alte obligații, distincte (art. 8^2: dispozitiv GPS pornit, transmisie poziție; art. 8^3: prezentarea codului UIT la control).

Confirmat și de Ghidul ANAF 2025, tabelul de abrevieri: „**AIC – Achiziție intracomunitară** → Beneficiarul din România, în cazul achizițiilor intracomunitare de bunuri".

### 1.4 Pragurile de mărime — **[LEGE]**

OPANAF/AVR nr. **1.337/1.268/2024**, art. 1 alin. (4) (a abrogat 2545/6316/2022):

> „Categoriile de vehicule rutiere care fac obiectul monitorizării în Sistemul RO e-Transport sunt cele care au o **masă maximă tehnic admisibilă de minimum 2,5 tone**, **încărcate cu bunuri** cu o masă brută totală mai mare de **500 kg**, *sau* o valoare totală mai mare de **10.000 de lei**, aferente cel puțin unei partide de bunuri care face obiectul transportului."

Trei observații care contează:

- Condițiile de greutate și valoare sunt legate prin **„sau"**, nu „și". O mașină le depășește oricum pe amândouă.
- Textul spune „încărcate cu **bunuri**", fără calificativul de risc fiscal → pragul se aplică și transportului internațional de bunuri obișnuite. Confirmat de Ghidul ANAF 2025 §I.2, care reproduce identic textul pentru toate transporturile monitorizate.
- MMTA de 2,5 t se evaluează **pe ansamblul de vehicule** (cap tractor + platformă), nu pe marfă — deci o platformă auto îl depășește întotdeauna.

Sursă: <https://static.anaf.ro/static/10/Anaf/legislatie/OPANAF_1337_2024.pdf> (MO nr. 597 din 27 iunie 2024).

### 1.5 Mașina adusă pe roți proprii — **[DOCTRINĂ + argument textual], NU text normativ expres**

Aceasta este întrebarea practic decisivă și **legea nu o tranșează explicit**. Nu există niciun articol care să spună „vehiculele autopropulsate nu se declară". Concluzia se construiește din două elemente:

**Argumentul textual [LEGE]:** OPANAF 1337/2024 art. 1 alin. (4) monitorizează vehicule „**încărcate cu bunuri**". O mașină condusă pe roți proprii nu e un vehicul încărcat cu bunuri — este ea însăși vehiculul, iar nimic nu e încărcat. În plus, OUG 41/2022 art. 2 pct. 9 definește „partida de bunuri" prin **același loc de încărcare și de descărcare**; fără încărcare nu există partidă.

**Confirmarea de specialitate [DOCTRINĂ]:** ghidul „Sistemul RO e-Transport în 100 de întrebări și răspunsuri" (ec. Eduard Păun, Contapro, legislație la 1 iulie 2024) tratează exact speța noastră.

> **Î. 73.** „O firma din Romania cumpara din UE 5 autoturisme (AIC). Patru dintre vehicule sunt transportate din Italia in Romania pe o platforma tip trailer, iar una se deplaseaza din Italia in Romania pe propriile roti. Cum se declara datele in Sistem?"
>
> **R.** „Toate operatiunile declarate in Sistemul RO e-Transport au fie un loc de incarcare fie un loc de descarcare in si respectiv dintr-un vehicul de transport […] Prin urmare **bunurile care sunt transportate pe propriile roti nu fac obiectul declararii in Sistem.** Totusi acele autoturisme obiect al AIC si care sunt transportate rutier pe platforme **vor fi declarate in Sistem**, daca se indeplinesc Criteriile de marime pe fiecare partida de bunuri."

Și, pentru cazul intern:

> **Î. 61.** […] patru autoturisme pe platformă, unul pe propriile roți, Pitești → București.
> **R.** „Pentru transportul pe teritoriul national aferent tranzactiilor interne, **nefiind BRFR**, aceste achizitii **nu se declara in Sistem** indiferent daca se deplaseaza pe propriile roti sau nu si indiferent de incadrarea in Criteriile de marime."

> ⚠️ **Atenție la proveniență.** Acest ghid **NU este emis de ANAF** — este material privat, iar autorul însuși scrie în notă: „o serie de aspecte în legislație nu au deloc sau au un răspuns interpretabil; recomandarea mea este să aveți o abordare prudentă." Documentul poartă mențiunea „nu reprezintă consultanță fiscală".

> 🟨 **ÎNTREBARE PENTRU CONTABIL, obligatorie înainte de implementare:** confirmați că o mașină adusă din UE pe plăcuțe de tranzit, condusă, nu necesită cod UIT. Aplicația va afirma acest lucru unui dealer care riscă 20.000–100.000 lei dacă e greșit. Nu construiți încrederea utilizatorului pe doctrină.

### 1.6 Regula reală, pe scurt

| Situație | Se declară? | Cine | Temei |
|---|---|---|---|
| Vânzare internă (dealer → client român), orice preț | **NU** | — | art. 1 alin. (2) + OPANAF 802/2022 (8703 lipsă) |
| Mutare între punctele de lucru, intern | **NU** | — | idem |
| **Achiziție din UE, pe platformă** | **DA** | dealerul (beneficiar) | art. 8^1 lit. b) |
| **Achiziție din UE, pe roți proprii** | **NU** | — | „încărcate cu bunuri" + [DOCTRINĂ] |
| Livrare către client din UE, pe platformă | **DA** | dealerul (furnizor) | art. 8^1 lit. c) |
| Livrare către client din UE, pe roți proprii | **NU** | — | idem [DOCTRINĂ] |
| Import din afara UE (ex. SUA), pe platformă | **DA** | destinatarul din declarația vamală | art. 8^1 lit. a) |

### 1.7 Termenul de obținere a codului UIT și valabilitatea — **[LEGE]**

OUG 41/2022, **art. 11 alin. (1)** (modificat prin OUG 115/2023):

> „Pentru generarea codului UIT, utilizatorii prevăzuți la art. 8 alin. (1) și la art. 8^1 pot declara […] cu **maximum 3 zile calendaristice înainte** de data declarată pentru începerea transportului, dar **până la prezentarea în punctul rutier de trecere a frontierei la intrarea în România** sau la locul de import, respectiv punerea efectivă în mișcare a vehiculului, după caz."

Deci există **o fereastră**, nu un simplu „înainte de plecare": cel mult 3 zile înainte, cel târziu la frontieră.

**Art. 11 alin. (2):**
> „Termenul de valabilitate a codului UIT este de **5 zile calendaristice**, respectiv de **15 zile calendaristice în cazul achizițiilor intracomunitare de bunuri** […], începând cu data declarată pentru începerea transportului. Utilizarea de către operatorul de transport rutier a codului UIT peste termenul de valabilitate a acestuia este interzisă."

Pentru cazul nostru (AIC) → **15 zile**.

**Art. 11 alin. (3):** datele **nu mai pot fi modificate** după prezentarea la frontieră / punerea în mișcare. Excepție (art. 8 alin. (1^1)): identificarea vehiculului se actualizează ori de câte ori se schimbă, înainte de repunerea în mișcare.

### 1.8 Sancțiunile — **[LEGE]**

Fapta relevantă: nedeclararea (art. 13^1 alin. (1) lit. a), prin trimitere la art. 9 alin. (3) pentru transport internațional).

**Amenda** — art. 13^1 alin. (2): **10.000–50.000 lei** persoane fizice / **20.000–100.000 lei persoane juridice**. Un dealer e persoană juridică → **20.000–100.000 lei**.

**Confiscarea, în trepte** — introdusă prin **OUG nr. 129/2024** (MO nr. 1124 din 11 noiembrie 2024, în vigoare 21 noiembrie 2024), în funcție de recidivă în 12 luni de la prima sancționare:

| Contravenție | Amendă (PJ) | Confiscare din contravaloarea bunurilor nedeclarate |
|---|---|---|
| Prima | 20.000–100.000 lei | — |
| A doua (în 12 luni) | 20.000–100.000 lei | **15%** |
| A treia | 20.000–100.000 lei | **50%** |
| A patra și următoarele | 20.000–100.000 lei | **100%** |

**Exonerare** — art. 13^1 alin. (2^1): confiscarea **nu se aplică** dacă fapta e constatată la verificări ulterioare încheierii transportului, iar bunurile au fost înregistrate în documentele justificative și în contabilitate. Ghidul ANAF 2025 precizează că „înregistrat" înseamnă efectiv recepționat pe bază de **NIR** — nu e suficientă factura.

Alte fapte: art. 13^1 alin. (3) — depășirea valabilității UIT, descărcare nepermisă în tranzit: 20.000–100.000 lei PJ; alin. (4) — obligațiile conducătorului auto: 5.000–10.000 lei.

> ⚠️ **Capcană de sursă [MĂSURAT].** Forma consolidată de pe `legislatie.just.ro/Public/DetaliiDocument/284400` **nu include OUG 129/2024** (`grep "nr. 129"` → 0 rezultate) și afișează încă vechiul text „precum și confiscarea contravalorii bunurilor nedeclarate" la prima faptă. Sursa corectă pentru sancțiuni este Ghidul ANAF 2025 (nota de subsol 11) + OUG 129/2024. Nu citați just.ro pentru acest articol.

---

## 2. Ce spune azi aplicația, confruntat cu legea

Am verificat fiecare afirmație afișată utilizatorului. **Rezultatul e mai bun decât sugerează comentariul din `launchScope.ts`.**

### 2.1 `src/components/sales/EtransportCard.tsx` — textele sunt corecte

| Linie | Afirmație | Verdict |
|---|---|---|
| 133 | „Vânzarea internă a unei mașini nu se declară în e-Transport." | ✅ **corect** — §1.2 |
| 135-136 | „Autoturismele (cod NC 8703) nu figurează pe lista […] OPANAF 802/2022, indiferent de valoarea vânzării." | ✅ **corect** — §1.1 |
| 139-141 | „Obligația apare la transportul internațional, care se declară indiferent de categoria de risc […] obligația e a ta, ca beneficiar al achiziției intracomunitare" | ✅ **corect** — §1.3 |
| 146-149 | Platformă → se declară; roți proprii → nu se declară | ✅ **corect ca fond**, dar e [DOCTRINĂ] prezentată ca certitudine — §1.5 |
| 149-150 | „Nedeclararea costă 20.000–100.000 lei, iar la repetare se confiscă 15%, apoi 50% din valoarea bunurilor." | ⚠️ **corect dar incomplet** — lipsește treapta de 100% (a 4-a faptă) și exonerarea prin NIR |
| 141-142 | „codul UIT trebuie obținut înainte de plecarea transportului" | ⚠️ **imprecis** — e o fereastră: max 3 zile înainte, cel târziu la frontieră (§1.7). Formularea sugerează un termen mai strict decât cel real |
| 146 | „camion de minimum 2,5 t" | ⚠️ **imprecis** — 2,5 t e MMTA a **ansamblului** (cap tractor + platformă), nu a camionului luat singur (§1.4) |

**Nicio afirmație falsă.** Corecturile propuse:

- L141-142 → „Codul UIT se obține cu cel mult 3 zile înainte de data declarată a transportului și cel mai târziu la intrarea în țară. Este valabil 15 zile la achiziție intracomunitară."
- L149-150 → „Nedeclararea costă 20.000–100.000 lei. La a doua abatere în 12 luni se confiscă 15% din valoarea bunurilor, la a treia 50%, de la a patra 100%. Confiscarea nu se aplică dacă mașina era deja recepționată pe NIR și înregistrată în contabilitate."
- L146 → „camion cu platformă (ansamblul depășește 2,5 t)"

### 2.2 `src/pages/settings/sections/IntegrationsSection.tsx` — omisiune importantă

| Linie | Problemă |
|---|---|
| 23-25 | ✅ corect |
| 28-29 | 🟥 **Omite distincția platformă / roți proprii.** Spune doar „Obligația apare la transportul internațional — de exemplu la aducerea unei mașini din alt stat UE, unde ai nevoie de cod UIT înainte de plecarea transportului." Un dealer care citește doar acest ecran va crede că **orice** mașină adusă din UE cere UIT. Este exact contrariul cazului majoritar (roți proprii). |
| 29 | ⚠️ „înainte de plecarea transportului" — aceeași imprecizie ca mai sus |

Este singurul text din aplicație care poate **induce în eroare prin omisiune**. Cardul din vânzare are distincția; ecranul de setări, nu.

### 2.3 `src/hooks/useEtransport.ts` — codurile de operațiune sunt greșite

**[MĂSURAT]** `TIP_OPERATIUNE_OPTIONS` (`useEtransport.ts:39-44`) față de codurile reale ANAF (documentația UPLOAD, câmpul `tip_op`):

| Valoare | Eticheta aplicației | Semnificația reală ANAF | Verdict |
|---|---|---|---|
| `10` | „Intracomunitar" | **AIC** — Achiziție intracomunitară | ⚠️ etichetă ambiguă (nu distinge achiziția de livrare), cod corect |
| `20` | „Intern" | **LIC** — Livrare intracomunitară | 🟥 **GREȘIT** |
| `30` | „Import" | **TTN** — Transport pe teritoriul național | 🟥 **GREȘIT** |
| `40` | „Export" | **IMP** — Import | 🟥 **GREȘIT** |
| — | lipsește | `50`=EXP, `12`=LHI, `14`=SCI, `22`=LHE, `24`=SCE, `60`=DIN, `70`=DIE | 🟥 incomplet |

Consecință directă: `EtransportCard.tsx:48` are `tip_operatiune: '20'` ca implicit, crezând că înseamnă „Intern". ANAF ar citi **livrare intracomunitară**. O declarație trimisă cu valorile implicite ar descrie o operațiune complet diferită de cea reală.

`SCOP_OPERATIUNE_OPTIONS` (`useEtransport.ts:29-37`) folosește `101`/`201`/…/`701`. Codurile de scop reale sunt pe 6 cifre (`100101` = Comercializare, `100201` = Producție etc.) și **lista validă depinde de tipul de operațiune ales** — Ghidul ANAF 2025 §II: „Aplicația informatică va deschide o listă ale cărei elemente sunt diferite în funcție de «Tipul de operațiune»". Aplicația prezintă o listă fixă. 🟥 **greșit**.

`EtransportCard.tsx:49` are `cod_nc: '8703'` — **4 cifre**. ANAF cere cod tarifar **NC8** (8 cifre, ex. `87032190`). 🟥 **ar fi respins**.

`EtransportCard.tsx:45` are `greutate_bruta: 1500` hardcodat — o valoare inventată, nu greutatea mașinii declarate.

---

## 3. Protocolul tehnic ANAF, confruntat cu codul

Sursă: „Serviciile Etransport", MF, <https://mfinante.gov.ro/static/10/eTransport/etransport_10032023.pdf> — descărcat și citit integral.

### 3.1 Profilurile de autentificare

Două profiluri, ca la e-Factura:

| Profil | Host | Auth |
|---|---|---|
| Certificat digital | `webserviceapl.anaf.ro` | **mTLS** — certificat de client în handshake |
| OAuth2 | `api.anaf.ro` | `Authorization: Bearer <token>` |

✅ Aplicația folosește corect `api.anaf.ro` cu Bearer (`etransport-proxy/index.ts:4,12`), iar comentariul din cod care explică de ce (liniile 5-11) este exact.

### 3.2 Endpointurile reale vs. cele apelate

```
UPLOAD v1 : POST https://api.anaf.ro/{prod|test}/ETRANSPORT/ws/v1/upload/{standard}/{cif}
UPLOAD v2 : POST https://api.anaf.ro/{prod|test}/ETRANSPORT/ws/v1/upload/{standard}/{cif}/{versiune}
STARE     : GET  https://api.anaf.ro/{prod|test}/ETRANSPORT/ws/v1/stareMesaj/{id_incarcare}
LISTA     : GET  https://api.anaf.ro/{prod|test}/ETRANSPORT/ws/v1/lista/{zile}/{cif}

standard = "ETRANSP"   (șir fix; NU „ETRANSPORT")
versiune = 1 sau 2
zile     = 1..60
```

**[MĂSURAT] Trei defecte, două dintre ele duplicate în `anaf-proxy`:**

| # | Loc | Cod actual | Corect |
|---|---|---|---|
| 1 | `etransport-proxy/index.ts:327` și `anaf-proxy/index.ts:544` | `` `${base}/upload/ETRANSPORT/${cui}` `` | `` `${base}/upload/ETRANSP/${cui}/2` `` |
| 2 | `etransport-proxy/index.ts:398` și `anaf-proxy/index.ts:567` | `` `${base}/stareMesaj?id_incarcare=${id}` `` | `` `${base}/stareMesaj/${id}` `` — parametru de **cale**, nu query |
| 3 | `etransport-proxy/index.ts:449` și `anaf-proxy/index.ts:586` | `` `${base}/lista/${days}/${cui}` `` | ✅ **corect** |

Defectul #1: valoarea `standard` este `ETRANSP`, nu `ETRANSPORT`. Aplicația a confundat-o cu segmentul de produs din calea de bază, care chiar e `ETRANSPORT`. În plus, XML-ul e declarat `:v2` dar se postează pe endpointul v1 (fără segmentul `{versiune}`).

### 3.3 Structura XML

Structura reală (documentația tehnică ANAF, schema v2): rădăcină `eTransport` cu atributele `codDeclarant` și `refDeclarant`; declarația poartă `codTipOperatiune` și `codScopOperatiune`; secțiunile sunt `bunuriTransportate` (cu `nrCrt`, `codTarifar`, `denumireMarfa`, `cantitate`, `codUnitateMasura`, `greutateNeta`, `greutateBruta`, `valoareLeiFaraTva`), `partenerComercial` (`codTara`, `cod`, `denumire`), `dateTransport`, `locStartTraseuRutier` / `locFinalTraseuRutier` (cu tipuri de locație `PTF` / `ADR` / `BV`), `documenteTransport`.

**[MĂSURAT]** XML-ul generat de `buildEtransportXml` (`etransport-proxy/index.ts:169-202`) **nu se potrivește pe niciun element**:

| Aplicația generează | ANAF așteaptă |
|---|---|
| `<decl codOperatiune=…>` | atribut `codTipOperatiune` |
| `scopOperatiune=…` | `codScopOperatiune` |
| `<notifTraseu>`, `<vehiculRutier nr=…>` | `dateTransport` |
| `<locStartTraseu>` / `<locFinalTraseu>` | `locStartTraseuRutier` / `locFinalTraseuRutier`, cu tip de locație (`PTF`/`ADR`/`BV`) — **absent complet** |
| `<parteneri><furnizor cif="" …>` | `partenerComercial` cu `codTara` / `cod` / `denumire` |
| `<bun codNC=… unitateMasura="BUC" valoare=…>` | `codTarifar` (NC8), `codUnitateMasura` (nomenclator UE), `valoareLeiFaraTva` |
| — | `codDeclarant` — **lipsește cu totul** |

Plus trei probleme de conținut:

- `index.ts:172` — `greutateNeta = greutateBruta * 0.85`. Coeficient inventat.
- `index.ts:194` — `<furnizor cif="" …>`: CIF gol, hardcodat.
- `index.ts:322` — `valoare: sale.sale_price`. ANAF cere **lei, fără TVA**. Moneda lui `sales.sale_price` este RON-vs-euro nerezolvată (vezi `project_price_model_2026_07_27`), deci valoarea ar fi și greșită ca ordin de mărime.

**Verdict §3: auditul anterior avea dreptate, dar subestima.** Trimiterea ar eșua înainte de validarea XML — pe URL. Chiar dacă URL-ul s-ar repara, XML-ul ar fi respins la schemă. `buildEtransportXml` **trebuie rescris de la zero**, nu corectat.

### 3.4 Răspunsul ANAF și obținerea UIT-ului

La UPLOAD, ANAF întoarce atributul `index_incarcare`. UIT-ul se obține apoi din `stareMesaj/{index_incarcare}` sau din `lista/{zile}/{cif}`.

Structura din `lista` (documentație): `tip` (NOT/COR/DEL/CON/MVH), `stare` (`OK` / `ERR`), `uit`, `cod_decl`, `ref_decl`, `id_incarcare`, `data_creare`, `tip_op`, `data_transp`, `pc_tara`/`pc_cod`/`pc_den` (partener comercial), `tr_tara`/`tr_cod`/`tr_den` (organizator transport), `nr_veh`, `nr_rem1`, `nr_rem2`, `nr_linii`, `gr_tot_neta`, `gr_tot_bruta`, `val_tot`, `mesaje` (`[{tip: "ERR"|"WARN"|"INFO", mesaj: "…"}]`).

**[MĂSURAT]** `etransport-proxy/index.ts:352` citește erorile din `anafResponse.Errors[].errorMessage` — forma de la **e-Factura**. e-Transport le întoarce în `mesaje[].mesaj`, filtrate pe `tip === 'ERR'`. Deci erorile ANAF **nu ar fi afișate niciodată** utilizatorului; declarația ar rămâne blocată în „sent" fără explicație.

De asemenea, `index.ts:411` verifică `anafResponse.stare === 'nok'`; valorile documentate sunt `OK` / `ERR`.

---

## 4. Starea reală a datelor — **[MĂSURAT]**

Interogări `SELECT` pe proiectul `rlimecnytanppzmgbtlp`, 28 iulie 2026.

**Declarații e-Transport: ZERO.** Bănuiala se confirmă.

```
total_sales = 21
etransport_status ≠ 'not_required'  → 0
etransport_data IS NOT NULL          → 0
etransport_uit IS NOT NULL           → 0
etransport_upload_id IS NOT NULL     → 0
etransport_sent_at IS NOT NULL       → 0
```

Nicio linie de cod din calea de transmisie nu a fost executată vreodată contra ANAF. Nu există date de migrat și nicio compatibilitate de păstrat — **rescrierea e liberă**.

**Date de achiziție deja existente pe `cars`** (98 mașini nevândute/nešterse):

| Coloană | Tip | Completate | Utilitate pentru e-Transport |
|---|---|---|---|
| `nc8_code` | `text` | **4 / 98** | cod tarifar NC8 — exact ce cere ANAF |
| `net_weight_kg` | `integer` | 30 / 98 | greutate netă |
| `country_of_origin` | `text` | 48 / 98 | țara partenerului |
| `supplier` | `text` | 47 / 98 | denumire partener — **text liber, fără CIF/VAT** |
| `transport_mode` | `text` | 4 / 98 | mod de transport |
| `invoice_number`, `invoice_date` | `text`,`date` | 46 / 98 | document de transport |
| `price_ron` | `numeric` | — | valoarea în lei (preț de **achiziție**) |
| `registered_in_romania` | `boolean` | 91 = `false` | semnal de import |
| `delivery_conditions`, `transaction_nature` | `text` | — | din modulul Intrastat |

Coloanele vin din modulul Intrastat și **acoperă majoritatea câmpurilor ANAF**. Ce lipsește: greutate **brută**, codul de TVA al furnizorului UE, modul concret al transportului (platformă / roți proprii), datele platformei, traseul.

Nu există tabele `suppliers`, `purchases`, `car_acquisitions`. Singura rudă e `intrastat_reports` (`flow`, `report_month`, `snapshot_data jsonb`) — raport, nu registru de achiziții.

---

## 5. Specificația modulului corect

### 5.1 Principiul de bază

**Mută modulul de pe `sales` pe `cars`.** Declarația aparține momentului în care mașina **intră** în stoc, nu celui în care iese. Ancora e mașina achiziționată intracomunitar, nu vânzarea.

Corolar: coloanele `sales.etransport_*` (6 bucăți, adăugate în `20260316140000_add_etransport_fields.sql`) devin moarte. Nu le ștergeți în aceeași migrare — sunt referite de 4 funcții SQL de blocare la ștergere (`cancel_signed_contract_impact`, `delete_contract_cascade` ș.a., vezi `20260611120200_db_functions_new_type_slugs.sql:399`). Vezi §5.6.

### 5.2 Poarta de decizie — cea mai importantă parte a interfeței

Înainte de orice formular, un **triaj în 3 întrebări** care spune dealerului dacă are sau nu obligație. Majoritatea răspunsurilor vor fi „nu ai nevoie de UIT", și asta e util în sine.

```
1. De unde vine mașina?
   ├─ Din România ─────────────────→ NU se declară. (autoturismele nu sunt BRFR)
   ├─ Din UE ──────────────────────→ ⬇ AIC
   └─ Din afara UE ────────────────→ IMP; declară destinatarul din declarația vamală.
                                      Verifică cine e pe declarație — de regulă comisionarul vamal.

2. Cum ajunge în țară?
   ├─ Pe roți proprii (tranzit) ───→ NU se declară.  ⚠ interpretare, vezi nota
   └─ Pe platformă / trailer ──────→ ⬇

3. Ansamblul de vehicule depășește 2,5 t MMTA?
   ├─ Nu ──────────────────────────→ NU se declară. (practic nu se întâmplă)
   └─ Da ──────────────────────────→ 🟥 TREBUIE cod UIT. Tu ești obligat, ca beneficiar.
                                      Cel târziu la intrarea în țară. Valabil 15 zile.
```

Fiecare frunză „NU se declară" afișează temeiul (articolul), ca dealerul să-l poată arăta la control. Frunza „roți proprii" marchează explicit că e o interpretare și recomandă confirmarea cu contabilul.

### 5.3 Migrări de bază de date

**Migrarea 1 — modul de transport pe mașină** (necesară pentru triaj):

```sql
ALTER TABLE public.cars
  ADD COLUMN IF NOT EXISTS acquisition_type text
    CHECK (acquisition_type IN ('intern','intracomunitar','import')),
  ADD COLUMN IF NOT EXISTS arrival_mode text
    CHECK (arrival_mode IN ('roti_proprii','platforma')),
  ADD COLUMN IF NOT EXISTS gross_weight_kg integer
    CHECK (gross_weight_kg IS NULL OR gross_weight_kg > 0),
  ADD COLUMN IF NOT EXISTS supplier_vat_id text,   -- ex. IT01234567890
  ADD COLUMN IF NOT EXISTS supplier_country text;  -- ISO 3166-1 alpha-2
```

`supplier` rămâne text liber pentru denumire; `supplier_vat_id` + `supplier_country` sunt câmpurile pe care ANAF le cere pentru `partenerComercial`. `country_of_origin` există deja, dar e „țara de origine a mașinii", care nu coincide cu țara furnizorului — de aceea o coloană separată.

**Migrarea 2 — declarațiile, tabelă proprie:**

```sql
CREATE TABLE public.etransport_declarations (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id     uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  car_id            uuid NOT NULL REFERENCES public.cars(id) ON DELETE RESTRICT,
  created_by        uuid NOT NULL REFERENCES public.profiles(id),

  -- operațiune
  cod_tip_operatiune   text NOT NULL
    CHECK (cod_tip_operatiune IN ('10','12','14','20','22','24','30','40','50','60','70')),
  cod_scop_operatiune  text NOT NULL,
  ref_declarant        text,                    -- max 50 car., cheia noastră internă

  -- transport
  data_transport       date NOT NULL,
  nr_vehicul           text NOT NULL,
  nr_remorca_1         text,
  nr_remorca_2         text,
  transportator_tara   text NOT NULL DEFAULT 'RO',
  transportator_cod    text,
  transportator_nume   text NOT NULL,

  -- partener
  partener_tara        text NOT NULL,
  partener_cod         text,
  partener_nume        text NOT NULL,

  -- traseu
  loc_start_tip        text NOT NULL CHECK (loc_start_tip IN ('PTF','ADR','BV')),
  loc_start_detalii    jsonb NOT NULL DEFAULT '{}'::jsonb,
  loc_final_tip        text NOT NULL CHECK (loc_final_tip IN ('PTF','ADR','BV')),
  loc_final_detalii    jsonb NOT NULL DEFAULT '{}'::jsonb,

  -- bunul (o mașină = o linie; jsonb pentru partide multiple ulterior)
  bunuri               jsonb NOT NULL,

  -- ciclu de viață ANAF
  status               text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','sent','confirmed','error','expired')),
  uit                  text,
  index_incarcare      text,
  anaf_messages        jsonb,
  sent_at              timestamptz,
  uit_valid_until      date,                    -- data_transport + 15 zile la AIC, + 5 în rest

  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uit_required_when_confirmed
    CHECK (status <> 'confirmed' OR uit IS NOT NULL)
);

CREATE INDEX idx_etd_dealership_car ON public.etransport_declarations(dealership_id, car_id);
CREATE INDEX idx_etd_status ON public.etransport_declarations(dealership_id, status)
  WHERE status IN ('draft','sent');
```

RLS: aceleași politici ca restul tabelelor de tenant — gate pe `dealership_id` prin helperul SECURITY DEFINER existent (INV-54). Fără politică pentru `anon`.

**Migrarea 3 — nomenclatoare** (`cod_scop_operatiune` depinde de `cod_tip_operatiune`; lista trebuie să fie date, nu cod, exact ca să nu repetăm greșeala listelor scrise de mână — vezi `feedback_hand_written_field_lists_drift`):

```sql
CREATE TABLE public.etransport_scop_operatiune (
  cod_tip_operatiune text NOT NULL,
  cod_scop           text NOT NULL,
  denumire           text NOT NULL,
  PRIMARY KEY (cod_tip_operatiune, cod_scop)
);
```
Se populează din documentația ANAF. Citit public (nomenclator), scris doar `service_role`.

### 5.4 Unde intră în interfață

- **Filă nouă pe pagina mașinii** (`CarDetailPage`), „e-Transport", vizibilă **doar** când `acquisition_type = 'intracomunitar'` sau `'import'`. Pentru mașinile interne fila nu apare deloc — nimic de declarat, niciun avertisment de citit.
- **Triajul din §5.2** e primul lucru din filă. Dacă răspunsul e „nu se declară", fila afișează motivul + temeiul și **nu oferă formular**.
- **Câmpurile `acquisition_type` și `arrival_mode`** intră în formularul de mașină, în fila „Achiziție" (lângă `supplier`, `invoice_number`, `price_ron`), nu într-un ecran separat.
- **Alertă de termen**: mașinile cu `acquisition_type='intracomunitar'`, `arrival_mode='platforma'` și fără declarație confirmată apar în dashboard ca sarcină, cu data-limită = data estimată a intrării în țară. Aceasta e valoarea reală a modulului — nu formularul, ci faptul că nu uiți.
- **Setări → Integrări**: cardul își păstrează textul, dar câștigă distincția platformă/roți proprii (§2.2) și trimite către fila mașinii, nu a vânzării.

### 5.5 Ce trebuie rescris în backend

1. `buildEtransportXml` — **de la zero**, contra schemei v2 reale (§3.3). Nu de corectat.
2. URL-urile — `ETRANSP`, segment `{versiune}=2`, `stareMesaj/{id}` ca parametru de cale. În **ambele** funcții: `etransport-proxy` și `anaf-proxy`. Duplicarea e semnalată în comentariul din `etransport-proxy/index.ts:51-53`; ori se elimină duplicatul, ori se repară amândouă simultan.
3. Parsarea răspunsului — `mesaje[].mesaj` filtrat pe `tip==='ERR'`, nu `Errors[].errorMessage`; stări `OK`/`ERR`, nu `nok`.
4. `valoareLeiFaraTva` — din `cars.price_ron`, cu conversie explicită prin registrul de monedă (`src/lib/money/currencyRegistry.ts`), **niciodată** din `sales.sale_price` cât timp moneda aceluia e nerezolvată.
5. `codDeclarant` = CUI-ul dealerului, `refDeclarant` = `etransport_declarations.id` (≤ 50 caractere — un UUID are 36, intră).
6. Validare **înainte** de trimitere: `nc8_code` exact 8 cifre, `gross_weight_kg` prezent, `supplier_vat_id` prezent, traseu complet. Un panou „date lipsă" cu legături către câmpurile de completat, în locul unei erori ANAF opace.

### 5.6 Ordinea de execuție propusă

| # | Pas | Verificare |
|---|---|---|
| 1 | Corectarea textelor din §2.1 și §2.2 | independentă de tot restul; se poate face acum, cu modulul stins |
| 2 | Migrarea 1 (coloane `cars`) + câmpurile în formularul de mașină | `npm run typecheck`, verificare în browser |
| 3 | Triajul din §5.2, ca ecran pur de decizie, fără trimitere | testabil complet fără ANAF |
| 4 | Migrarea 2 + 3, tabela de declarații + nomenclatoare | RLS dovedită prin impersonare, ca la SPV |
| 5 | `buildEtransportXml` v2 + validarea locală | teste pe exemplele XML din documentația ANAF |
| 6 | URL-uri + parsare răspuns, în ambele funcții | contra mediului **TEST** ANAF, cu certificat real |
| 7 | Alerte de termen + `ETRANSPORT_ACTIV = true` | numai după ce pasul 6 a produs un UIT real |
| 8 | Scoaterea `sales.etransport_*` | migrare separată, după actualizarea celor 4 funcții SQL care le citesc |

Pașii 1–5 nu au nevoie de acces ANAF. Pasul 6 e singurul blocat de certificat.

---

## 6. Ce rămâne nelămurit

1. 🟨 **Roți proprii** — [DOCTRINĂ], nu text de lege. **De confirmat cu contabilul înainte de pasul 3.** Este afirmația pe care se sprijină întreg triajul.
2. 🟨 **Import din afara UE** — art. 8^1 lit. a) pune obligația pe „destinatarul înscris în declarația vamală de import". Dacă dealerul folosește comisionar vamal, obligația poate fi a acestuia. Aplicația nu poate ști din date cine e pe declarație; triajul trebuie să întrebe, nu să presupună.
3. 🟨 **Codurile de scop pe tip de operațiune** — nu am putut descărca XSD-ul/XLS-ul de structură (`mfinante.gov.ro` blocat din acest mediu, `HTTP 000` pe toate căile). Lista pentru migrarea 3 trebuie extrasă manual din <https://etransport.mfinante.gov.ro/informatii-tehnice> înainte de pasul 4. **Nu o scrieți din memorie** — vezi `feedback_hand_written_field_lists_drift`.
4. 🟨 **Livrarea intracomunitară** (dealer român → client UE, art. 8^1 lit. c) este simetrică achiziției și tot dealerului îi revine. Specificația de față acoperă doar achiziția, conform temei. Modelul de date (`cod_tip_operatiune` acceptă `20`=LIC) o permite fără migrare suplimentară.

---

## Surse

**Legislație**
- OUG 41/2022 consolidată — <https://legislatie.just.ro/Public/DetaliiDocument/284400> ⚠️ nu include OUG 129/2024
- OUG 115/2023 — modificările, prezentare ANAF DGRFP Brașov: <https://static.anaf.ro/static/10/Brasov/Brasov/oug_115_transport.pdf>
- OUG 43/2024 — <https://static.anaf.ro/static/10/Brasov/Brasov/etransport.pdf>
- OUG 129/2024 — MO nr. 1124/11.11.2024, confiscarea în trepte
- OPANAF 802/2022 — <https://static.anaf.ro/static/10/Anaf/legislatie/OPANAF_802_2022.pdf>
- OPANAF/AVR 1337/1268/2024 — <https://static.anaf.ro/static/10/Anaf/legislatie/OPANAF_1337_2024.pdf>

**Ghiduri și documentație tehnică**
- Ghid ANAF RO e-Transport 2025 — <https://static.anaf.ro/static/10/Anaf/AsistentaContribuabili_r/Ghid_RO_e_Transport_2025.pdf>
- Serviciile Etransport (API) — <https://mfinante.gov.ro/static/10/eTransport/etransport_10032023.pdf>
- Informații tehnice (XSD, Schematron) — <https://etransport.mfinante.gov.ro/informatii-tehnice> ⚠️ inaccesibil din acest mediu
- „RO e-Transport în 100 de întrebări și răspunsuri", ec. Eduard Păun — <https://www.lemontax.ro/wp-content/uploads/Ghid-RO-e-Transport.pdf> ⚠️ **material privat, nu ANAF**
