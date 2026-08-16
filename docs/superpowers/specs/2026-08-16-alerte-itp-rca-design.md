# Alerte ITP / RCA — un singur ceas, un singur buton

**Data:** 16 august 2026
**Stare:** design aprobat de owner, gata de plan de implementare

## Ce face modulul, într-o frază

**Îți spune că unei mașini îi expiră ITP-ul sau RCA-ul** — fie că e în stocul
tău, fie că e deja la client. Atât.

Nu programează ITP-uri, nu sună clienți, nu ține costuri. Acelea sunt alte
module sau alte rubrici care există deja.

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

## Ce e stricat azi (măsurat, 16 aug 2026)

### 1. Praguri de culoare care nu se potrivesc

| unde | „atenție" (galben) | „critic" (roșu) |
|---|---|---|
| `src/components/cars/ItpRcaBadge.tsx:21-22` | ≤ 60 zile | ≤ 30 zile |
| `src/components/dashboard/AlertsItpRcaCard.tsx:44-45` | ≤ 30 zile | ≤ 7 zile |
| `supabase/functions/run-automations/index.ts:478,518` (mort) | — | 30 ITP / **14** RCA |

Aceeași mașină, cu ITP la 20 de zile, apare **roșie** pe etichetă și
**galbenă** pe tabloul de bord. Ca două ceasuri în aceeași casă care arată ore
diferite: nu știi pe care să-l crezi, așa că nu-l mai crezi pe niciunul.

Separat de culori, **30 de zile** e și hotarul până unde lista aduce mașini
(`useAlertsPaginated.ts:93,95,108`) — un filtru, nu un prag de severitate.

### 2. Comutatoarele din Setări sunt butoane fantomă

`src/pages/settings/sections/NotificationsSection.tsx:143-144` arată două
comutatoare — „ITP expiră" și „RCA expiră" — pornite din fabrică.

**N-au trimis niciodată nimic.** Verificat pe baza vie: zero rânduri în
`notifications` cu tipurile `itp_expiring` / `rca_expiring`, de când există
produsul. Comutatorul e pe perete, firul nu e legat de niciun bec.

Funcția care ar trimite (`public.check_itp_rca_expiring()`) există și e
scrisă complet, dar niciuna din cele 16 treburi de noapte n-o cheamă. Are și
`AND c.status NOT IN ('sold')` — deci ar sări exact mașinile vândute, adică
fix cazul pentru care owner-ul vrea alerta.

**Nu se leagă firul.** Decizie owner, 16 aug 2026: clopoțelul de notificări
devine alt lucru — un canal prin care PRIMKRON trimite anunțuri către dealeri,
nu un sistem de alarme pe evenimente. Deci modulul ITP/RCA **nu** trimite
notificări.

Consecință: **comutatoarele trebuie scoase din Setări.** Un comutator care nu
face nimic e mai rău decât niciun comutator — omul crede că e anunțat și nu
e.

### 3. Se socotește pe două ceasuri: cel de la Greenwich și cel de la noi

🟥 **Corectare.** O versiune anterioară a acestui spec scria că „cardurile de
sus numără și mașinile vândute, iar lista de dedesubt nu". **E fals** —
verificat în cod pe 16 aug 2026: nici `AlertsKpiCards`, nici
`useAlertsPaginated` nu filtrează după stare când filtrul e pe „Toate".
Amândouă includ vândutele, și numărul de sus se potrivește cu tabelul.

Ce e într-adevăr stricat e altceva, și e mai subtil:

- **Interogările socotesc în ora Greenwich.** `AlertsKpiCards.tsx:18-19` și
  `useAlertsPaginated.ts:66-70` (`buildDateCutoff`) folosesc amândouă
  `toISOString()`.
- **Culorile socotesc în ora calculatorului**, adică ora României:
  `ItpRcaBadge.tsx` cu `differenceInCalendarDays(…, new Date())`.

Vara sunt **trei ore diferență**. Deci în fiecare noapte, între miezul nopții
și ora 3, cele două nu mai spun același lucru: o mașină care intră azi în
fereastra de 30 de zile e încă în afara listei, deși eticheta i-ar da deja
culoare. Alerta întârzie o zi pentru cine se uită noaptea.

Al doilea, mai mic: cardul „ITP Expirate" numără cu `<= azi`, deci bagă și
mașina care expiră **chiar azi**. Pe hârtia mașinii, ITP-ul de azi e valabil
azi.

Amândouă dispar dacă socoteala se face **într-un singur loc, pe un singur
ceas** (D1). Vezi `feedback_ceasul_bazei_e_utc`.

