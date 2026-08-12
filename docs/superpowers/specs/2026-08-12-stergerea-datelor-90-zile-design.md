# Ştergerea datelor după 90 de zile fără abonament — specificaţie

**Data:** 12 august 2026
**Hotărât de:** owner, în discuţia din 12 august 2026
**Stare:** aprobat în principiu, aşteaptă revizuirea acestui document

---

## 1. Ce vrem, într-o frază

Un dealer care stă **90 de zile la rând fără abonament activ** îşi pierde datele.
Contul patronului rămâne, ca lead. Între ziua 14 şi ziua 90 îşi poate descărca singur
o arhivă completă din contul lui de pe `primkron.ro`. Primeşte şase e-mailuri, dintre
care trei sunt avertismente contractuale care pleacă întotdeauna.

**Regula numărătorii:** 90 de zile **consecutive**. Orice plată o resetează la zero.

---

## 2. Vocabular

| Termen | Ce înseamnă |
|---|---|
| **Numărătoarea** | Data de la care firma n-are acces (`dealerships.inactiv_din`). `null` = are acces. |
| **Arhiva** | Un ZIP cu tot ce a construit dealerul: date, fişiere şi documente tipărite. |
| **Ştergerea** | Dispariţia firmei şi a tuturor datelor ei, inclusiv conturile agenţilor. |
| **Lead** | Cont de autentificare fără firmă. Ce rămâne din patron după ştergere. |

---

## 3. Constrângeri măsurate (12 aug 2026)

Toate verificate în baza reală, nu presupuse:

1. **64 de mese** din `public` au `dealership_id` (58 obligatoriu). **18 depozite** de fişiere.
2. **Legea 82/1991 art. 25**: documentele financiar-contabile se păstrează **5 ani** de la
   1 iulie al anului următor. Obligaţia e a DEALERULUI, pentru actele lui. Dacă i le ştergem
   fără să i le fi dat, îi distrugem conformitatea.
3. 🟥 **Facturile de abonament ale Primkron nu există ca date.** Se calculează pe loc din
   `subscriptions` + `dealerships` (`_compune_factura_abonament`). Ştergerea firmei ar
   distruge **propria noastră contabilitate**, pe care trebuie s-o ţinem 5 ani.
4. 🟥 **Facturile dealerului se tipăresc la cerere** (`api/generate-pdf.ts`), nu se salvează.
   O arhivă cu rânduri de bază nu-i foloseşte la ANAF — îi trebuie PDF-ul.
5. Anexele, contractele şi şabloanele încărcate stau în 16 mese care au toate
   `dealership_id` — deci sunt prinse automat de regula „citeşte catalogul".
6. Din clipa în care accesul se opreşte, **datele nu se mai schimbă**: nimeni nu mai poate
   intra să adauge ceva. O arhivă făcută pe ziua 14 conţine tot ce exista în ultima zi de
   lucru.

---

## 4. Arhitectura

### 4.1 Numărătoarea

O coloană nouă: `dealerships.inactiv_din timestamptz`.

Două mecanisme, cu roluri **deliberat asimetrice**:

- **Declanşator pe `subscriptions`** — când abonamentul redevine unul cu acces,
  `inactiv_din` se şterge **pe loc**, în aceeaşi tranzacţie cu plata.
- **Treabă zilnică** — pentru firmele fără acces şi cu `inactiv_din` gol, scrie
  `current_period_end` (momentul REAL în care s-a terminat plata), nu ora la care a rulat.

**Regula de siguranţă:** ştergerea data e instantanee, punerea ei poate întârzia.
O treabă ratată nu poate provoca o ştergere, doar o poate amâna. Greşelile cad
întotdeauna de partea în care nu se pierde nimic.

Motivul pentru care nu se poate deduce din starea abonamentului: un dealer inactiv 60 de
zile, care a plătit o lună şi s-a oprit iar, arată identic cu unul oprit ieri.

### 4.2 Arhiva

**Ciclu de viaţă = ciclul numărătorii, decalat cu 14 zile.**

- ziua 14 → se generează, apare în `primkron.ro/cont` la „Arhiva ta"
- plăteşte → numărătoarea se şterge **şi arhiva se şterge cu ea**; secţiunea dispare
- expiră iar → numărătoare nouă, arhivă nouă pe ziua 14, cu tot ce a lucrat între timp
- ziua 90 → se şterge odată cu datele

Nu se refoloseşte niciodată o arhivă veche.

**Conţinut — trei straturi:**

