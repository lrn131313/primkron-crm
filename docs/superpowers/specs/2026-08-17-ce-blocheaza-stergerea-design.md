# Ce blochează ștergerea — o regulă, în tot CRM-ul

**Data:** 17 august 2026
**Cerut de owner:** „Aici trebuie în tot CRM-ul să facem logic. Există o vânzare?
Atunci nu poți șterge mașina și clientul. […] Gândește tot sistemul clar […]
same time keep it simple."
**Continuă:** [`2026-08-17-ce-inseamna-sterge-design.md`](./2026-08-17-ce-inseamna-sterge-design.md)
(care a stabilit *că* ștergerea merge până în bază; ăsta stabilește *ce o oprește*).

---

## Regula, în trei propoziții

> **1.** Ștergerea se oprește dacă **cineva din afara firmei ține o copie sau o
> pretenție**.
>
> **2.** Tot restul **pleacă odată cu subiectul lui**, iar fereastra spune limpede
> câte pleacă și dă link la fiecare.
>
> **3.** **Orfani nu există.** Nimic nu rămâne pe ecran arătând spre ceva care nu
> mai e.

Nu e un tabel cu 60 de excepții. E **o întrebare**, pusă o dată despre fiecare
lucru legat: *ține cineva din afară o copie sau o pretenție?*

### Cine blochează — patru lucruri

| Ce | De ce ține |
|---|---|
| **Vânzare** | banii s-au mișcat, mașina a fost predată |
| **Factură** — emisă sau primită | clientul o are, ANAF o are, pe ea stă TVA-ul |
| **Document ieșit din firmă** (`trimis` / `signed`) | clientul ține o copie; dacă îl ștergi, **tu** nu mai știi ce i-ai dat |
| **Lucrare de service** (orice stare) | piese montate, garanție pe lucrare — sau mașina e fizic în atelier |

### Ce pleacă odată cu el, numărat în fereastră

Task-uri (**active și închise**) · lead-uri · ciorne și documente generate ·
notițe · rezervări · poze · comunicări · alerte · test drive-uri (**inclusiv cele
cu incident**).

---

## Ce a fost măsurat (de ce era nevoie de asta)

### Premisa ownerului era deja adevărată

`sales.car_id` și `sales.customer_id` sunt **RESTRICT** — baza refuză deja
ștergerea unei mașini sau a unui client cu vânzare. La fel
`contracts.customer_id`, `test_drives.customer_id`, `invoices.customer_id`,
`cars.sold_to`.

(Dintre astea, `test_drives.customer_id` e singurul care **se schimbă** — decizia
(4) spune că test drive-ul nu blochează niciodată. Restul rămân.)

Motivul pentru care 4 mașini au ajuns totuși în coș **cu vânzări pe ele**: erau
șterse *moale* (`deleted_at`), iar o cheie străină nu vede o ascundere. De când
ștergerea e adevărată (16–17 aug), lacătele astea chiar mușcă.

### Cinci asimetrii: aceeași legătură blochează dintr-o parte și lasă orfan din alta

| Ce e legat | Șterg **CLIENTUL** | Șterg **MAȘINA** |
|---|---|---|
| Contract | 🛑 blochează | 👻 orfan |
| Test drive | 🛑 blochează | 👻 orfan |
| Lead | 💀 moare cu el | 👻 orfan |
| Task | 👻 orfan | 👻 orfan — nimic nu blochează, nimic nu avertizează |
| Mașina dată la schimb | — | 👻 vânzarea uită că a primit-o |

Ultima era cea mai gravă: `sales.trade_in_car_id` era `SET NULL`. Ștergeai mașina
primită la schimb și **vânzarea uita că a existat** — zeci de mii de lei dispăreau
din socoteală, în tăcere.

### Douăzeci de chei `SET NULL` care produc orfani — și 43 care sunt corecte

Baza are **63** de chei `SET NULL`. Prima numărătoare (7) era greșită prin lipsă,
iar „toate sunt greșite" ar fi greșită prin exces. Împărțite cinstit:

| Fel | Chei | De ce e corect / greșit |
|---|---|---|
| **Părintele e o PERSOANĂ** (`profiles`, `auth.users`) | 34 | ✅ Corect. Un angajat pleacă din firmă; notița pe care a scris-o **rămâne**, doar autorul devine necunoscut. Nici nu blochezi plecarea unui om pentru că a scris o notiță, nici nu arunci notița. |
| **Copilul e JURNALUL** (`activity_log`) | 3 | ✅ Corect. Jurnalul supraviețuiește tot și nu blochează nimic — asta e treaba lui. Textul „s-a șters mașina X" rămâne citibil și fără mașină. |
| **Legătură spre ea însăși** | 2 | ✅ Corect. Un răspuns la un mesaj șters, un subtask al unui task șters. |
| **Alt domeniu** (abonamente, șabloane, chat) | 4 | ✅ În afara acestei reguli. |
| **🟥 Două entități de business** | **20** | Aici e scurgerea. |

Cele 20:

```
cars           → contracts.car_id                          tasks.related_car_id
               → sales_pipeline.car_id                      test_drives.car_id
               → test_drive_incidents.car_id                sales.trade_in_car_id ⟵ dispare cu (2)
customers      → tasks.related_customer_id                  received_invoices.customer_id
               → inchideri_alerte_documente.destinatar_id
               → sales.referred_by_customer_id             ⟵ concept mort (recomandările, șterse 14 aug)
contracts      → sales.contract_id                          test_drives.contract_id
sales          → invoices.sale_id                           contracts.sale_id
               → tasks.related_sale_id                      communication_logs.sale_id
               → customer_documents.deal_id
sales_pipeline → sales.pipeline_deal_id
service_orders → test_drive_incidents.service_order_id
tasks          → communication_logs.task_id
```

Două dispar singure (trade-in și recomandările), deci rămân **18 de decis**.
Criteriul le decide pe toate — vezi tabelul „Ce se schimbă, cap-coadă".

Ele au produs cele **30 de înregistrări** care arătau spre o mașină inexistentă
(8 comenzi service, 3 vânzări, 7 test drive-uri, 4 lead-uri, 8 rezervări, 1 poză).

Cea mai gravă din cele 18: **`invoices.sale_id`**. Ștergi o vânzare și **factura ei
rămâne fără vânzare** — o factură fiscală care nu mai știe ce a vândut.

### Zece liste scrise de mână

5 funcții `get_*_delete_blockers` + 5 funcții `get_*_delete_impact`, fiecare cu
mesele-copil enumerate de mână. **Trei dintre bugurile găsite pe 17 aug vin exact
de aici:**

- lista sărea masa `inchideri_alerte_documente`, făcută în aceeași zi;
- `get_car_delete_blockers` cerea o coloană inexistentă → `42703` la fiecare
  chemare → nicio mașină nu se putea șterge;
- ștergerea documentului aduna `contracts.original_pdf_path` (goală pe toate
  rândurile) în loc de `contracts.pdf_url` (12 valori) → PDF-ul cu CNP rămânea în
  depozit pe veci.

### 🟥 Contractul semnat se poate arunca pe ușa din spate (dovedit)

Descoperit după prima versiune a specului, dovedit pe date reale și rulat înapoi:

```
Ţinta: CC-2026-000001 (semnat)
Cine apasă: un OWNER al firmei
  RPC-ul delete_contract_with_cascade → refuză ✅
  DELETE FROM public.contracts        → 1 rând şters 🟥
  Declanşatoare BEFORE DELETE pe `contracts` → ZERO
```

Politica RLS `Owners can delete contracts` verifică trei lucruri: că ești patronul
firmei, că firma e activă, că modulul e plătit. **Nimic despre stare.** Deci regula
„contractul semnat nu se aruncă", pusă pe 16 aug, trăiește **doar în RPC** — iar
RPC-ul nu e singurul drum spre masă.

Aceeași clasă ca [[feedback_blocajele_traiau_doar_in_rpc]], pe singura masă care nu
fusese acoperită. Mai gravă decât surorile ei, fiindcă:

- contractul semnat e dovada legală a vânzării;
- `sales.contract_id` e `SET NULL` → vânzarea își pierde contractul **în tăcere**;
- `contract_party_snapshots` e `CASCADE` → dispare și evidența **cine** a semnat;
- PDF-ul semnat rămâne în depozit (vezi bugul PDF-ului orfan).

⚠️ **Nota de ordine pentru plan:** regula nouă cere ca ciornele să fie ștergibile,
adică o politică DELETE mai permisivă. Paznicul `BEFORE DELETE` trebuie pus
**înainte** de orice atingere a politicii — altfel fereastra de expunere se
lărgește exact în pasul în care crezi că repari.