### 4. „Rezervat" arată un client, dar mașina e tot a ta

Coloana `cars.sold_to` e folosită pentru **două** lucruri: cui i s-a vândut
mașina **și** cine a rezervat-o. Se vede în interfață: un Tiguan „Rezervat" cu
un nume în coloana Client.

Dacă „la client" s-ar decide după prezența numelui, ai suna un om să-i spui
despre o mașină pe care încă n-a luat-o.

---

## Designul

### D1 — Un singur ceas, un singur număr: 30 de zile

**Un singur loc** răspunde la întrebarea „data asta cum stă?". Toate ecranele
îl întreabă pe el. Niciun ecran nu mai numără zile pe cont propriu.

Trei stări, aceleași peste tot:

| stare | când | culoare |
|---|---|---|
| **Expirat** | a trecut data | roșu |
| **Expiră curând** | ≤ 30 de zile | galben |
| **În regulă** | peste 30 de zile | fără |

**Un singur prag de 30 de zile, și pentru ITP, și pentru RCA** (hotărât de
owner, 16 aug 2026). Nu se împarte pe tipuri de document.

De ce 30: e deja hotarul listei, e pragul din funcția de notificare din bază,
și e unul din cele două praguri ale etichetei. Se alege numărul cel mai
răspândit, nu se inventează unul nou. Și e fereastra în care omul chiar poate
face ceva.

**🟥 Un singur ceas, la propriu: ora României.** Locul care socotește
folosește ora locală, nu `toISOString()`. Azi, jumătate din cod socotește pe
ora Greenwich și jumătate pe ora noastră (vezi problema 3). O zi de expirare
e o zi de calendar românesc — nu un moment din timp.

**Se renunță la banda galbenă de 60 de zile** de pe etichetă. Un ITP la 45 de
zile nu e o urgență, iar data e oricum scrisă acolo.

**Tabloul de bord nu-și mai alege alte numere** — el doar *filtrează* lista la
„expirat + expiră curând". Pragurile 7/30 dispar; erau un filtru deghizat în
prag.

### D2 — X-ul se lipește de FAPT, nu de mașină

Miezul modulului. X-ul nu înseamnă „ignoră mașina asta pe veci" — înseamnă
**„am văzut treaba asta"**.

**Treaba** = patru lucruri la un loc:

1. **care mașină** (`car_id`)
2. **ce document** (`itp` sau `rca`)
3. **ce dată de expirare** (`data_expirare`)
4. **la cine e** (`la_client`: în stoc / la client)

Se schimbă oricare dintre ele → e **altă treabă** → reapare singură.

Ca la e-mail: apeși „citit" și dispare. N-ai blocat expeditorul — mâine îți
scrie din nou și mesajul nou apare.

**Tabelul de adevăr:**

| ce se întâmplă | rezultat |
|---|---|
| Apeși **X** | dispare din listă ȘI nu se mai numără pe tabloul de bord |
| Se **actualizează** data (document reînnoit) | X-ul vechi nu mai are efect — reapare la 30 de zile de noua dată |
| **Vinzi** mașina pe care dăduseși X în stoc | reapare **imediat** (fereastra e deja deschisă), acum la „La client" |
| Apeși **X** a doua oară, la client | tace definitiv |
| Nu se schimbă nimic | tace definitiv |
| Se **șterge** data (rubrica rămâne goală) | nu mai există alertă — n-ai ce număra fără o dată |
| Data e ștearsă și pusă la loc **identică** | X-ul vechi încă se aplică — e aceeași treabă, nu s-a schimbat nimic |
| Mașina e **ștearsă** | X-ul pleacă odată cu ea (`on delete cascade`) |

**Exemplu pe zile.** Azi 16 aug, mașină în stoc, ITP expiră 5 septembrie:

- **16 aug** — mai sunt 20 de zile → apare, galben, „În stoc"
- **17 aug** — apeși X → dispare, liniște
- **25 aug** — o vinzi lui Ionescu → **reapare în aceeași zi**, „La client",
  cu Ionescu pe rând (mai sunt 11 zile)
- apeși X din nou → tace
- sau ITP-ul se reînnoiește pe 5 sept **2027** → dispare, reapare 5 aug 2027

**De ce reapare la vânzare:** X-ul de dinainte însemna „mașina mea din curte,
mă descurc". Acum e alt om de înștiințat. Public diferit = treabă diferită.