1. **Datele** — un CSV de fiecare masă (se deschide în Excel) + o copie JSON pentru
   câmpurile compuse, pe care CSV-ul le turteşte.
2. **Fişierele** — tot din cele 18 depozite, în foldere cu numele lor.
3. **Documentele tipărite** — PDF-urile de facturi, contracte, anexe şi procese-verbale,
   **generate în clipa arhivării**, plus XML-urile e-Factura. Fără stratul ăsta arhiva e
   inutilă la un control.

Plus un `CITESTE-MA.txt` care explică ce e în fiecare folder.

**Mesele se enumeră din catalogul bazei** („orice masă cu `dealership_id`"), nu dintr-o
listă scrisă de mână. Motivul e măsurat: listele scrise de mână ne-au scăpat printre
degete de şapte ori într-o săptămână. Aşa, un modul nou intră automat în arhivă.

**Evidenţa** (`arhive_dealeri`) ţine o **poză a identităţii**, nu legături:
`dealership_id`, `cui`, `denumire`, `owner_user_id`, `owner_email`, `creata_la`,
`marime`, `numar_fisiere`, `stare`, `cale_storage`. Poză, fiindcă firma dispare pe ziua 90
şi o legătură ar rămâne spre nimic.

**Acces:** doar patronul, verificat pe rol (`owner`), nu pe apartenenţă la firmă — între
ziua 14 şi 90 agenţii încă aparţin firmei şi o verificare de apartenenţă i-ar lăsa să
intre. Fişierul primeşte o adresă semnată generată **la clic**, valabilă câteva minute.
Niciun link de arhivă nu pleacă vreodată prin e-mail.

### 4.3 Ştergerea

Aceeaşi enumerare din catalog. Ordine sigură faţă de cheile străine.

**Se şterge:** toate rândurile din cele 64 de mese, fişierele din cele 18 depozite,
rândul firmei, arhiva, **şi conturile de autentificare ale agenţilor**.

**Supravieţuieşte:** contul de autentificare al patronului (rămâne lead) şi facturile de
abonament ale Primkron — materializate la pasul 0, tocmai ca să nu depindă de firmă.

**Trei porţi, toate obligatorii:**
1. comutator de lansare (`system_settings`), stins până se dovedeşte
2. rulare **în gol** care raportează ce AR şterge, pe mese, fără să atingă nimic
3. nu se şterge decât dacă: 90 de zile împlinite **ŞI** arhiva a fost generată cu succes
   **ŞI** avertismentele de la 83 şi 89 au plecat

Fiecare ştergere scrie un rând de audit care supravieţuieşte firmei.

### 4.4 E-mailurile

**Două categorii, cu reguli diferite:**

- **Recâştigare** (14, 30, 60) — marketing. Au dezabonare şi se respectă.
- **Avertismente** (83, 89, 90) — anunţuri contractuale. **Nu au dezabonare şi pleacă
  întotdeauna.** Altfel cineva se dezabonează la ziua 30 şi îşi pierde datele fără veste.

**Un singur buton principal per mesaj.**

| Ziua | Treaba mesajului | Butonul |
|---|---|---|
| 14 | „Datele te aşteaptă, un clic şi continui." **Arhiva NU se pomeneşte.** | Reia abonamentul |
| 30 | Valoarea, cu cifrele lui: *„cele 47 de maşini, 213 clienţi şi 18 contracte"* | Reia abonamentul |
| 60 | Termenul devine real. **Aici apare prima oară arhiva:** unde o găseşte în cont şi până când e valabilă. | Reia abonamentul |
| 83 | „Mai ai 7 zile. Se şterg datele **şi arhiva**, pe <data>." | Reia abonamentul |
| 89 | „Mâine." Un singur buton, nimic altceva. Repetă data arhivei. | Reia abonamentul |
| 90 | Închidere cinstită: „s-a şters; contul rămâne; poţi începe oricând." | Începe din nou |

🟥 **Arhiva există în cont din ziua 14, dar despre ea vorbim abia din ziua 60.**
Decizia ownerului, şi are un motiv comercial bun: la ziua 14 omul e cel mai uşor de
recâştigat, iar un mesaj despre arhivă concurează cu cel despre reactivare. Cine intră
oricum în cont o găseşte — nu i-o ascundem, doar n-o punem noi pe masă prea devreme.

De la ziua 60 încolo, **fiecare mesaj spune până când e valabilă arhiva**, cu data
scrisă, nu „în curând".

**Butonul e un link magic** (Supabase `magiclink`), valabil **24 de ore**, o singură
folosire, cu întoarcerea la `/plata?plan=<planul lui>`.

De ce link magic şi nu un link simplu: `/plata` se uită la cine e logat în browserul
acela, nu la cine a primit mesajul. Linkul magic face contul corect o **consecinţă**, nu o
verificare — şi scoate şi pasul cu parola. Nu coboară ştacheta: cine are cutia poştală
putea oricum să reseteze parola.

Dacă linkul a expirat, pagina spune asta şi trimite altul dintr-un buton.

**O treabă zilnică** decide „cine ce merită azi", din starea bazei — nu o coadă de
programări. Dacă omul plăteşte pe ziua 40, numărătoarea dispare şi mesajul de la 60 n-are
cui pleca, fără să ştergem noi nimic. Se ţine minte doar ce a plecat deja, ca să nu se
trimită de două ori.

**Măsurăm** (cârligul Resend există deja): ce a plecat, dacă s-a deschis, dacă s-a dat
clic, şi dacă a urmat o plată în 72 de ore. Cu asta afli **care zi aduce banii**.

---

## 5. Ce vede dealerul cât timp are abonament

În CRM, la Setări → Plan, vizibil şi când totul e în regulă:

> Dacă abonamentul rămâne inactiv 90 de zile, datele se șterg definitiv, inclusiv
> conturile echipei. Din ziua 14 fără abonament găsești în contul tău de pe
> primkron.ro o arhivă completă, disponibilă până în ziua 90.

🟥 **Prima formulare spunea „îți poți descărca ORICÂND o arhivă". Era falsă** — şi
falsă exact în felul care ne-a mai costat o dată (textul „datele se păstrează 90 de
zile" de pe ecranul de blocare, şters pe 12 aug fiindcă nimic nu-l susţinea).

Decizia ownerului e că arhiva apare **doar** din ziua 14 de inactivitate şi **dispare
la reactivare**: e o plasă pentru cine pleacă, nu o funcţie de export pentru abonaţi.
Un dealer cu abonament activ n-are nicio arhivă de descărcat, deci nu i-o promitem.

Cine vrea un export cât timp e abonat cere altceva — o funcţie de export propriu-zisă,
care nu e în scopul ăsta.

Pe ecranul de blocare şi pe `/cont`, când e inactiv: ziua exactă şi câte zile mai sunt.

⚠️ **De ce numărătoarea nu se vede în CRM:** ea porneşte abia când accesul se opreşte,
iar atunci omul nu mai poate deschide Setări → Plan. În CRM textul rămâne deci pur
informativ; zilele rămase se arată pe ecranul de blocare şi pe `/cont`, adică fix
acolo unde omul chiar ajunge.

---

## 6. Ordinea de livrare

| | Ce | Distructiv | Stare |
|---|---|---|---|
| **0** | Facturile de abonament pe `/cont` + e-mail | nu | ⚠️ NU mai e blocant — vezi mai jos |
| 1 | Numărătoarea `inactiv_din` + anunţul din Setări → Plan | nu | ✅ livrat |
| 2 | E-mailurile (cele cinci) + linkul magic + măsurătoarea | nu | ✅ livrat, **stins** |
| 3 | Arhiva + „Arhiva ta" pe `/cont` | nu | ✅ livrat, **stins** |
| 4 | Ştergerea, cu comutator şi rulare în gol | **da** | ✅ livrat, **STINS** |

🟥 **Corectură la pasul 0 (12 aug 2026, seara).** Prima măsurătoare a fost pe
jumătate greşită: `admin_genereaza_factura_abonament()` chiar scrie rânduri în
`invoices` + `invoice_lines` (migrarea `20260811145003`). Zero rânduri există
fiindcă butonul a fost apăsat şi a dat eroare — PRIMKRON însăşi n-are
`capital_social` şi n-are cont bancar, iar poarta antetului refuză înainte să
taie un număr. Blocantul nu e cod, sunt două câmpuri în fişa firmei.

**Ce a ieşit la pasul 3, măsurat pe o firmă adevărată** (49 de mese, 3.326 de
rânduri, 75 de fişiere, 85 de documente): două bucăţi de ZIP, 25,7 MB, în 14
secunde. Straturile sunt `date/` (CSV), `date-json/`, `fisiere/` (toate
depozitele) şi `documente/` (pagini tipăribile din corpul îngheţat la semnare).

🟥 **O lipsă cunoscută, scrisă şi în `CITESTE-MA.txt`:** facturile dealerului nu
au copie tipăribilă în arhivă. Sunt ca date (`date/invoices.csv` + liniile lor)
şi ca XML e-Factura (în `fisiere/`), dar nu ca pagină de tipărit. Motivul e că
factura se randează azi doar în interfaţa CRM-ului; o a doua randare pe server ar
fi o copie care derapează. Se rezolvă când factura are un singur loc de randare.

### 🟥 Pasul 0 NU e blocant. Măsurat pe 12 august 2026, seara.

Specificaţia spunea: „fără el, ştergerea distruge contabilitatea Primkron". **Fals.**
Trei măsurători, în tranzacţii date înapoi:

1. Factura de abonament se scrie cu `dealership_id` = **PRIMKRON**, nu dealerul
   (`admin_genereaza_factura_abonament`, migrarea `20260811145003`). Ştergerea filtrează
   după firma care pleacă, deci n-o atinge. Probat: o factură Primkron legată de
   abonamentul unui dealer apare la numărătoarea PRIMKRON (1) şi **nu** la a dealerului (0).
2. `invoices_subscription_id_fkey` e **`ON DELETE SET NULL`**. Abonamentul dispare,
   factura rămâne — se pierde doar săgeata dintre ele.
3. Nici săgeata aia nu duce nicăieri important: linia facturii scrie în clar
   „Abonament Gold — CRM Primkron (12 iulie – 11 august 2026)", iar numele, CUI-ul şi
   adresa clientului sunt COPIATE ca text pe factură.

⇒ Ştergerea poate merge fără pasul 0. Ce rămâne de făcut la pasul 0 e ce voia ownerul
oricum: facturile să se VADĂ pe `primkron.ro/cont` şi să plece pe e-mail. Iar ce
blochează asta azi nu e cod, sunt **două câmpuri goale în fişa PRIMKRON**:
`capital_social` şi contul bancar. Poarta antetului le cere (L31/1990 art. 74) şi
refuză înainte să taie un număr — corect că refuză. Butonul a fost apăsat pe 11 august
la 23:05 şi a dat exact eroarea asta.

Partea care şterge se livrează **ultima**, după ce tot ce avertizează şi protejează
funcţionează deja.

---

## 7. Riscuri şi cum le acoperim

| Risc | Acoperire |
|---|---|
| Arhiva nu încape într-o singură execuţie (dealer mare) | Se face pe bucăţi, reluabil. Se reîncearcă zilnic. **Ştergerea se amână** până reuşeşte. |
| Treaba zilnică nu rulează câteva zile | Punerea numărătorii întârzie (inofensiv). Ştergerea nu se poate declanşa singură. |
| O masă nouă apare şi nimeni nu-şi aminteşte de ea | Enumerarea din catalog o prinde automat, şi la arhivare, şi la ştergere. |
| Ştergem ceva ce nu trebuia | Rulare în gol + comutator + audit. Comutatorul se aprinde abia după ce raportul e citit. |
| Linkul magic ajunge la altcineva | Expiră în 24h, o singură folosire, aceeaşi ştachetă ca resetarea de parolă. Agenţii n-au acces la cutia poştală a patronului, deci calea asta nu există în practică. |

---

## 8. Ce NU facem (YAGNI)

- **Fără arhivă rece pe 5 ani.** Ar însemna un al doilea depozit, reguli proprii şi
  răspundere GDPR pe date pe care nu le mai folosim.
- **Fără linkuri de arhivă în e-mail.** Un secret valabil săptămâni într-o cutie poştală
  e o scurgere care aşteaptă să se întâmple.
- **Fără motor de segmentare.** „Inteligent" aici înseamnă precizie (cifrele lui reale),
  nu maşinărie.
- **Fără coadă de programări.** Starea din bază decide, zilnic.
- **Fără recuperare după ziua 90.** Arhiva a fost disponibilă 76 de zile, în contul lui,
  semnalizată de cinci mesaje.

---

## 9. Cum ştim că e gata

- Rularea în gol raportează, pentru o firmă de probă, exact mesele şi numărul de rânduri
  aşteptate — şi zero pentru mesele excluse.
- O arhivă generată pentru un dealer real de probă se deschide şi conţine toate cele trei
  straturi, inclusiv PDF-urile şi anexele.
- Controlul negativ: un agent autentificat **nu** poate ajunge la arhivă.
- Controlul negativ: o firmă cu 89 de zile de inactivitate **nu** se şterge.
- Controlul pozitiv: o plată la ziua 40 şterge numărătoarea ŞI arhiva, şi opreşte
  mesajele următoare.
- Linkul magic dintr-un e-mail de probă autentifică exact contul destinatarului şi ajunge
  la pagina de plată cu planul lui precompletat.
