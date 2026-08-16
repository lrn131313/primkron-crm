# Alerte ITP / RCA — un rând, o treabă, un buton

**Data:** 16 august 2026
**Stare:** design aprobat de owner; revizuit adversarial pe 16 aug 2026 (verificator de fapte + critic de arhitectură), patru lucruri blocante găsite și rezolvate. Gata de plan.

## Ce face modulul, într-o frază

**Îți spune că unei mașini îi expiră ITP-ul sau RCA-ul** — fie că e în stocul
tău, fie că e deja la client. Atât.

Nu programează ITP-uri, nu sună clienți, nu ține costuri, nu trimite
notificări. Acelea sunt alte module sau alte rubrici care există deja.

## De ce se face

Owner-ul a dat două motive, pe 16 aug 2026:

1. **Mașina din stoc** — să știm că îi expiră actele, ca să putem spune
   cumpărătorului sau să ne ocupăm noi înainte de predare.
2. **Mașina vândută** — să ne anunțe când se apropie expirarea, ca să-l
   înștiințăm pe client. *„Noi nu avem de unde ști dacă clientul își face ITP
   în altă parte, dar putem să încercăm să-l înștiințăm just to be kind."*

Cerința de formă, tot a lui: **totul într-un loc, sub o logică clară și
ușoară.**

---

## Ce e stricat azi (măsurat pe cod și pe baza vie, 16 aug 2026)

### 1. Praguri de culoare care nu se potrivesc

| unde | „atenție" | „critic" |
|---|---|---|
| `ItpRcaBadge.tsx:21-22` | ≤ 60 zile (galben) | ≤ 30 zile (**roșu**) |
| `AlertsItpRcaCard.tsx:44-45` | ≤ 30 zile | ≤ 7 zile (**portocaliu**) |
| `run-automations/index.ts:478,518` (mort) | — | 30 ITP / **14** RCA |

Separat de culori, **30 de zile** e și hotarul până unde lista aduce mașini
(`useAlertsPaginated.ts:93,95,108`) — un filtru, nu un prag de severitate.

### 2. Patru ceasuri — și se vede pe o mașină reală

**VW Tiguan R-Line, `itp_expiry_date = 2026-08-16`, adică azi.** Trei ecrane,
trei verdicte: eticheta zice **roșu „ITP 0z"**, cardul de pe tablou zice
**portocaliu**, cardul KPI îl numără drept **expirat**.

| loc | ce ceas |
|---|---|
| `useAlertsPaginated.ts:66-70` (`buildDateCutoff`) | `toISOString()` → **Greenwich** |
| `AlertsKpiCards.tsx:18-19` | `toISOString()` → **Greenwich** |
| `ItpRcaBadge.tsx:19` | `new Date()` → fusul **browserului** |
| `AlertsItpRcaCard.tsx:40-42,65-66` | fusul browserului — singurul consecvent cu sine |
| `CarsIndex.tsx:163-174` | `new Date('2026-08-16')` = miezul nopții **Greenwich**, comparat cu ora browserului |

Urmări măsurate:

- **Noaptea, lista e cu o zi în urmă față de etichetă.** La 01:00 ora
  României, hotarul dă ziua+29, dar eticheta colorează deja ziua+30.
- **În Stoc, filtrul „ITP expirat" își schimbă răspunsul la ora 3
  dimineața.** Până la 03:00 mașina care expiră azi e „expiră în 30 de zile";
  după 03:00 e „expirată".
- **„ITP Expirate" numără cu `<= azi`**, deci bagă mașina care expiră azi.
  Măsurat: `<= azi` dă 5, `< azi` dă 4. Diferența e chiar Tiguanul.
- 🟥 **Cele două defecte se ascund unul pe altul noaptea.** Între 00:00 și
  03:00, `toISOString()` dă ziua de ieri, deci `<= ieri` sare peste mașina de
  azi — se poartă corect, din întâmplare. Cine probează la 1 noaptea nu vede
  nimic.

🟥 **Și cel mai urât, care nu ține de fus:** hotarul de 30 de zile e memoizat
cu dependența `[filters.documentType]` (`useAlertsPaginated.ts:110`) — deci se
socotește **o singură dată, la deschiderea paginii**. O filă lăsată deschisă
trei zile continuă să întrebe baza cu hotarul de acum trei zile. Și fiindcă
hotarul face parte din cheia de cache, nici măcar reîmprospătarea nu-l
schimbă. Asta e cauza reală a nepotrivirilor, mai mult decât Greenwich-ul.

