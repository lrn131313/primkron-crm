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

### 1. Patru ceasuri care arată ore diferite

| unde | „atenție" | „critic" |
|---|---|---|
| `src/components/cars/ItpRcaBadge.tsx:21-22` | ≤ 60 zile | ≤ 30 zile |
| `src/components/dashboard/AlertsItpRcaCard.tsx:44-45` | ≤ 30 zile | ≤ 7 zile |
| `src/hooks/useAlertsPaginated.ts:93,95,108` | — | 30 zile (filtru) |
| `supabase/functions/run-automations/index.ts:518` (mort) | — | 14 zile (doar RCA) |

Aceeași mașină, cu ITP la 20 de zile, apare **roșie** pe etichetă și
**galbenă** pe tabloul de bord. Ca două ceasuri în aceeași casă care arată ore
diferite: nu știi pe care să-l crezi, așa că nu-l mai crezi pe niciunul.

### 2. Comutatoarele din Setări sunt butoane fantomă

`src/pages/settings/sections/NotificationsSection.tsx:143-144` arată două
comutatoare — „ITP expiră" și „RCA expiră" — pornite din fabrică.

**N-au trimis niciodată nimic.** Verificat pe baza vie: zero rânduri în
`notifications` cu tipurile `itp_expiring` / `rca_expiring`, de când există
produsul. Comutatorul e pe perete, firul nu e legat de niciun bec.

Cauza: funcția care trimite (`public.check_itp_rca_expiring()`) **există**, e
scrisă corect și complet — praguri de 30 de zile, trimite către `owner` și
`agent`, respectă comutatoarele prin `should_notify()`, are pază de 7 zile
contra repetării. Definiție:
`supabase/migrations/20260428240000_notifications_foundation.sql:102-215`.

Dar **niciuna din cele 16 treburi de noapte nu o cheamă.** E o mașină de
spălat instalată, plină, cu ușa închisă. Nimeni n-a apăsat butonul.

### 3. Ecranul se contrazice singur

`src/components/alerts/AlertsKpiCards.tsx:21-26` numără **și** mașinile
vândute. Lista de dedesubt (`useAlertsPaginated`) nu. Cardul de sus spune un
număr, tabelul arată alt număr, pe același ecran.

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

De ce 30: e deja numărul din bază, din filtre și din funcția de notificare —
trei din patru locuri îl folosesc. Se alege majoritatea, nu se inventează un
număr nou. Și e fereastra în care omul chiar poate face ceva.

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
| Apeși **X** | dispare din listă ȘI nu mai trimite notificare |
| Se **actualizează** data (document reînnoit) | X-ul vechi nu mai are efect — reapare la 30 de zile de noua dată |
| **Vinzi** mașina pe care dăduseși X în stoc | reapare **imediat** (fereastra e deja deschisă), acum la „La client" |
| Apeși **X** a doua oară, la client | tace definitiv |
| Nu se schimbă nimic | tace definitiv |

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
și oprește notificarea. E ca la ceasul deșteptător: îl oprești, dar ora rămâne
ora.

**X-ul e al firmei, nu al omului.** Îl poate apăsa oricine din firmă, și tace
pentru toți. Altfel doi agenți ar vedea liste diferite și n-ar ști care e cea
adevărată. Se reține cine l-a apăsat și când, ca să se poată întreba.

**Lista se curăță singură.** Cazul de care ne temeam — mașină vândută la care
clientul și-a făcut ITP-ul altundeva și noi n-am aflat — se rezolvă de la
sine: data din baza noastră rămâne veche, nimic nu se mai schimbă, deci după
un X tace pentru totdeauna. **Din acest motiv NU e nevoie de o fereastră de
urmărire post-vânzare** (12/24 de luni) — X-ul face treaba mai simplu.

### D3 — Ce înseamnă „la client"

Se decide după **starea mașinii** (`cars.status = 'sold'`), **nu** după
prezența unui nume în `sold_to`.

O mașină `Rezervat` are un client pe ea, dar e încă a ta. Nu se sună.

### D4 — Ecranul

Rămâne cel de azi, `/alerte` (`src/pages/alerts/AlertsIndex.tsx`).