**X-ul liniștește ALARMA, nu ascunde ADEVĂRUL.** Eticheta de pe fișa mașinii
arată în continuare roșu/galben — mașina chiar are ITP-ul expirat, iar cine
deschide fișa trebuie să vadă asta. X-ul scoate rândul din modulul de alerte
și din numărătoarea de pe tabloul de bord. E ca la ceasul deșteptător: îl
oprești, dar ora rămâne ora.

**X-ul e al firmei, nu al omului.** Îl poate apăsa oricine din firmă, și tace
pentru toți. Altfel doi agenți ar vedea liste diferite și n-ar ști care e cea
adevărată. Se reține cine l-a apăsat și când, ca să se poată întreba.

**Apăsat din greșeală: „Anulează", câteva secunde.** X-ul e definitiv, deci un
deget alunecat ar șterge alerta fără întoarcere. După apăsare apare jos un
mesaj — *„Alertă închisă · Anulează"* — care stă câteva secunde. Nu e un ecran
nou și nu e un filtru: e plasa de sub trapez. Fără ea, singura cale înapoi ar
fi să umbli la data din fișa mașinii, adică să strici un act ca să repari o
apăsare.

**Lista se curăță singură.** Cazul de care ne temeam — mașină vândută la care
clientul și-a făcut ITP-ul altundeva și noi n-am aflat — se rezolvă de la
sine: data din baza noastră rămâne veche, nimic nu se mai schimbă, deci după
un X tace pentru totdeauna. **Din acest motiv NU e nevoie de o fereastră de
urmărire post-vânzare** (12/24 de luni) — X-ul face treaba mai simplu.

### D3 — Ce înseamnă „la client"

**Regula, confirmată de owner (16 aug 2026): orice stare în afară de `Vândut`
înseamnă „în stoc".** Disponibil, Rezervat, Conformizare — toate sunt mașini
din curtea ta.

Deci se decide după **starea mașinii** (`cars.status = 'sold'`), **nu** după
prezența unui nume în `sold_to`.

O mașină `Rezervat` are un client pe ea, dar e încă a ta. Nu se sună.

⚠️ Distincția rămâne, dar **doar în logica X-ului** (D2) — în interfață nu
devine filtru (vezi D4). Pe fiecare rând se vede oricum, în coloana Status.

### D4 — Ecranul

Rămâne cel de azi, `/alerte` (`src/pages/alerts/AlertsIndex.tsx`).

**Se adaugă:**
- buton **X** pe fiecare rând, în coloana Acțiuni
- click pe mașină:
  - mașină **vândută** → intrarea de **vânzare** (de acolo vezi contextul
    întreg și intri și pe client, și pe mașină)
  - mașină **în stoc** → fișa mașinii (n-are vânzare)
- pe rândul unei mașini vândute: **„Vândută lui &lt;Client&gt; pe &lt;dată&gt;"**, cu
  numele clientului dus la fișa lui (de unde iei telefonul)

**Se SCOT două filtre** (decizie owner, 16 aug 2026 — o listă, nu un panou de
comandă):
- ❌ „Status mașină: Toate / În stoc / Vândută" (`AlertsFilters.tsx:140-156`) —
  coloana Status de pe fiecare rând spune deja asta
- ❌ „Introdusă de: Oricine / …" (`AlertsFilters.tsx:158-175`) — cine a
  introdus mașina n-are legătură cu expirarea actelor ei

Rămâne căutarea și filtrul ITP/RCA.

**Se repară:** cardurile KPI socotesc pe același ceas ca restul (ora
României), iar „ITP/RCA Expirate" numără cu `< azi`, nu `<= azi` — mașina care
expiră azi e încă bună azi.