### 3. 🟥 Cardul de pe tabloul de bord NU arată mașinile vândute

`AlertsItpRcaCard.tsx:76` — `.neq('status', 'sold')`.

Cel mai grav din listă: **desființează motivul #2 al owner-ului**. O versiune
anterioară a acestui spec făcea din acel card toată înștiințarea, fără să știe
că el nu arată niciodată o mașină la client.

Cardul mai are două neconcordanțe cu lista de sub el: un **hotar de jos la 6
luni** (`:63-66,79`), deci sare peste ce a expirat demult (azi vede 15, pagina
vede 17); și **numără documente, nu mașini** (`:94-101`), pe când pagina
numără mașini. Două unități sub același nume.

### 4. Sortarea îngroapă exact ce contează

Lista se sortează după `itp_expiry_date`, cu goalele la coadă
(`useAlertsPaginated.ts:125`). Rezultatul real de azi:

| poz | mașină | de ce e în listă | zile |
|---|---|---|---|
| 7 | Mercedes Clasa C (**vândut**) | RCA expirat | −196 |
| 16 | Tesla Model S | RCA expirat | −23 |
| **17 (ultimul)** | **Cupra Formentor (vândut)** | **RCA expiră** | **+4** |

Cupra vândută, cu RCA-ul expirând peste 4 zile — **fix motivul #2** — e
ultimul rând, fiindcă n-are dată de ITP. La 17 rânduri se vede. La 400, cu
pagini de 20, nu se vede niciodată.

### 5. Un rând = o mașină, dar poartă până la două fapte

`AlertsList.tsx:293-294` are două coloane pe același rând, „ITP Expiră" și
„RCA Expiră". Azi: **17 rânduri, 18 alerte** — un Audi A4 are ITP **și** RCA
pe 2026-03-15.

De ce contează, cu un caz real: **Mercedes Clasa C** e în listă **doar** din
cauza RCA-ului expirat pe 2026-02-01. ITP-ul lui e 2027-02-01, perfect
valabil. Vezi D2 pentru ce se rupe.

### 6. `sold_pending` cade între scaune