**Se adaugă:**
- filtru **În stoc / La client** (nu file separate — aceeași listă, alt public)
- buton **X** pe fiecare rând, în coloana Acțiuni
- click pe mașină:
  - mașină **vândută** → intrarea de **vânzare** (de acolo vezi contextul
    întreg și intri și pe client, și pe mașină)
  - mașină **în stoc** → fișa mașinii (n-are vânzare)
- rândul de la „La client" arată **„Vândută lui &lt;Client&gt; pe &lt;dată&gt;"**, cu
  numele clientului dus la fișa lui (de unde iei telefonul)

**Se repară:** cardurile KPI să numere exact ce numără lista.

**NU se adaugă:**
- ❌ coloană de cost — costurile se pun în formularul mașinii („Alte costuri",
  „Activități RAR"). Nu mai adăugăm o rubrică de completat.
- ❌ butoane „Programează ITP" / „Sună clientul" — nu noi facem ITP-ul.

### D5 — Notificarea: se aprinde firul care există

Aproape nimic de construit.

`check_itp_rca_expiring()` trebuie:
1. **programată zilnic** (o treabă de noapte — azi, din cele 16 treburi
   programate, niciuna n-o cheamă)
2. învățată să **includă și mașinile vândute**. Azi are scris în ea, negru pe
   alb, `AND c.status NOT IN ('sold')` — adică sare exact mașinile pentru care
   owner-ul vrea alerta (motivul #2). Verificat pe baza vie, 16 aug 2026.
   Aceeași condiție e și pe indecși.
3. învățată să **respecte X-ul**

Comutatoarele fantomă din Setări încep atunci să facă ceva.

**Se păstrează notificarea per mașină**, cu pază de 7 zile contra repetării —
e deja construită și funcționează. Nu se face un rezumat zilnic: ar fi cod
nou pentru o problemă pe care X-ul o rezolvă deja. (Dacă se dovedește
zgomotoasă în folosire, se schimbă atunci.)

**Textul către client rămâne o amabilitate, nu o somație:** *„Vă expiră ITP-ul
pe 14 martie — dacă nu v-ați ocupat deja, v-am zis din timp."*

---

## Ce se atinge

**Bază de date**
- masă nouă pentru X-uri: `dealership_id`, `car_id`, `tip` (itp|rca),
  `data_expirare`, `la_client`, `inchis_de`, `inchis_la`; cheie unică pe
  (car_id, tip, data_expirare, la_client); RLS pe firmă
- `check_itp_rca_expiring()` — include vândutele, respectă X-urile
- treabă de noapte care o cheamă
- indecșii `idx_cars_itp_expiry` / `idx_cars_rca_expiry` — scot condiția
  `status != 'sold'`

**Cod**
- **nou:** un singur loc care socotește starea unei date de expirare
- `ItpRcaBadge.tsx` — folosește locul ăla; pierde banda de 60
- `AlertsItpRcaCard.tsx` — filtrează, nu re-socotește
- `useAlertsPaginated.ts` — filtru stoc/client, ascunde X-urile, join vânzare
- `AlertsList.tsx` — buton X, click-through, „Vândută lui … pe …"
- `AlertsKpiCards.tsx` — aceeași socoteală ca lista
- `AlertsFilters.tsx` — filtrul nou
- `CarsIndex.tsx`, `CarsFilters.tsx` — folosesc același loc

## Cum se probează

1. **Pragul e unul singur** — test care citește codul și se asigură că niciun
   fișier nu-și mai numără singur zilele (cu comentariile tăiate — vezi
   `feedback_testul_care_se_uita_in_oglinda`).
2. **Tabelul de adevăr al X-ului** — un test per rând din D2.
3. **Rezervat ≠ vândut** — mașină `Rezervat` cu client nu apare la „La client".
4. **Control negativ pe notificare** — mașină cu X nu produce rând în
   `notifications`; aceeași mașină după schimbarea datei, produce.
5. **Pe viu** — mașină de probă, se trece prin toate cele cinci rânduri ale
   tabelului de adevăr.

## Ce nu putem promite

Nu avem de unde ști dacă clientul și-a făcut ITP-ul altundeva. Data pe care o
ținem e cea de la vânzare. De aceea înștiințarea e o amabilitate, iar X-ul e
la îndemână.