**NU se adaugă:**
- ❌ coloană de cost — costurile se pun în formularul mașinii („Alte costuri",
  „Activități RAR"). Nu mai adăugăm o rubrică de completat.
- ❌ butoane „Programează ITP" / „Sună clientul" — nu noi facem ITP-ul.
- ❌ niciun filtru nou.

### D5 — Fără notificări. Tabloul de bord E înștiințarea.

Decizie owner, 16 aug 2026: modulul **nu trimite notificări**. Clopoțelul
devine alt lucru (anunțuri de la PRIMKRON către dealeri).

Deci înștiințarea se face **văzând**, nu primind. Locul unde se vede e cardul
de pe tabloul de bord — primul ecran deschis dimineața. Cardul arată numărul
de mașini cu documente expirate sau care expiră în 30 de zile, și duce în
listă cu o apăsare. Un singur număr, fără despărțiri — la fel ca lista.

**Ce se scoate:** comutatoarele „ITP expiră" / „RCA expiră" din Setări.

Măsurat pe 16 aug 2026, pe toate cele 13 comutatoare din acel ecran: **10 sunt
legate corect** de un declanșator sau de o treabă de noapte (zerourile lor
înseamnă doar că evenimentul nu s-a produs încă). **3 nu sunt legate de
nimic:** „ITP expiră", „RCA expiră" și „Task depășit".

Primele două se scot aici. Al treilea nu e al modulului ăstuia — se
semnalează, nu se repară acum.

**Nimic nu se programează.** `check_itp_rca_expiring()` rămâne neatinsă și
nechemată.

**Textul către client rămâne o amabilitate, nu o somație** — asta rămâne
valabil pentru ce spune omul la telefon: *„Vă expiră ITP-ul pe 14 martie —
dacă nu v-ați ocupat deja, v-am zis din timp."*

---

## Ce se atinge

**Bază de date**
- masă nouă pentru X-uri: `dealership_id`, `car_id` (`on delete cascade`),
  `tip` (itp|rca), `data_expirare`, `la_client`, `inchis_de`, `inchis_la`;
  cheie unică pe (car_id, tip, data_expirare, la_client); RLS pe firmă
- indecșii `idx_cars_itp_expiry` / `idx_cars_rca_expiry` — scot condiția
  `status != 'sold'`. Lista arată de mult și mașinile vândute, dar indecșii
  le exclud, deci pentru exact rândurile care contează pentru motivul #2
  căutarea se face fără index.

**Cod**
- **nou:** un singur loc care socotește starea unei date de expirare
- `ItpRcaBadge.tsx` — folosește locul ăla; pierde banda de 60
- `AlertsItpRcaCard.tsx` — filtrează, nu re-socotește; respectă X-urile
- `useAlertsPaginated.ts` — ascunde X-urile, join vânzare; pierde filtrele
  scoase
- `AlertsList.tsx` — buton X (cu „Anulează"), click-through, „Vândută lui … pe …"
- `AlertsKpiCards.tsx` — același ceas ca restul; „Expirate" cu `< azi`
- `AlertsFilters.tsx` — scoate „Status mașină" și „Introdusă de"
- `CarsIndex.tsx`, `CarsFilters.tsx` — folosesc același loc
- `NotificationsSection.tsx` — scoate „ITP expiră" și „RCA expiră"

**Neatins, deliberat:** `check_itp_rca_expiring()`, tipurile de notificare
`itp_expiring` / `rca_expiring`, orice treabă de noapte.

## Găsit pe drum, NU în acest spec

Două lucruri măsurate pe 16 aug 2026 care nu țin de modulul ăsta, dar trebuie
scrise undeva:

1. **„Task depășit" e tot un buton fantomă.** Funcția `notify_overdue_tasks`
   există, nu e legată de niciun declanșator și de nicio treabă de noapte —
   un paznic angajat care n-a primit tura. Aceeași boală ca la ITP/RCA.
2. **Coloana „e-mail" din Setări → Notificări nu face nimic, la niciunul din
   cele 13 comutatoare.** Bifa se scrie în `profiles.notification_preferences`,
   dar `should_notify()` citește **doar** cheia `in_app`. Nimic, nicăieri, nu
   se uită vreodată la `email`. 13 bife care arată ca o alegere și nu sunt una.

## Cum se probează

1. **Pragul e unul singur** — test care citește codul și se asigură că niciun
   fișier nu-și mai numără singur zilele și că nimeni nu mai folosește
   `toISOString()` ca să afle „ce zi e azi" (cu comentariile tăiate — vezi
   `feedback_testul_care_se_uita_in_oglinda`).
2. **Tabelul de adevăr al X-ului** — un test per rând din D2, inclusiv cele
   trei rânduri de margine (data ștearsă, data pusă la loc identică, mașina
   ștearsă).
3. **Rezervat contează ca „în stoc"** — X-ul pe o mașină `Rezervat` se scrie
   cu `la_client = false`; când mașina trece pe `Vândut`, alerta reapare.
4. **Ceasul** — o mașină care expiră exact azi: nu e „expirată", și e la fel
   socotită la ora 01:00 ca la ora 13:00 (azi, între 00:00 și 03:00, cele două
   nu se potrivesc).
5. **„Anulează" chiar readuce rândul** — apeși X, apeși Anulează, rândul e
   înapoi și nu rămâne nimic scris în bază.
6. **Pe viu** — mașină de probă, se trece prin tot tabelul de adevăr.

## Ce nu putem promite

Nu avem de unde ști dacă clientul și-a făcut ITP-ul altundeva. Data pe care o
ținem e cea de la vânzare. De aceea înștiințarea e o amabilitate, iar X-ul e
la îndemână.