Filtrul „În stoc" listează pe litere `['available','reserved','in_transit',
'in_compliance']` (`useAlertsPaginated.ts:87`). **`sold_pending`** — contract
semnat, mașina încă la tine — nu e nici acolo, nici la „Vândută". Azi: 2
mașini. Și `AlertsList.tsx:41-67` n-are etichetă pentru ea, deci fallback-ul o
arată **„Disponibil", verde**: o mașină cu contract semnat scrie pe ecran că e
liberă.

### 7. „Rezervat" arată un client, dar mașina e tot a ta

`reserve_car()` scrie `sold_to` la rezervare. Azi: **3 mașini `Rezervat` au un
nume**, și **1 mașină `Disponibil` are un nume rămas agățat**.

### 8. Alte minciuni mici de pe ecran

- **Căutarea** promite „…, client" (`AlertsFilters.tsx:84,194`) dar caută doar
  în `make, model, stock_number, vin` (`useAlertsPaginated.ts:124`). Cauți
  „Lorena" → zero.
- **Numărătoarea de sub tabel** scrie câte rânduri s-au încărcat, nu câte
  există (`AlertsList.tsx:430` folosește `cars.length`, deși hook-ul întoarce
  `totalCount`).
- **Cardurile KPI nu primesc filtrele.** Cauți „Tiguan" → tabelul scade,
  cardul rămâne pe loc.
- **Paginare dublă:** serverul dă 25, `AlertsList.tsx:39` taie iar la 20.

---

## Designul

### D1 — Un rând = o alertă. Un buton. Un ceas.

Trei hotărâri care se sprijină una pe alta.

#### Rândul devine ALERTA, nu mașina

Azi lista arată *mașini care au o problemă*. Corect e o listă de *probleme*.
Ca la lista de cumpărături: scrii „pâine" și „lapte" pe două rânduri, nu
„Profi" pe un rând și bifezi jumătate din el.

Coloanele devin:

```
MAȘINĂ        DOCUMENT   EXPIRĂ        STARE       CLIENT     STATUS     ACȚIUNI
Audi A4       ITP        15 mar 2026   Expirat     —          Disponibil   ✏️ ✕
Audi A4       RCA        15 mar 2026   Expirat     —          Disponibil   ✏️ ✕
Cupra VZ5     RCA        20 aug 2026   4 zile      Daniel C.  Vândut       ✏️ ✕
```

Dispar coloanele duble „ITP Expiră"/„RCA Expiră" și coloana-amestec „ITP/RCA".

**De ce e obligatoriu, nu doar mai frumos.** Mercedes Clasa C e în listă doar
pentru RCA (expirat feb 2026); ITP-ul lui e feb 2027. Cu un X pe rând:

- dacă X-ul închide **ambele** fapte, scrie și o închidere pentru ITP-ul din
  2027 — **o alertă stinsă înainte să se aprindă**, fără nicio urmă în
  interfață. În ianuarie 2027 pur și simplu nu apare.
- dacă X-ul închide doar faptul care a adus rândul, rândul dispare cu tot cu
  jumătatea pe care n-a văzut-o nimeni.

Ambele pierd informație. **Nu există a treia variantă cât timp rândul e
mașina.**

Bonus: sortarea după `data_expirare` devine posibilă (repară problema 4), iar
numărul din card devine numărul de rânduri — o singură unitate de măsură.

#### Un singur prag: 30 de zile

| stare | când | culoare |
|---|---|---|
| **Expirat** | a trecut data | roșu |
| **Expiră curând** | ≤ 30 de zile | galben |
| **În regulă** | peste 30 de zile | nu apare în listă |

**Același prag pentru ITP și RCA** (hotărât de owner). E deja hotarul listei,
pragul din funcția de notificare din bază, și unul din cele două praguri ale
etichetei. Se renunță la banda galbenă de 60 de zile de pe etichetă.

#### 🟥 Un ceas, în BAZĂ, pe ora României

Socoteala **nu** se face în browser. Nici pe `toISOString()` (Greenwich), nici
pe „ora locală" — care e fusul laptopului, nu al dealerului. Un patron plecat
în Spania, un laptop pe UTC, un VPN — toate dau altă zi.

**O zi de expirare e o zi din calendarul românesc.** Deci vederea din bază
calculează cu `(now() at time zone 'Europe/Bucharest')::date` și expune gata
făcute `zile_ramase` și `stare`. Browserul doar desenează.

⚠️ Nu se poate `ALTER VIEW … SET timezone` (merge doar pe funcții) — se scrie
explicit în corpul vederii, ca în `generate_contract_number`.

⚠️ **Preț cinstit:** o filă lăsată deschisă peste miezul nopții arată numerele
de ieri până la prima reîmprospătare. `refetchOnWindowFocus` (pornit implicit)
o acoperă la prima revenire pe filă.

⚠️ **Rămâne o a doua socoteală, oricum ai face:** eticheta de pe fișa mașinii
citește `cars` direct, nu vederea. Deci va exista o funcție TS *și* regula
SQL. **Trebuie un test care le pune față în față** pe aceleași date — altfel
„un singur ceas" e o promisiune, nu un mecanism.

### D2 — X-ul se lipește de FAPT

X-ul nu înseamnă „ignoră mașina asta pe veci" — înseamnă **„am văzut treaba
asta"**. Ca la e-mail: apeși „citit", dispare; expeditorul nu e blocat.

**Faptul** = cinci lucruri:

| | de ce |
|---|---|
| `car_id` | care mașină |
| `tip` (`itp` \| `rca`) | care document — un rând, un document (D1) |
| `data_expirare` (`date`) | care termen |
| `la_client` (`bool`) | e în curtea mea sau la om |
| `destinatar_id` (`uuid`, poate fi gol) | **CARE** om |

**De ce nu ajunge `la_client` boolean.** Verificat în declanșatorul
`fn_sync_car_status_on_sale`: ieșirea din „livrat" face
`status='available', sold_at=NULL, sold_to=NULL`. Deci **vândut → disponibil →
vândut din nou** e un drum normal (retur, anulare, schimb de mașină pe aceeași
vânzare). Vinzi lui Ionescu → X → Ionescu renunță → vinzi lui **Popescu**:
data ITP-ului n-are de ce să se schimbe, cheia ar fi identică, și **Popescu nu
e sunat niciodată**. Cu `destinatar_id`, sunt două treburi.

`destinatar_id` rămâne gol și când mașina e în stoc, și când e vândută dar nu
știm cui — dar atunci `la_client` le deosebește. De asta sunt nevoie de
amândouă.

**Tabelul de adevăr:**

| ce se întâmplă | rezultat |
|---|---|
| Apeși **X** | rândul dispare din listă și din numărătoarea de pe tablou |
| Se **actualizează** data (document reînnoit) | X-ul vechi nu mai are efect — reapare la 30 de zile de noua dată |
| **Vinzi** mașina pe care dăduseși X | reapare **imediat** (fereastra e deja deschisă), cu clientul pe rând |
| Mașina se **întoarce** și o vinzi **altcuiva** | reapare — alt om de înștiințat |
| Apeși **X** a doua oară | tace definitiv |
| Nu se schimbă nimic | tace definitiv |
| Se **șterge** data | nu mai există alertă — n-ai ce număra fără o dată |
| Data e ștearsă și pusă la loc **identică** | X-ul vechi încă se aplică — aceeași treabă |
| Mașina e **ștearsă** | X-ul pleacă odată cu ea (`on delete cascade`) |
| **Alt document** al aceleiași mașini intră în fereastră | apare — e alt rând, alt fapt |

**Exemplu pe zile.** Azi 16 aug, mașină în stoc, ITP expiră 5 septembrie:

- **16 aug** — mai sunt 20 de zile → apare, galben
- **17 aug** — apeși X → dispare, liniște
- **25 aug** — o vinzi lui Ionescu → **reapare în aceeași zi**, cu Ionescu pe
  rând (mai sunt 11 zile)
- apeși X din nou → tace
- sau ITP-ul se reînnoiește pe 5 sept **2027** → dispare, reapare 5 aug 2027

**X-ul liniștește ALARMA, nu ascunde ADEVĂRUL.** Eticheta de pe fișa mașinii
rămâne roșie/galbenă. E ca la ceasul deșteptător: îl oprești, dar ora rămâne
ora.

**X-ul e al firmei, nu al omului.** Îl apasă oricine din firmă și tace pentru
toți. Se reține cine și când.

**Apăsat din greșeală: „Anulează", câteva secunde.** 🟥 Închiderea **se scrie
imediat** în bază, iar „Anulează" o **șterge**. Nu se amână scrierea: dacă am
amâna, închiderea s-ar pierde la închiderea filei și celălalt agent n-ar
vedea-o — s-ar rupe „tace pentru toți".

**Doi agenți deodată:** scrierea se face cu `on conflict … do nothing`. Cursa
nu e o eroare, e răspunsul „deja e făcut". Fără asta, al doilea agent primește
un `23505` roșu pe ecran, pentru o acțiune care de fapt a reușit.

### D3 — Ce înseamnă „la client"

**Orice stare în afară de `Vândut` înseamnă „în stoc"** (regulă owner).
Disponibil, Rezervat, Conformizare, `sold_pending` — toate sunt mașini din
curtea ta. `sold_pending` (contract semnat, mașina nelivrată) e tot a ta.

Se decide după **starea mașinii**, nu după prezența unui nume în `sold_to` —
`sold_to` e folosit și pentru rezervări (problema 7).

⚠️ Regula se scrie **prin negație**: `coalesce(status,'') <> 'sold'`.
Niciodată printr-o listă albă scrisă de mână — o stare nouă adăugată mâine
trebuie să intre singură la „în stoc". Lista scrisă de mână e chiar cauza
problemei 6.

⚠️ `coalesce`, nu `status <> 'sold'` gol: coloana **poate fi NULL** (verificat),
iar `NULL <> 'sold'` dă NULL, nu `true`.

### D4 — Ecranul

Rămâne `/alerte`, cu forma de rând din D1.

**Se adaugă:**
- buton **X** pe fiecare rând, cu „Anulează" câteva secunde după apăsare
- click pe mașină: **vândută** → intrarea de **vânzare**; **în stoc** → fișa
  mașinii
- pe rândul unei mașini vândute: **„Vândută lui &lt;Client&gt; pe &lt;dată&gt;"**, cu
  numele dus la fișa clientului

🟥 **Care vânzare și care dată.** `cars` n-are `sold_date`; are `sold_at`
(`timestamptz`, pus cu `now()`, deci în UTC — încă un loc unde ziua alunecă).
`sales` n-are un singur „data vânzării" și **n-are unique pe `car_id`** — o
mașină poate avea o vânzare pierdută **plus** una activă, iar un cod care ia
primul rând ar arăta vânzarea anulată. Se alege explicit: vânzarea cu
`status='livrat'` și `deleted_at is null`, data = `actual_delivery_date`, cu
rezervă `sold_at::date`.

🟥 **Când e vândută dar nu știm cui:** scrie **„Vândută · client necunoscut"**,
nu „—". Măsurat: din 29 de mașini `Vândut`, doar **7** au client; celelalte
**22 n-au nici măcar o vânzare** — au intrat prin import, pe lângă flux.
Regula de proiect cere ca rândurile vechi să se arate **incomplete**, nu
goale. Alerta rămâne pe listă: poate omul știe cine e.

**Se SCOT două filtre** (o listă, nu un panou de comandă):
- ❌ „Status mașină: Toate / În stoc / Vândută" — coloana Status o spune
- ❌ „Introdusă de: Oricine / …" — cine a introdus mașina n-are legătură cu
  expirarea actelor ei

🟥 **Fiecare filtru e randat de DOUĂ ori**: o dată în sertarul de telefon
(`AlertsFilters.tsx:139-157`, `:159-176`), o dată în bara de calculator
(`:218-233`, `:235-249`). Se scot toate patru, plus ce rămâne mort:
`activeFilterCount` (`:46-50`), `handleAgentChange` (`:54-56`),
`handleCarStatusChange` (`:70-75`), importul `useTeamMembers` (`:22`).

Rămâne căutarea și filtrul ITP/RCA (care devine filtru pe coloana `tip`).

**Se repară, în același ecran:**
- **căutarea caută și clientul**, cum promite caseta
- numărătoarea de sub tabel folosește **totalul real**
- `sold_pending` capătă etichetă proprie
- **coloana Acțiuni crește** — azi are 8% (`AlertsList.tsx:287`), unde al
  treilea buton nu încape la 1366px

### D5 — Fără notificări. Tabloul de bord E înștiințarea.

Decizie owner: modulul **nu trimite notificări**; clopoțelul devine canal de
anunțuri de la PRIMKRON către dealeri.

Deci înștiințarea se face **văzând**. Cardul de pe tabloul de bord:

- 🟥 **arată și mașinile vândute** — se scoate `.neq('status','sold')`
  (`AlertsItpRcaCard.tsx:76`). Fără asta, motivul #2 nu e livrat deloc.
- 🟥 **se scoate hotarul de jos de 6 luni** — ce a expirat demult tot trebuie
  văzut
- citește **aceeași vedere** ca lista, deci numără în aceeași unitate
  (alerte), nu în alta
- respectă X-urile automat, fiindcă sunt deja excluse în vedere

**Ce se scoate din Setări:** comutatoarele „ITP expiră" / „RCA expiră".
Măsurat pe toate cele 13 comutatoare: **10 sunt legate corect** (zerourile lor
înseamnă doar că evenimentul nu s-a produs), **3 nu sunt legate de nimic** —
„ITP expiră", „RCA expiră" și „Task depășit". Primele două se scot aici; al
treilea se semnalează, nu se repară acum.

`check_itp_rca_expiring()` rămâne neatinsă și nechemată.

### D6 — Mecanismul: o vedere în bază

**De ce nu se poate altfel.** `useServerPaginatedQuery` cheamă
`supabase.from(table)` cu un `table: string`, și acceptă doar 8 operatori
simpli pe coloane (`eq neq in is gte lte gt lt`). Deci:

- ❌ **`not.in` cu lista de închideri adusă în browser** — greșit de două ori:
  granularitatea (ai închide și celălalt document) și lungimea URL-ului (37 de
  octeți per identificator; Kong taie pe la 8 KB → se rupe pe la ~200 de
  închideri, adică un dealer după un an)
- ❌ **anti-join prin resursă înglobată** — condiția e
  `inchideri.data_expirare = cars.itp_expiry_date`, adică o comparație
  **coloană cu coloană**. PostgREST compară doar cu valori literale.
- ❌ **filtrarea în browser** — rupe paginarea măsurabil: hook-ul cere
  `limit(pageSize+1)`, `hasMore` se calculează pe rândurile brute, iar
  `totalCount` (`count: 'exact'`) numără și închisele. Omul citește „din 41" și
  numără 16. Iar cursorul de tip keyset nu recuperează pe pagina următoare
  rândurile aruncate în browser.
- ❌ **RPC** — ar cere rescris hook-ul.

**✅ O vedere** se leagă fără nicio modificare de hook.

`public.v_alerte_itp_rca`, cu `security_invoker = true` (tiparul proiectului —
4 din 5 vederi îl au). Un `union all` de două ramuri, `itp` și `rca`, fiecare:

- socotește ziua cu `(now() at time zone 'Europe/Bucharest')::date`
- aduce doar ce e `<= azi + 30` și are dată
- exclude închiderile cu `not exists`, potrivind **toate cele cinci** părți
  ale faptului (cu `is not distinct from` pentru `destinatar_id`)
- expune ce cere hook-ul: `id`, `dealership_id`, `deleted_at`, coloana de
  sortare
- expune ce desenează ecranul: `car_id`, `tip`, `data_expirare`,
  `zile_ramase`, `stare`, `la_client`, `destinatar_id`, plus câmpurile mașinii

🟥 **`id` NU poate fi `car_id`.** Cursorul de paginare e
`and(sortColumn.eq.<val>, id.gt.<id>)`. Măsurat: **o mașină are ITP și RCA pe
aceeași dată** (Audi A4, 2026-03-15) — două rânduri cu aceeași `data_expirare`
**și** același `car_id`. Dacă marginea de pagină cade acolo, unul din cele
două **dispare definitiv** din listă. Cheia sintetică `car_id || ':' || tip`
rezolvă.

⚠️ Consecință: `AlertsList` navighează pe `car_id`, nu pe `id` — de acum sunt
două câmpuri diferite.

⚠️ **Nou pentru depozit:** niciun consumator de `useServerPaginatedQuery` nu
folosește azi o vedere; toate cele 8 lovesc mese reale. `count: 'exact'` pe o
vedere cu `union all` + `not exists` face scanare completă la fiecare primă
pagină. La 101 de mașini e nimic; se măsoară înainte de lansare dacă cifrele
cresc.

---

## Ce se atinge

**Bază de date**

- **masă nouă**, `public.inchideri_alerte_documente`:
  `id`, `dealership_id`, `car_id`, `tip`, `data_expirare` (`date`),
  `la_client` (`bool`), `destinatar_id` (`uuid`, nullable), `inchis_de`,
  `inchis_la`
  - 🟥 cheie unică `unique nulls not distinct` pe
    `(car_id, tip, data_expirare, la_client, destinatar_id)`. **Fără `nulls
    not distinct`, două NULL-uri nu se ciocnesc și cheia nu mai e cheie.**
    Postgres 17.6 (verificat) o suportă.
  - 🟥 cheie străină compusă `(car_id, dealership_id) → cars(id, dealership_id)`,
    ca un agent să nu poată închide alerta altei firme. ⚠️ `cars` **n-are azi**
    unique pe `(id, dealership_id)` (verificat: doar `cars_pkey`) — se adaugă
    întâi. Tiparul există deja pe `sales` (`uq_sales_id_dealership`).
  - `on delete cascade` pe `car_id`
  - index pe `(car_id, tip, data_expirare)` — altfel `not exists` scanează
    masa la fiecare alertă
  - RLS pe firmă
  - 🟥 **linie în `registrul_pastrarii`** — există santinela
    `registrul_pastrarii_e_complet()` și `python3
    scripts/verifica-registrul-pastrarii.py` (cod 1 dacă lipsește).
    *Ștergerea la 90 de zile o ia automat, fiindcă `sterge_datele_firmei`
    enumeră din catalog, nu de mână — cu condiția să aibă `dealership_id`.*
- **vedere nouă** `public.v_alerte_itp_rca` (D6)
- indecșii `idx_cars_itp_expiry` / `idx_cars_rca_expiry` — scot condiția
  `status <> 'sold'`. Cu `union all` planul devine două scanări separate,
  fiecare folosindu-i — mai bine decât `OR`-ul de azi, care forțează BitmapOr.

**Cod**

- **nou:** un ajutor TS pentru starea unei date (folosit acolo unde nu vine
  din vedere), + testul care îl pune față în față cu regula SQL
- `useAlertsPaginated.ts` → citește vederea; pierde `buildDateCutoff`,
  filtrele scoase, hotarul memoizat; caută și clientul
- `AlertsList.tsx` → un rând = o alertă; buton X cu „Anulează"; click-through;
  „Vândută lui … pe …"; etichetă `sold_pending`; total real; coloana Acțiuni
  mai lată
- `AlertsFilters.tsx` → scoate cele două filtre × două randări + codul mort
- `AlertsKpiCards.tsx` → numără pe vedere, fără date socotite în browser;
  cardul „ITP + RCA Expirate" **se scoate** (numără mașini, nu alerte)
- `AlertsIndex.tsx` → transmite `totalCount`; invalidează **toate trei** cheile
- `AlertsItpRcaCard.tsx` → citește vederea; fără `.neq('sold')`, fără hotarul
  de 6 luni
- `ItpRcaBadge.tsx` → pierde banda de 60; folosește ajutorul comun
- `CarsIndex.tsx` → scoate compararea `new Date('yyyy-MM-dd') < now`
- `NotificationsSection.tsx` → scoate „ITP expiră" și „RCA expiră"

🟥 **Trei chei de cache, nu una.** `queryKeys.alerts = ['alerts']`,
`alertsKpi = ['alerts-kpi','v2',id]`, `itpRcaAlerts = ['itp-rca-alerts',id]`.
Un X trebuie să le invalideze **pe toate trei**, altfel cardul de pe tabloul
de bord rămâne cu numărul vechi până la 5 minute. Azi `AlertsIndex.tsx:38`
invalidează doar prima.

**Neatins, deliberat:** `check_itp_rca_expiring()`, tipurile de notificare
`itp_expiring`/`rca_expiring`, orice treabă de noapte, paginarea dublă din
`AlertsList` (se rezolvă de la sine când lista vine gata filtrată, dar nu se
refactorează aici).

## Găsit pe drum, NU în acest spec

1. **„Task depășit" e tot un buton fantomă** — `notify_overdue_tasks` există,
   fără declanșator și fără treabă de noapte.
2. **Coloana „e-mail" din Setări nu face nimic**, la niciunul din cele 13
   comutatoare: `should_notify()` citește doar cheia `in_app`.
3. **1 mașină `Disponibil` are `sold_to` rămas agățat** — numele nu se șterge
   întotdeauna la eliberare.
4. **`delete_car_cascade` numără mesele-copil de mână** — masa nouă nu va
   apărea în dialogul „ce se șterge". Nu strică nimic, doar numără mai puțin.

## Cum se probează

1. **Un singur ceas** — test care citește codul: niciun fișier nu-și mai
   numără singur zilele, nimeni nu mai folosește `toISOString()` **nici**
   `new Date('yyyy-MM-dd')` ca să afle ce zi e azi (a doua formă e vinovatul
   din `CarsIndex.tsx`; un test scris doar după prima trece cu bugul înăuntru).
   Cu comentariile tăiate.
2. **Ajutorul TS și vederea SQL dau același răspuns** pe aceleași date, pe
   marginile de zi.
3. **Tabelul de adevăr al X-ului** — un test per rând, inclusiv cele patru de
   margine (data ștearsă, pusă la loc identică, mașina ștearsă, al doilea
   cumpărător).
4. **Un rând = o alertă** — mașină cu ITP și RCA amândouă în fereastră → două
   rânduri; X pe unul îl lasă pe celălalt; și X pe rândul RCA **nu** stinge
   alerta ITP de peste un an (cazul Mercedes).
5. **Paginare** — două rânduri cu aceeași `data_expirare` și același `car_id`
   supraviețuiesc marginii de pagină.
6. **Rezervat și `sold_pending` contează ca „în stoc"** — X pe ele se scrie cu
   `la_client = false`; la trecerea pe `Vândut`, alerta reapare.
7. **Nicio scurgere între firme** — un X scris cu `car_id`-ul altei firme e
   respins de cheia străină compusă; iar vederea, fiind `security_invoker`,
   nu-l arată nici dacă ar exista.
8. **Cursa** — doi agenți apasă X pe același rând: al doilea nu vede nicio
   eroare roșie.
9. **„Anulează" chiar readuce rândul** — apeși X (se scrie), apeși Anulează
   (se șterge), rândul e înapoi și **nu rămâne nicio închidere** în bază.
10. **Cardul și lista spun același număr**, în aceeași unitate, inclusiv
    mașinile vândute.
11. **Pe viu** — mașină de probă, tot tabelul de adevăr.

## Ce nu putem promite

Nu avem de unde ști dacă clientul și-a făcut ITP-ul altundeva. Data pe care o
ținem e cea de la vânzare. De aceea înștiințarea e o amabilitate, iar X-ul e
la îndemână.