**Prima capcană a probei, notată fiindcă se repetă:** primul rulaj a raportat
„ușa e închisă, 0 rânduri". Era fals — alesesem un profil oarecare
(`limit 1`), care nu era owner, deci RLS îl oprise pe el, nu ștergerea. Un
`DELETE` care atinge 0 rânduri **nu ridică nicio excepție**. Proba trebuie să
aleagă un profil pe care politica îl LASĂ, și să citească `ROW_COUNT`.

### 417 ciorne pentru 102 intenții reale

`generate_contract_number_trigger` e **BEFORE INSERT**: fiecare document primește
numărul în clipa în care e creat. Deci 417 ciorne au consumat 417 numere, pentru
doar **102 combinații distincte** (client + mașină + tip) — în medie 4 ciorne per
intenție.

### Cinci nume pentru un lucru

Bara laterală zice **„Lead-uri"** · ruta e `/pipeline` · codul zice `Deal` (137
ori) și `Pipeline` (161 ori) · masa e `sales_pipeline` cu coloana `deal_name` ·
fereastra de ștergere zicea **„oportunitate"**.

Ownerul a întrebat, textual: *„ce înseamnă oportunitate"*. Asta e proba că
vocabularul e un bug, nu o preferință.

---

## Deciziile ownerului (17 aug 2026)

### 1. Task-ul nu blochează niciodată — dar fereastra îl numără

Un task e o notiță internă despre **cineva**. Dacă acel cineva nu mai există,
task-ul n-are subiect — n-ai pe cine să suni.

Se aplică **la fel** pentru task activ (`pending` / `in_progress` / `overdue`) și
închis (`completed` / `cancelled`). **Nicio excepție pe stare** — asta a fost
alegerea explicită, ca regula să rămână UNA.

Ce protejează munca altui agent nu e un blocaj, e **fereastra**: scrie „3
task-uri active pleacă odată cu el", cu link la fiecare și cu numele agentului.
Nimic nu se pierde în tăcere.

### 2. Trade-in-ul se șterge de tot

Ownerul: *„momentan nu oferim posibilitate de mașină primită la schimb. Șterge din
memorie/cod partea cu mașina primită la schimb. Te anunț în viitor dacă am în plan
să implementez trade-in."*

Pleacă **5 coloane** și tot codul:

| Coloană | Rânduri cu valoare |
|---|---|
| `sales.trade_in_car_id` | 0 |
| `sales.trade_in_value` | 0 |
| `cars.trade_in_value` | 0 |
| `customers.trade_in` | 16 `true` / 122 `false` (demo) |
| `customers.trade_in_descriere` | 16 (demo) |

Plus: `sale_type = 'trade_in'` din `SALE_TYPES`, schemele Zod (customer-form,
car-form, sale-form), mapperele + `emptyValues`, `VehicleInterestSection`,
`DealContextBlock`, bara laterală din `SaleInfoTab`, două declarații din
`currencyRegistry`, comutatorul + nota de 45 de rânduri din `launchScope.ts`,
~8 teste.

Cele 16 descrieri sunt date de demonstrație pe „Test Dealership" („Audi A4 2020,
45.000 km, automată", plus un „masina verde" tastat la testare). Conform regulii
de proiect, datele existente nu sunt criteriu — dar au fost măsurate și arătate
înainte de decizie, fiindcă o ștergere de coloană e ireversibilă.

**Câștig colateral:** dispare asimetria „vânzarea uită trade-in-ul".

### 3. Ciorna nu e un document — e un formular în lucru

Din propoziția asta ies **două** urmări, și de-aia e o singură decizie:

- ciorna **nu mai primește număr** la creare; îl primește când iese din firmă
  („Marchează generat" / trimitere);
- fiind doar un formular, **se șterge liber**.

De la `trimis` încolo: **doar anulare, cu motiv scris.** Ce se schimbă față de
azi: azi doar `signed` e refuzat, deci `trimis` e o gaură.

Stările de azi: 417 `draft` · 12 `generated` · 1 `trimis` · 10 `signed` ·
1 `reziliat`.

Rândurile vechi își **păstrează** numerele — fără migrări care ghicesc.

### 4. Test drive-ul nu blochează niciodată, incidentul pleacă și el

Ownerul a ales varianta cea mai simplă, după ce i s-a arătat riscul: se pierde și
descrierea daunei.

**Ce face alegerea sigură:** dacă dauna a fost **facturată** clientului, factura
blochează oricum, prin regula facturilor. Deci partea cu bani rămâne apărată;
pleacă doar descrierea.

Azi: 12 făcute · 11 anulate · 4 neprezentări · 6 programate · **1 cu incident**.

### 5. Service-ul blochează în orice stare

Nu se împarte după stare. O comandă programată înseamnă că i-ai spus clientului
„adu mașina marți"; una în lucru înseamnă că mașina e desfăcută în atelier; una
închisă înseamnă piese montate și garanție.

Măsurat: service-ul se face **și** pe mașini din stoc (5) **și** pe mașini vândute
(8) — amândouă scenariile sunt reale. Azi: 2 programate · 1 în lucru · 14 închise.

Asta e deja comportamentul bazei (`service_orders.car_id` e RESTRICT) — se
păstrează.

### 6. Un singur cuvânt: „lead"

Tot ce vede omul se aliniază la ce scrie deja în meniu: **„lead"**. Fereastra va
scrie „Ștergi lead-ul *Popescu — Passat*?".

Numele din cod (`Deal`, `sales_pipeline`, `deal_name`) **nu se redenumesc acum** —
ar fi o mișcare mecanică pe ~300 de apariții, fără câștig pentru dealer. Se
aliniază doar textul de pe ecran. Ruta `/pipeline` rămâne (o rută redenumită nu-și
ia mailurile cu ea — [[project_routes_romanian]]).

### 7. Cheile străine SUNT regula

Vezi secțiunea următoare.

---

## Arhitectura: cheile străine sunt regula

### Principiul

| Regula cheii | Ce înseamnă |
|---|---|
| `RESTRICT` / `NO ACTION` | **blochează** — apare în lista de blocaje |
| `CASCADE` | **pleacă** — apare în numărătoarea din fereastră |
| `SET NULL` | **interzis între două entități de business** — un paznic refuză unul nou |

`SET NULL` rămâne **corect** în exact trei cazuri, și paznicul le știe:

1. **Părintele e o persoană** (`profiles`, `auth.users`) — un angajat pleacă,
   notița pe care a scris-o rămâne, doar autorul devine necunoscut.
2. **Copilul e jurnalul** (`activity_log`) — el supraviețuiește tot și nu
   blochează nimic; asta e treaba lui.
3. **Legătură spre ea însăși** — răspunsul la un mesaj șters, subtask-ul unui task
   șters.

Nu mai există o a doua declarație a regulii. Cheia străină e singurul loc unde e
scrisă, iar Postgres o impune el, pe toate drumurile — inclusiv pe un
`.from('masa').delete()` pornit din browser.

### Ce se construiește

**Două funcții generice**, care citesc catalogul Postgres (`pg_constraint`):

```
_ce_blocheaza(masa text, id uuid) → jsonb   -- copiii pe RESTRICT/NO ACTION
_ce_pleaca(masa text, id uuid)    → jsonb   -- copiii pe CASCADE
```

**O masă de etichete** — singura hartă scrisă de mână care rămâne, fiindcă un
nume pe românește și o adresă de link nu se pot deduce din catalog:

```
etichetele_meselor (masa, nume_unul, nume_multe, ruta)
  service_orders → 'comandă de service', 'comenzi de service', '/service/:id'
  test_drives    → 'test drive',         'test drive-uri',     '/test-drive/:id'
  ...
```

**Cele 10 funcții existente își păstrează numele și forma răspunsului.** Corpul
lor devine un rând care cheamă funcția generică. Deci:

- hook-urile TS nu se schimbă;
- ferestrele nu se schimbă;
- testele existente rămân valabile;
- o masă nouă **apare singură** în fereastră, fără ca nimeni să-și amintească.

### Regulile care nu încap în o cheie străină

Două, și amândouă depind de **starea** copilului, nu de existența lui:

1. **Documentul blochează doar dacă a ieșit** (`trimis` / `signed`). Cheia
   `contracts.car_id` nu poate exprima asta.
2. **Documentul care a fost semnat și apoi anulat** rămâne — el e dovada
   corecției (OMFP 2634/2015, Anexa 1, pct. 15). Deja implementat.

Astea se scriu ca **declanșatoare `BEFORE DELETE` explicite**, una per caz, cu
motivul în comentariu. Nu într-o listă generică — o regulă condiționată de stare
merită să fie citită, nu dedusă.

Și, obligatoriu: **`contracts` capătă `trg_paznicul_stergerii`**, ca surorile ei.
Azi n-are niciun paznic `BEFORE DELETE`, iar patronul poate arunca un contract
semnat direct din browser — dovedit mai sus.

### De ce declanșator, și nu doar RLS

RLS răspunde la întrebarea „**ai dreptul** să atingi rândul?". Regula de aici
răspunde la alta: „rândul **poate** să plece?". Sunt două întrebări diferite, și
amestecarea lor a produs deja două buguri:

- politica `Owners can delete contracts` zice „da, ești patron" și nu are cum să
  știe că documentul e semnat;
- ca să scrii starea în politică, ar trebui să repeți regula în fiecare politică
  DELETE, pe fiecare masă — adică exact lista scrisă de mână, mutată în alt loc.

Declanșatorul e locul unde regula se scrie **o dată** și se impune pe **toate**
drumurile: RPC, browser, script de întreținere, import.

### Paznicul

`scripts/verifica-ce-pierzi-la-stergere.py` capătă o a **cincea** verificare:

> Nicio cheie străină între două entități de business nu are voie să fie
> `SET NULL`. Cele trei feluri legitime (persoană / jurnal / auto-referință) se
> recunosc **din catalog**, nu dintr-o listă scrisă de mână. Orice altceva intră în
> lista albă doar cu motivul scris alături.

Control negativ obligatoriu: se face una `SET NULL` înadins, scriptul trebuie să
țipe și să iasă cu cod 1.

---

## Ce se schimbă, cap-coadă

Criteriul aplicat la fiecare dintre cele 18 scurgeri, plus ce era deja corect.

### Ștergi o MAȘINĂ

| Ce e legat | Azi | Devine | De ce |
|---|---|---|---|
| vânzare | 🛑 blochează | 🛑 neschimbat | banii s-au mișcat |
| comandă service (orice stare) | 🛑 blochează | 🛑 neschimbat | piese, garanție, atelier |
| **contract** | 👻 orfan | 🛑 dacă `trimis`/`signed` · 💀 dacă ciornă | clientul ține o copie |
| **lead** | 👻 orfan | 💀 pleacă | intenție internă |
| **task** | 👻 orfan | 💀 pleacă | notiță internă |
| **test drive** | 👻 orfan | 💀 pleacă | decizia (4) |
| **incident de test drive** | 👻 orfan | 💀 pleacă | decizia (4) |
| **mașină la schimb** | 👻 orfan | ✅ dispare cu coloana | decizia (2) |
| poze, notițe, rezervări, acte, istoric preț, alerte | 💀 pleacă | 💀 neschimbat | ✅ deja corect |
| jurnal | 👻 pointer golit | 👻 neschimbat | ✅ jurnalul supraviețuiește tot |

### Ștergi un CLIENT

| Ce e legat | Azi | Devine | De ce |
|---|---|---|---|
| vânzare, contract, factură, mașină cumpărată | 🛑 blochează | 🛑 neschimbat | ✅ deja corect |
| **test drive** | 🛑 blochează | 💀 **pleacă** | decizia (4) — vezi nota de sub tabel |
| **factură primită** | 👻 orfan | 🛑 blochează | pe ea stă deducerea TVA |
| **task** | 👻 orfan | 💀 pleacă | notiță internă |
| **închideri de alerte** | 👻 orfan | 💀 pleacă | notiță internă |
| **„adus de" (recomandare)** | 👻 orfan | ✅ dispare cu coloana | concept mort din 14 aug |
| lead, notițe, rezervări, acte, comunicări | 💀 pleacă | 💀 neschimbat | ✅ deja corect |
| jurnal | 👻 pointer golit | 👻 neschimbat | ✅ |

⚠️ **Test drive-ul e o excepție declarată, nu o inconsecvență.** Decizia (4) spune
că nu blochează niciodată. Deci `test_drives.customer_id` trece de la **RESTRICT la
CASCADE** — altfel regula s-ar bate cap în cap cu ea însăși: ai putea șterge mașina
cu test drive, dar nu clientul.

### Ștergi o VÂNZARE

| Ce e legat | Azi | Devine | De ce |
|---|---|---|---|
| **factură** | 👻 **orfan** | 🛑 **blochează** | o factură fiscală care nu mai știe ce a vândut e o evidență care minte |
| **contract** | 👻 orfan | 🛑 dacă `trimis`/`signed` · 💀 dacă ciornă | același criteriu ca la mașină |
| **task** | 👻 orfan | 💀 pleacă | notiță internă |
| **comunicări** | 👻 orfan | 💀 pleacă | notiță internă |
| **acte ale clientului legate de vânzare** | 👻 orfan | 💀 pleacă | fișiere interne despre afacere |
| plăți, notițe, tranziții de stare, acte | 💀 pleacă | 💀 neschimbat | ✅ |

### Ștergi un LEAD sau un DOCUMENT sau o COMANDĂ SERVICE

| Legătura | Azi | Devine | De ce |
|---|---|---|---|
| lead → **vânzare** | 👻 orfan | 🛑 blochează | vânzarea e dovada; nu se rupe de originea ei |
| document → **vânzare** | 👻 orfan | 🛑 blochează | vânzarea ține documentul |
| document → **test drive** | 👻 orfan | 💀 pleacă | decizia (4) |
| comandă service → **incident** | 👻 orfan | 💀 pleacă | decizia (4) |
| task → **comunicări** | 👻 orfan | 💀 pleacă | notiță internă |
| document ciornă | 💀 se șterge | 💀 neschimbat, dar **fără număr** | decizia (3) |
| document `trimis` | 💀 se șterge | 🛑 **doar anulare** | gaură reparată |
| document `signed` | 🛑 doar anulare | 🛑 neschimbat | ✅ deja corect |
| comandă service → **factură** | 🛑 blochează | 🛑 neschimbat | ✅ deja corect |

**Bilanț: 18 `SET NULL` devin ori blocaj (6), ori plecare (12). Zero orfani între
entități de business.** Cele 43 legitime (persoană / jurnal / auto-referință / alt
domeniu) rămân neatinse.

---

## Cazuri „what if", rezolvate

| Întrebarea | Răspunsul, și de ce |
|---|---|
| Mașina e **în atelier**, desfăcută. O șterg? | **Nu.** Service-ul blochează în orice stare. |
| Clientul are un task **al altui agent**. | **Pleacă**, dar fereastra scrie al cui e. Munca nu dispare în tăcere; dispare cu știre. |
| Documentul a fost semnat, apoi **anulat**. | **Rămâne.** El e dovada că vânzarea a fost desfăcută. |
| Ciorna a consumat un număr, apoi o șterg. | De acum **nu mai consumă**. Cele 417 vechi își păstrează numerele. |
| Șterg mașina; **contractul ciornă** ce face? | Pleacă odată cu ea, numărat în fereastră. |
| Șterg mașina; contractul e **trimis**? | **Blochează.** Anulează documentul întâi, apoi se poate. |
| Test drive **cu daună nefacturată**. | Pleacă. Ownerul a ales asta, cu riscul explicat. |
| Test drive **cu daună facturată**. | **Blochează** — prin factură, nu prin test drive. |
| Adaug mâine o masă nouă legată de `cars`. | Apare **singură** în fereastră. Dacă o pun `SET NULL`, paznicul țipă. |
| Ștergerea întregii firme (90 de zile). | Trece peste toate blocajele, prin `pleaca_toata_firma()`. Neschimbat. |

---

## Ce NU intră aici

- **Cererea GDPR pe felii** — altă funcție, alt spec. Un client care cere
  ștergerea datelor lui nu apasă butonul „Șterge": se anonimizează ce trebuie
  păstrat legal (factură, contract) și se șterge restul.
- **Redenumirea `Deal`/`sales_pipeline` în cod** — mecanic, ~300 de apariții,
  zero câștig pentru dealer.
- **Reparația PDF-ului orfan la ștergerea documentului** — bug dovedit pe 17 aug
  (`OFR-2026-000024`), dar e o reparație de o linie, nu o decizie de sistem. Intră
  în prima sarcină a planului.
- **Cele 22 de fișiere orfane deja în depozit** — curățenie separată, după ce
  drumurile care le produc sunt astupate. Măsurat: 7 în `contract-files`, 4 în
  `service-photos`, 3 în `car_images`, 3 în `test-drive-documents` (masa cărora
  **nici nu există**), 2 în `dealership_assets`, restul câte unul.
- **Copiile de siguranță.** Supabase Free = zero backup-uri. Independent de orice
  decizie de aici, și singura neconformitate deja prezentă (GDPR art. 32 alin. (1)
  lit. c).
