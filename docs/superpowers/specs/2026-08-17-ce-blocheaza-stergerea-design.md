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
| **Lucrare de service** începută sau făcută (`in_service` / `completed`) | piese montate, garanție — sau mașina e fizic desfăcută în atelier |

**Două** se citesc direct din cheia străină: vânzarea și factura. Există sau nu —
nu trebuie întrebat nimic despre ele.

**Două** depind de **starea** copilului — documentul (`trimis`/`signed`) și
lucrarea de service (`in_service`/`completed`). Alea se scriu ca declanșatoare
explicite, cu motivul în comentariu; vezi secțiunea de arhitectură.

Împărțirea asta nu e un amănunt de implementare: **prima categorie nu poate drifta
niciodată** (cheia străină e chiar regula), a doua trebuie citită și întreținută.
Cu cât sunt mai puține în a doua, cu atât e mai puțin de greșit — de-aia sunt două
și nu zece.

> **Actualizat 17 aug 2026, după livrare.** Al cincilea blocaj era **incidentul de
> test drive deschis**. Ownerul a cerut între timp ca incidentul să iasă complet
> din produs („scoate complet"), și a ieșit — comitarea `70bd7e28`: ecranele,
> masa `test_drive_incidents`, găleata de fișiere, funcția din bază. Rămân **patru**
> blocaje, din care **două** de stare, nu trei. Ce citești mai jos la decizia (4)
> e istoria deciziei, păstrată pentru că explică de ce test drive-ul **nu**
> blochează; partea despre incident e închisă, nu de făcut.

### Ce pleacă odată cu el, numărat în fereastră

Task-uri (**active și închise**) · lead-uri · ciorne și documente generate ·
notițe · rezervări · poze · comunicări · alerte · programări de service
neîncepute · test drive-uri.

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

### Optsprezece chei `SET NULL` care produc orfani — și 43 care sunt corecte

Baza avea **63** de chei `SET NULL` când s-a numărat. Prima numărătoare (7) era
greșită prin lipsă, iar „toate sunt greșite" ar fi greșită prin exces. Împărțite
cinstit:

| Fel | Chei | De ce e corect / greșit |
|---|---|---|
| **Părintele e o PERSOANĂ** (`profiles`, `auth.users`) | 34 | ✅ Corect. Un angajat pleacă din firmă; notița pe care a scris-o **rămâne**, doar autorul devine necunoscut. Nici nu blochezi plecarea unui om pentru că a scris o notiță, nici nu arunci notița. |
| **Copilul e JURNALUL** (`activity_log`) | 3 | ✅ Corect. Jurnalul supraviețuiește tot și nu blochează nimic — asta e treaba lui. Textul „s-a șters mașina X" rămâne citibil și fără mașină. |
| **Legătură spre ea însăși** | 2 | ✅ Corect. Un răspuns la un mesaj șters, un subtask al unui task șters. |
| **Alt domeniu** (abonamente, șabloane, chat) | 4 | ✅ În afara acestei reguli. |
| **🟥 Două entități de business** | **18** | Aici e scurgerea. |

Cele 18:

```
cars           → contracts.car_id                          tasks.related_car_id
               → sales_pipeline.car_id                      test_drives.car_id
               → sales.trade_in_car_id                     ⟵ dispare cu (2)
customers      → tasks.related_customer_id                  received_invoices.customer_id
               → inchideri_alerte_documente.destinatar_id
               → sales.referred_by_customer_id             ⟵ concept mort (recomandările, șterse 14 aug)
contracts      → sales.contract_id                          test_drives.contract_id
sales          → invoices.sale_id                           contracts.sale_id
               → tasks.related_sale_id                      communication_logs.sale_id
               → customer_documents.deal_id
sales_pipeline → sales.pipeline_deal_id
tasks          → communication_logs.task_id
```

> Erau **20** când s-a scris specul. Două au plecat pe 17 aug odată cu
> incidentul de test drive (`test_drive_incidents.car_id` și
> `.service_order_id`) — măsurat după comitarea `70bd7e28`: 20 → 18. A treia,
> `sales.trade_in_car_id`, a plecat tot atunci odată cu mașina la schimb
> (comitarea `826cc91a`): **18 → 17**, și rămân **15 de decis**. Era cea mai
> gravă la bani din toate.

Două dispar singure (trade-in și recomandările), deci rămân **16 de decis**.
Criteriul le decide pe toate — vezi tabelul „Ce se schimbă, cap-coadă".

Ele au produs **31 de înregistrări** care arătau spre o mașină pe care n-o mai
vedea nimeni: 8 comenzi service, 3 vânzări, 7 test drive-uri, 4 lead-uri,
8 rezervări, 1 poză. (Prima scriere zicea „30" — greșeală de adunare a mea;
părțile date sunt cele măsurate și fac 31.)

⚠️ **Măsurătoarea nu se mai reproduce, și e bine că nu se reproduce.** Ea s-a
făcut cât încă existau 4 mașini *ascunse* în coș — rândurile arătau spre ele, iar
pe ecran mașina „nu exista". De când coșul e gol și încuiat (16–17 aug), verificat
azi: **zero** comenzi service, test drive-uri, rezervări sau poze fără mașină; au
rămas **2** legături rupte de-adevăratelea (o vânzare și un lead cu `car_id` gol).
Scurgerea nu era imaginară — era doar mascată de coș, care o amâna.

Cea mai gravă din cele 16: **`invoices.sale_id`**. Ștergi o vânzare și **factura ei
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

> **✅ LIVRAT 17 aug 2026, comitarea `826cc91a`.** Toate cele 5 coloane au plecat,
> plus comutatorul, rubricile din 5 ecrane, câmpurile din scheme și mappere, cele
> 2 funcții din bază și valoarea `'trade_in'` din lacătul lui `sale_type`. Testul
> „e stins" a fost înlocuit cu unul „a plecat de tot", care umblă prin tot `src/`
> — la prima rulare a găsit exact cele 4 fișiere de probă rămase. Scurgerile
> SET NULL între obiecte de business: **18 → 17**.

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

### 4. Test drive-ul nu blochează — niciodată

> **Închis 17 aug 2026, comitarea `70bd7e28`.** Regula finală e cea din titlu:
> **test drive-ul nu blochează niciodată.** Excepția de mai jos — „decât dacă are
> un incident deschis" — a murit odată cu incidentul: ownerul a cerut „haide să
> scoatem din modulul de test drive și service secțiunea de incident, ca să
> simplificăm lucrurile. Scoate complet", și s-a scos: ecranele, masa
> `test_drive_incidents`, funcția din bază, găleata de fișiere. Nu mai există
> incident, deci nu mai există nici blocajul, nici cele trei coloane de închidere
> propuse mai jos, nici butonul „Închide incidentul". **Nimic din blocul de mai
> jos nu e de făcut.**
>
> Îl păstrez fiindcă răspunde la o întrebare care revine: *dar dacă vine poliția
> la 8 luni și întreabă cine conducea?* Răspunsul de acum: dealerul care vrea să
> țină urma unei daune își face **o comandă de service normală** pe mașina
> respectivă — decizia ownerului la întrebarea „ce punem în loc". Comanda de
> service **blochează** de la `in_service` încolo (decizia 5), deci urma chiar
> rezistă. Ce se pierde față de varianta cu incident: numărul de proces-verbal
> și polița de asigurare n-au câmp propriu — se scriu în descrierea comenzii.

**Istoria deciziei (nu se implementează).** Prima variantă aleasă a fost „pleacă
tot, inclusiv incidentul". Cercetarea a scos trei ceasuri care bat peste dealer,
și ownerul a revenit:

- **OUG 195/2002 art. 39** — proprietarul e obligat să comunice poliției, la
  cerere, **cine conducea** vehiculul. Test drive șters = n-ai ce comunica, iar
  amenda rămâne pe firmă (contravenție clasa a IV-a).
- **OG 2/2001 art. 13–14** — procesul-verbal se poate încheia în **6 luni** de la
  faptă și se comunică în încă maximum 2. **O amendă poate ateriza la ~8 luni.**
- **Prescripție** — 3 ani general (Cod civil art. 2517), 2 ani pentru asigurări
  (art. 2519).

Nu e o obligație de arhivare — e **expunere probatorie**. Iar GDPR taie și în
cealaltă direcție: nu e voie nici „păstrăm mereu", ci cere un termen **scris și
motivat**.

**Regula aleasă:** un incident **deschis** blochează. Îl închizi tu când s-a
rezolvat (reparat / plătit / renunțat) — și de atunci nu mai blochează. Decizia
rămâne a omului, nu a unui ceas. Test drive-urile **fără** incident pleacă
odată cu subiectul, ca orice altceva.

🟥 **Asta cere ceva ce nu există azi.** `test_drive_incidents` are descriere, zone
de daună, număr de proces-verbal, poliță, legătură spre comanda de service — dar
**niciun câmp care să spună „s-a rezolvat"**. Trebuie adăugate:

```sql
alter table public.test_drive_incidents
  add column inchis_la        timestamptz,
  add column inchis_de        uuid references public.profiles(id) on delete set null,
  add column motiv_inchidere  text;
```

plus butonul „Închide incidentul" pe ecranul incidentului. **Deschis** înseamnă
`inchis_la is null`. (`inchis_de` e `SET NULL` legitim — părintele e o persoană.)

Azi: 12 făcute · 11 anulate · 4 neprezentări · 6 programate. (Incidentul unic care
exista atunci a plecat odată cu masa, pe 17 aug.)

### 5. Service-ul blochează de la „în lucru" încolo

**Corectat față de prima versiune a specului**, care spunea „orice stare". Norma
industriei blochează pe *emis / activat*, nu pe ciornă — la Salesforce, un
contract `Draft` se șterge, unul `Activated` cere permisiune separată de admin.
Cu regula prea strictă, o comandă deschisă din greșeală devenea de neșters.

| Stare | Ce se întâmplă | De ce |
|---|---|---|
| `scheduled` | 💀 pleacă, numărată în fereastră | e o programare; nimeni n-a atins nimic |
| `in_service` | 🛑 blochează | mașina e desfăcută în atelier |
| `completed` | 🛑 blochează | piese montate, garanție pe lucrare |

Măsurat: service-ul se face **și** pe mașini din stoc (5) **și** pe mașini vândute
(8) — amândouă scenariile sunt reale. Azi: 2 programate · 1 în lucru · 14 închise.

⚠️ Azi baza blochează **orice** stare (`service_orders.car_id` e RESTRICT). Deci
regula asta **nu** se poate scrie într-o cheie străină — intră în lista scurtă de
declanșatoare condiționate de stare, lângă documentul `trimis`.

### 6. Ștergerea în masă arată ce pierzi ÎNAINTE

Cel mai mare risc nu e ștergerea de pe un rând — acolo fereastra arată deja tot.
E cea **în masă, din listă, cu bifă**: bifezi 40 de rânduri dintr-un filtru greșit.

Și exact acolo codul e cel mai slab (măsurat):

- `useTaskMutations.ts:579` — un singur `.delete().in('id', ids)` **fără
  `.select()`**, deci nu știe câte rânduri au căzut. Dacă RLS filtrează jumătate,
  toastul de la `:588` spune totuși „40 task-uri șterse". **Succes fals.**
- `useCarBatchOps.ts:56` — `toast.success` necondiționat → „**0 mașini șterse**"
  afișat ca mesaj verde de succes.
- `TasksIndex.tsx:163` — bucla în masă nu verifică `canDelete`, deși drumul pe un
  rând o face la `:127`.
- **Nicio buclă în masă nu cheamă lista de blocaje înainte.** Toate deschid „Sigur
  doriți să ștergeți N…" și află de la server, rând cu rând, după apăsare.

**Ce se construiește:** fereastra cheamă blocajele pentru toate rândurile
selectate și arată, înainte de apăsare:

```
STERGI 40 DE CLIENTI?
  31 se pot sterge
   9 sunt BLOCATE:  6 au vanzare · 2 au factura · 1 contract semnat
  Odata cu cei 31 pleaca: 47 taskuri, 18 lead-uri, 93 notite, 12 test drive-uri
  Scrie STERGE ca sa confirmi: [______]
```

Plus: mesajul de final spune numărul **real**, iar „0 șterse" nu mai e verde.

**De ce asta și nu un coș de gunoi.** Toate CRM-urile serioase au coș — Salesforce
15 zile, Pipedrive 30, Zoho 60, HubSpot 90 — iar coșul lor **nu apără o ștergere de
un rând, apără o cascadă**. Microsoft, singurul care n-avea, a adăugat unul.

Dar hotărârea ownerului rămâne: **fără coș**, fiindcă un coș pe care nu-l vede
nimeni e o promisiune în șoaptă, iar clienților li se spune explicit că ștergerea
e definitivă. Deci nu punem plasa înapoi — **astupăm gaura peste care era
întinsă.**

⚠️ Faptul care face asta obligatoriu, nu opțional: **Supabase Free = zero copii de
siguranță.** Nu există nicio copie, nicăieri. Un clic greșit pe 40 de rânduri e
definitiv în sensul cel mai strict al cuvântului.

### 7. Un jurnal de ștergeri

Ridicat de cercetare, și e o consecință directă a lui „rândul pleacă de tot": dacă
ștergi rândul, **dispare și dovada că a existat**. Nu poți răspunde nici măcar la
„a fost vreodată clientul X la noi?".

`activity_log` supraviețuiește ștergerii (pointerul se golește, textul rămâne) —
deci mecanismul există. Ce trebuie: fiecare ștergere să scrie acolo **cine, ce,
când și câte** au plecat odată cu ea, înainte de a șterge.

### 8. Un singur cuvânt: „lead"

Tot ce vede omul se aliniază la ce scrie deja în meniu: **„lead"**. Fereastra va
scrie „Ștergi lead-ul *Popescu — Passat*?".

Numele din cod (`Deal`, `sales_pipeline`, `deal_name`) **nu se redenumesc acum** —
ar fi o mișcare mecanică pe ~300 de apariții, fără câștig pentru dealer. Se
aliniază doar textul de pe ecran. Ruta `/pipeline` rămâne (o rută redenumită nu-și
ia mailurile cu ea — [[project_routes_romanian]]).

### 9. Cheile străine SUNT regula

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

Trei, și toate depind de **starea** copilului, nu de existența lui:

1. **Documentul blochează doar dacă a ieșit** (`trimis` / `signed`). Cheia
   `contracts.car_id` nu poate exprima asta.
2. **Documentul care a fost semnat și apoi anulat** rămâne — el e dovada
   corecției (OMFP 2634/2015, Anexa 1, pct. 15). Deja implementat în RPC; trebuie
   mutat și în declanșator, și în ecran (vezi bugul butonului viu).
3. **Comanda de service blochează de la `in_service`** — decizia (5).

(A patra era incidentul de test drive deschis. A plecat pe 17 aug odată cu
incidentul — vezi nota de la decizia 4.)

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

Criteriul aplicat la fiecare dintre cele 16 scurgeri, plus ce era deja corect.

### Ștergi o MAȘINĂ

| Ce e legat | Azi | Devine | De ce |
|---|---|---|---|
| vânzare | 🛑 blochează | 🛑 neschimbat | banii s-au mișcat |
| **comandă service** | 🛑 blochează orice | 🛑 `in_service`/`completed` · 💀 `scheduled` | decizia (5) |
| **contract** | 👻 orfan | 🛑 dacă `trimis`/`signed` · 💀 dacă ciornă | clientul ține o copie |
| **lead** | 👻 orfan | 💀 pleacă | intenție internă |
| **task** | 👻 orfan | 💀 pleacă | notiță internă |
| **test drive** | 👻 orfan | 💀 pleacă | decizia (4) |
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
că test drive-ul în sine nu blochează. Deci `test_drives.customer_id` trece de la
**RESTRICT la CASCADE** — altfel regula s-ar bate cap în cap cu ea însăși: ai putea
șterge mașina cu test drive, dar nu clientul.

Dacă dealerul vrea totuși să țină urma unei daune de la un test drive, o face
printr-o **comandă de service** pe mașina respectivă — iar aia blochează de la
`in_service` încolo (decizia 5). Urma rezistă, fără o masă separată.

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
| task → **comunicări** | 👻 orfan | 💀 pleacă | notiță internă |
| document ciornă | 💀 se șterge | 💀 neschimbat, dar **fără număr** | decizia (3) |
| document `trimis` | 💀 se șterge | 🛑 **doar anulare** | gaură reparată |
| document `signed` | 🛑 doar anulare | 🛑 neschimbat | ✅ deja corect |
| comandă service → **factură** | 🛑 blochează | 🛑 neschimbat | ✅ deja corect |

**Bilanț: 16 `SET NULL` devin ori blocaj (6), ori plecare (10). Zero orfani între
entități de business.** Cele 43 legitime (persoană / jurnal / auto-referință / alt
domeniu) rămân neatinse. (Erau 18 și 12 înainte ca incidentul să iasă din produs
pe 17 aug — cele două chei ale lui erau amândouă în categoria „pleacă".)

---

## Cazuri „what if", rezolvate

| Întrebarea | Răspunsul, și de ce |
|---|---|
| Mașina e **în atelier**, desfăcută. O șterg? | **Nu.** Comanda e `in_service`, deci blochează — decizia (5). O comandă doar `scheduled` (programată, neîncepută) **nu** blochează. |
| Clientul are un task **al altui agent**. | **Pleacă**, dar fereastra scrie al cui e. Munca nu dispare în tăcere; dispare cu știre. |
| Documentul a fost semnat, apoi **anulat**. | **Rămâne.** El e dovada că vânzarea a fost desfăcută. |
| Ciorna a consumat un număr, apoi o șterg. | De acum **nu mai consumă**. Cele 417 vechi își păstrează numerele. |
| Șterg mașina; **contractul ciornă** ce face? | Pleacă odată cu ea, numărat în fereastră. |
| Șterg mașina; contractul e **trimis**? | **Blochează.** Anulează documentul întâi, apoi se poate. |
| Test drive **cu daună nefacturată**. | Pleacă. Dacă vrei să rămână urma, faci o **comandă de service** pe mașină: aia blochează de la `in_service`. |
| Test drive **cu daună facturată**. | **Blochează** — prin factură, nu prin test drive. |
| Adaug mâine o masă nouă legată de `cars`. | Apare **singură** în fereastră. Dacă o pun `SET NULL`, paznicul țipă. |
| Ștergerea întregii firme (90 de zile). | Trece peste toate blocajele, prin `pleaca_toata_firma()`. Neschimbat. |

---

## Buguri găsite de cercetare și confirmate direct

Cinci agenți n-au fost nevoie: doi au ajuns. Ce au raportat a fost **verificat de
mine în cod și în bază** înainte de a intra aici — nimic pe încredere.

### 🟥 Ștergi clientul → scanul buletinului rămâne în depozit

Confirmat citind ambele drumuri:

| | Curăță depozitul? |
|---|---|
| Ștergerea **mașinii** (`useCarMutations.ts:454-474`) | ✅ scoate și pozele (`car_images`), și actele (`customer-files`) |
| Ștergerea **clientului** (`useCustomerMutations.ts:161-174`) | 🟥 **nu scoate nimic** — cheamă RPC-ul și atât |

Rândurile din `customer_documents` pleacă prin CASCADE, **fișierele rămân**. Iar
`DeleteCustomerDialog.tsx:58` scrie „**șterge definitiv** clientul și datele
asociate".

Un client care își cere ștergerea datelor (GDPR art. 17) primește „gata" — și
buletinul lui e încă în `customer-files`. Asta nu e o inconsecvență de text, e o
neconformitate.

### 🟥 Blocajul „vânzarea are plăți" are ieșire pe ușa din spate

`useSalePayments.ts:159` șterge o plată direct din browser. Existența plăților e
blocaj la ștergerea vânzării (`get_sale_delete_blockers`, grupul `payments`). Deci
drumul de ieșire din blocaj e chiar ăsta: ștergi plățile una câte una, blocajul
dispare, ștergi vânzarea.

Nu e greșit că o plată se poate corecta — e greșit că se face **în tăcere**, fără
ca nimeni să spună „tocmai ai scos ultimul lucru care apăra vânzarea asta".

### 🟥 Butonul roșu viu pe documentul semnat-apoi-anulat

`delete_contract_with_cascade` are al doilea refuz (caută `contract_cancelled` /
`contract_reziliat` în `activity_log`), dar ecranul verifică doar
`status === 'signed'` — `DocumentsIndex.tsx:155` și `DocumentDetailPage.tsx:366`.

Pe un document `cancelled` **care a fost semnat**, butonul e viu, fereastra promite
ștergerea, apăsarea dă `23514`. Exact ce comentariul de la `DocumentDetailPage.tsx:363`
spune că voia să evite.

### Restul, confirmate și de reparat pe drum

| # | Ce | Unde |
|---|---|---|
| 1 | Fișierele atașate task-ului rămân în depozit (rândurile cad prin CASCADE, `storage.remove` nu se cheamă niciodată) | `useTaskMutations.ts:326-345` |
| 2 | `onError` care aruncă motivul: `toast.error('Eroare la ștergerea test drive-ului')` — omul nu află niciodată de ce | `useTestDriveMutations.ts:327` |
| 3 | **`hint`-ul din bază nu se afișează nicăieri.** `_paznicul_stergerii` trimite lista, `delete_customer_cascade` o pune în `DETAIL` — singurul loc care citește `.hint` e `useSaleStatus.ts:228`. Lista pe care baza o trimite deja **se pierde pe drum** | toate `onError`-ele de ștergere |
| 4 | `translateDbError.ts:108-111` caută 4 șabloane **englezești**; mesajele paznicilor sunt românești, deci trec netraduse | `src/lib/translateDbError.ts` |
| 5 | Comentariul „FK e SET NULL — anexele supraviețuiesc" mai există într-o **a doua** copie (prima a fost reparată) | `DocumentDetailPage.tsx:591` |
| 6 | Comentariu „Delete dialog — **soft delete**"; e hard delete | `DocumentDetailPage.tsx:577` |
| 7 | Comentariu „Soft-delete a set of cars"; cheamă `delete_car_cascade` | `useCarBatchOps.ts:17` |
| 8 | `delete_customer_cascade` zice în comentariu „customer_documents are blockers now" — `get_customer_delete_blockers` **nu întoarce niciodată** `customer_document`, deci rubrica din `DeleteBlockersList.tsx:70` nu se poate aprinde | în bază |
| 9 | Butonul „Șterge" pe test drive-ul altui agent: viu, duce sigur la eroare. Alte module gardează corect (`CarTestDrivesTab.tsx:322`) | `TestDriveHistoryTable.tsx:271,433` |
| 10 | **A patra copie a regulii**: `CarServiceTab.tsx:318` are fereastra ei proprie de ștergere, fără blocaje și fără impact | `src/components/cars/detail/CarServiceTab.tsx` |

## Ce a confirmat norma industriei

| Decizia | Verdict, cu sursă |
|---|---|
| **Task-ul pleacă, fără deosebire activ/închis** | ✅ **Niciun vendor nu face distincția asta la ștergere.** Salesforce: contul duce cu el „Activities"; Opportunity duce „tasks, events, stage history". HubSpot: restaurarea readuce „*property values, associations, and supported activities*". |
| **Ciorna primește număr la finalizare** | ✅ **Cel mai bine susținut punct din tot specul.** Stripe, textual: *„Invoices that can be deleted (drafts) are only assigned numbers when finalized"*. Legea RO cere **unicitate prin serie**, nu continuitate perfectă — Cod fiscal art. 319 alin. (20) lit. a) + OMFP 2226/2006 art. 5. |
| **Service blochează în orice stare** | 🟥 **Prea strict.** Industria blochează pe emis/activat. Corectat la decizia (5). |
| **Fără coș de gunoi** | ⚠️ Abatere reală de la industrie (toți au: 15–90 zile). Se păstrează ca decizie de produs, dar cazul concret pe care coșul îl apără — ștergerea în masă — se astupă separat. Vezi (6). |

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
