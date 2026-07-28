# Verificare PF vs PJ, pe fiecare document

> 28 iulie 2026 · 7 verificatori + 45 contestatari (opus 5 / fable 5).
> **18 constatări confirmate, 27 respinse.**
> Date de control complete în baza de test — deci orice gol e bug, nu lipsă de date.


---

## Contract cadru de vânzare-cumpărare

**Persoană fizică.** Corect: toate cele 30 de poziții completabile ies pline (niciuna nu cade pe „—\" și niciuna nu rămâne punctată), cumpărătorul e identificat cu nume, CNP, serie și număr de buletin, adresă și telefon, iar la semnătură apare aceeași persoană — singurul lucru vizibil greșit e prefixul dublat „str. Strada Aviatorilor\" din rândul de adresă.

**Persoană juridică.** Aproape corect: firma ajunge unde trebuie (nicio rubrică de persoană fizică nu e umplută cu firma — blocul scrie „Persoană juridică\", CUI, Reg. Com., sediu și reprezentantul cu funcția, fără să tipărească vreun rând de CNP care nu i se aplică), dar persoana care semnează efectiv nu e identificată cu CNP și buletin deși datele există în bază, iar rubrica de semnătură poartă doar denumirea firmei; se adaugă același prefix dublat „str.\" la sediu.

### Confirmate (2)

#### 1. [MEDIE · ambele] Adresa cumpărătorului iese cu „str." de două ori: „str. Strada Aviatorilor"

**Ce iese pe hârtie.** PF, rândul „Adresa:" → „str. Strada Aviatorilor, nr. 12, bl. A, sc. 2, et. 3, ap. 15, București, jud. București, cod poștal 011853". PJ, rândul „Sediul social:" → „str. Strada Memorandumului, nr. 28, bl. C, sc. 1, et. 4, ap. 7, Cluj-Napoca, jud. Cluj, cod poștal 400114". În ambele cazuri scrie de două ori că e vorba de o stradă („str. Strada …"). Nu e greșeala celui care a completat: câmpul din formular îi arată drept exemplu chiar „Str. Mihai Eminescu", deci îl învață să scrie prefixul, iar documentul îl mai adaugă o dată. La firme e mai rău decât se vede aici: când datele se aduc automat după CUI, în căsuța „Stradă" intră tot textul ANAF („Strada X, Nr. 28, Bl. C"), care apoi se prefixează cu „str." ȘI se dublează cu numărul din căsuța separată — pe datele de control nu s-a putut măsura, fiindcă acolo strada a fost introdusă curat (NEVERIFICAT pe o interogare ANAF reală).

**Dovada.** `src/components/contracts/document-editor/documentVariablesContext.tsx:111 (lipește fix „str. ") vs src/features/customer-form/components/contact/AddressSection.tsx:111 (exemplul din câmp: „Str. Mihai Eminescu") și src/components/customers/CuiLookupStep.tsx:67 + supabase/functions/lookup-cui/index.ts:165-170 (scriu strada+numărul+blocul în aceeași căsuță „Stradă")`

**Reparație.** O singură sursă a prefixului. Cel mai ieftin: scoate „str. " din compunerea adresei și lasă textul așa cum l-a scris omul (exemplul din formular îl cere deja cu prefix), plus curăță ce vine de la ANAF înainte de a-l pune în „Stradă" (fără „Nr. …"/„Bl. …", care au căsuțele lor). Alternativa — scoate prefixul din exemplul formularului și taie-l din datele ANAF — cere și o curățare a rândurilor deja existente, altfel documentele vechi rămân dublate.

#### 2. [MICA · PF] În datele de control, cumpărătorul persoană fizică are exact IBAN-ul dealerului

**Ce iese pe hârtie.** Pe exemplarul PF, în preambul scrie „Cont IBAN: RO49 AAAA 1B31 0075 9384 0000 deschis la Banca Transilvania, Sucursala Cluj-Napoca" (vânzătorul), iar câteva rânduri mai jos, la cumpărător, „Cont IBAN: RO49 AAAA 1B31 0075 9384 0000" — același cont, pentru ambele părți. La PJ nu se întâmplă (firma are IBAN-ul ei, RO12 BTRL …). Nu e un defect de program — resolverul citește corect fiecare rând —, ci datele de test: clientul Andrei Ionescu a fost creat cu IBAN-ul dealerului. Merită reparat înainte de capturi de ecran, altfel arată exact ca un bug.

**Dovada.** `bază de date (SELECT, doar citire): customers.iban pentru 0ed4a256-8549-4205-9847-49fed409f06a este identic cu dealerships.bank_accounts[0].iban pentru 9232710b-4085-4ded-bae7-b5c77d4c4dff; codul care le citește: src/components/contracts/document-editor/documentVariablesContext.tsx:255-263 (client) și :679-682 (dealer)`

**Reparație.** Schimbă IBAN-ul clientului de control cu unul distinct. Nicio modificare de cod.

### Respinse la contestare (4)

- **La firmă, omul care semnează nu e identificat nicăieri cu CNP și buletin, deși datele sunt în bază** — VERDICT: NU REZISTĂ. Faptele invocate sunt reale, dar interpretarea lor ca bug cade — comportamentul e convenția documentului, aplicată simetric ambelor părți, documentată în cod și acoperită de test.

CE IESE PE HÂRTIE (verificat pe datele de control)

PF (Andrei Ionescu) — blocul cumpărătorului din preambul:
„Persoană fizică: Andrei Ionescu / CNP: 1850214123456 / Serie și număr C.I.: RX 654321 / Adresa: Strada Aviatorilor, nr. 12, București, jud. București… / Telefon: 0722111222", apoi rândul 
- **Art. 4.1 îi spune și unei persoane fizice că TVA-ul e „deductibil"** — VERDICT: NU REZISTĂ. Mecanica descrisă e corectă, dar concluzia juridică e greșită — iar „reparația" implicită (ramură pe tipul cumpărătorului) ar strica documentul.

CE SE VEDE PE HÂRTIE (confirmat)
La art. 4.1, cu mașina de control CTRL-POZITIV-01 (în bază: `vat_deductible=true`, `tva_la_marja=false`), iese identic la PF și la PJ: „…la suma de <preț>, TVA inclus deductibil. Cursul valutar…". Chip-ul e `car.vat_regime` (src/templates/defaults/cvcCadru.ts:249) și se rezolvă exclusiv din mașină (
- **Art. 11.4 cere unei firme acordul pentru „datele sale personale"** — NU REZISTĂ. Observația lingvistică e corectă, dar nu e un defect al aplicației.

CE SE VEDE PE HÂRTIE: art. 11.4 iese IDENTIC la PF și la PJ — „…Cumpărătorul își dă acordul ca datele sale personale să fie prelucrate… Test Dealership SRL este înregistrată în registrul de evidență…". Singurul câmp variabil e numele VÂNZĂTORULUI (chip `dealership.company_name`, cvcCadru.ts:438), nu al cumpărătorului. Zero rubrici de completat, zero valori de client, zero „—". Fraza nu citește nimic despre cumpărăto
- **Adresa dealerului se tipărește de trei ori, o dată sub eticheta greșită** — NU REZISTĂ. Faptele brute sunt corecte (adresa dealerului apare de 3 ori prin același chip `dealership.full_address` — cvcCadru.ts:124 „Sediu social", :347 art. 8.3 „punctul de lucru", :462 final „la sediul Vânzătorului" — și iese identic la PF și PJ: „Str. Test Nr. 1, București, București, 400001, Romania", confirmat în bază pentru dealership 9232710b). Dar interpretarea cade pe trei paliere.

(1) „Eticheta greșită" e FALSĂ. Contractul e reproducerea 1:1 a draftului real al partenerului, păstra

---

## Ofertă client

**Persoană fizică.** Practic corect, dar aproape gol: din tot clientul, oferta scrie doar „Andrei Ionescu\" în coloana CUMPĂRĂTOR (fără CNP, fără adresă), niciun chip nu iese greșit și niciunul nu iese „—\"; singura afirmație falsă pentru el este „(TVA inclus deductibil)\", un drept pe care o persoană fizică nu-l are.

**Persoană juridică.** Nu e completă: partea contractantă e scrisă corect („Control Pozitiv Auto SRL\", nu numele reprezentantei), dar persoana care semnează — Maria Georgescu, Administrator — nu apare NICĂIERI pe document, iar CUI-ul și Reg. Com. lipsesc cu totul, deși sunt completate în bază.

### Confirmate (1)

#### 1. [MARE · PJ] La firmă, pe rubrica CUMPĂRĂTOR apare doar firma — omul care semnează nu e nicăieri pe hârtie

**Ce iese pe hârtie.** Blocul de semnături al ofertei are două coloane: „VÂNZĂTOR: Test Dealership SRL" și „CUMPĂRĂTOR: …". La PF scrie „Andrei Ionescu" — corect, partea și semnatarul sunt aceeași persoană. La PJ scrie „Control Pozitiv Auto SRL" și ATÂT: nicăieri pe document nu apare Maria Georgescu, Administrator, adică persoana care pune efectiv semnătura și care angajează firma. Cine primește hârtia semnată nu poate spune cine a semnat-o, nici în ce calitate.

**Dovada.** `src/templates/defaults/specBlocks.ts:168 (blocul de semnături al ofertei) + src/templates/defaults/specBlocks.ts:196-199 (celula cumpărătorului = chip `customer.full_name`) + src/components/contracts/document-editor/documentVariablesContext.tsx:165-171 (full_name → company_name la „business")`

**Reparație.** Celula cumpărătorului are nevoie de un chip care se adaptează: la PF numele persoanei, la PJ „Control Pozitiv Auto SRL, prin Maria Georgescu, Administrator". ATENȚIE la capcană — chip-urile care există deja NU se pot lipi pur și simplu sub nume: `customer.representative` (documentVariablesContext.tsx:293-302) întoarce null la persoană fizică, deci ar tipări „—" pe FIECARE ofertă de PF, iar `customer.representative_name` (:313-323) ar tipări „.....................". Trebuie fie un chip nou (ex. „parte semnatară"), fie unul care la PF întoarce șir gol. Chip-ul `customer.signatory_name` (:172-185), gândit exact pentru „persoana care semnează personal", există și nu e folosit pe ofertă.

### Respinse la contestare (5)

- **„TVA inclus deductibil" se tipărește la fel și persoanei fizice, care nu poate deduce TVA niciodată** — VERDICT: NU REZISTĂ. Partea mecanică a afirmației e corectă (linia iese identic), dar concluzia — că e un defect de tratare PF vs PJ — cade la toate cele trei verificări posibile: sensul frazei, axa pe care ar trebui ramificată, și datele de control înseși.

═══ CE AM CONFIRMAT (autorul are dreptate aici) ═══
Pe hârtie, a treia linie de preț iese IDENTIC pe ambele oferte:
„VALOARE PLATĂ (Pachet beneficii inclus): 23.400 € (TVA inclus deductibil);"
- oferta.ts:2,36 → șablonul „Ofertă" chiar folos
- **Datele tehnice ies ca sloguri din baza de date, nu ca text românesc** — VERDICT: NU REZISTĂ, așa cum e formulată. Afirmația se contrazice singură pe documentele auditate, iar cauza și reparația pe care le propune sunt greșite. Rămâne totuși un defect REAL, dar mai mic și cu altă cauză — îl scriu la final, cinstit.

=== 1. Pe cele două oferte auditate, titlul afirmației e fals prin propriul lui exemplu ===

Cele două oferte de control există și sunt legate de mașina CTRL-POZITIV-01:
  - PF Andrei Ionescu → oferta `bd79a3e2-5f8e-4a14-8a02-8598e65817e5`
  - PJ Control 
- **Oferta nu identifică fiscal cumpărătorul: nici CNP la persoana fizică, nici CUI la firmă** — NU REZISTĂ. Numărătoarea e corectă (am confirmat-o eu în bază: OFR-2026-000011 și 000012 au fiecare exact 1 chip customer — `full_name`; PF → „Andrei Ionescu", PJ → „Control Pozitiv Auto SRL"), dar cele trei premise pe care e construită concluzia cad toate:

1) OFERTA NU E CONTRACT, ȘI APLICAȚIA O SPUNE EXPLICIT. `src/lib/documentTypeGroups.ts:5` — `SALES_CONTRACT_TYPES = ['cvc_cadru','cvc_national']`, oferta lipsește; comentariul de la liniile 27-30 e literal „an ofertă carries a price but is n
- **Rândul-exemplu de la „Pachet Beneficii" e încă neînlocuit pe ambele oferte de control** — NU REZISTĂ. Textul chiar e acolo — dar nu e un bug, e exact starea de DUPĂ reparație, iar autorul a citat drept dovadă chiar liniile care explică de ce e intenționat.

CE E ADEVĂRAT
Am confirmat în bază: pe ambele oferte de control, sub „Pachet Beneficii incluse în preț:", corpul salvat conține rândul „«Înlocuiește cu beneficiile incluse în preț»".
  OFR-2026-000011 — Andrei Ionescu (customer_type „individual")
  OFR-2026-000012 — Control Pozitiv Auto SRL (customer_type „business")
Corpurile sun
- **„(TVA inclus)" e text bătut în cuie, deși dealerul e marcat în bază ca neplătitor de TVA** — VERDICT: NU REZISTĂ. Afirmația se sprijină pe o coloană din bază care nu înseamnă ce crede autorul, numără greșit aparițiile și repune o problemă care fusese deja identificată, măsurată și închisă — exact pe linia care conta.

CE IESE DE FAPT PE HÂRTIE (mașina de control CTRL-POZITIV-01, identic la PF și la PJ)
1. „Preț Listă Autoturism: 24.900 € (TVA inclus);" — sufixul e text fix (specBlocks.ts:140).
2. „Reducere comercială: <reducere> (TVA inclus);" — sufixul e text fix (specBlocks.ts:145). (

---

## Anexa 1 — Specificație autoturism

**Persoană fizică.** Da, în esență corect: singurul câmp sensibil la tipul de client e numele cumpărătorului, iar acolo iese „Andrei Ionescu"; restul documentului e date de mașină, prețuri (24.900€ − 1.500€ = 23.400€) și dată, toate corecte — dar rămân două lucruri care se văd pe hârtie și la PF: scrie „TVA inclus deductibil" unei persoane fizice, care nu deduce nimic, iar fișa tehnică tipărește valorile brute din bază („automata", „fata", „break").

**Persoană juridică.** Nu complet: contractul se încheie cu firma („Control Pozitiv Auto SRL", corect în rubrica CUMPĂRĂTOR), dar anexa nu numește nicăieri persoana care semnează pentru ea (Maria Georgescu, Administrator), deși datele sunt în bază — iar pe exemplarul de control, care n-are contract părinte, titlul iese „ANEXA 1 – Contract: —/—", deci anexa nu spune nici măcar la ce contract se atașează.

### Confirmate (2)

#### 1. [MEDIE · ambele] Anexă fără contract părinte: titlul iese „ANEXA 1 – Contract: —/—"

**Ce iese pe hârtie.** Titlul e „ANEXA 1 – Contract: <nr>/<data>". Exemplarul PF (ANX-2026-000006, legat de CC-2026-000010) iese corect: „ANEXA 1 – Contract: CC-2026-000010/28.07.2026". Exemplarul PJ (ANX-2026-000007) are parent_contract_id NULL în bază, deci iese „ANEXA 1 – Contract: —/—": o anexă la un contract identificat prin două liniuţe. Nu e o particularitate de PJ — se întâmplă oricărei anexe generate „fără contract cadru", flux existent şi intenţionat în aplicaţie; în datele de control a nimerit exemplarul PJ.

**Dovada.** `src/templates/defaults/anexaSpec.ts:41 şi :43 (chip-urile contract.parent_number / parent_date) → src/components/contracts/document-editor/documentVariablesContext.tsx:636-642 (întorc null fără părinte) → src/components/contracts/document-editor/freezeChips.ts:33 (`frozenText: resolved ?? '—'`). Fluxul care creează anexa orfană: src/pages/contracts/DocumentFormPage.tsx:190-197 („Anexă generată fără contract cadru"). Interogare SQL: contracts.parent_contract_id = NULL pe fec4e4fa-1863-4afa-86ef-18eeb5756e22.`

**Reparație.** Când nu există părinte, cele două chip-uri să întoarcă FILL_IN_BLANK („________") în loc de null — exact convenţia partenerului, care în draftul lui are acolo rubrici punctate («........»/«........»), de completat de mână. Atenuare deja existentă: poarta de pre-generare le semnalează înainte de generare (src/components/contracts/document-editor/collectEmptyChips.ts:66), deci dealerul e avertizat; dar dacă merge mai departe, „—/—" ajunge pe hârtie.

#### 2. [MICA · ambele] Blocul de semnături e aliniat cu spaţii, nu cu coloane — singurul şablon rămas aşa

**Ce iese pe hârtie.** Rândul de etichete e „VÂNZĂTOR:" + 78 de spaţii + „CUMPĂRĂTOR:", iar rândul de dedesubt e numele dealerului + 59 de spaţii + numele clientului. Poziţia pe orizontală a numelui cumpărătorului depinde de cât de lat e numele dealerului: la „Test Dealership SRL" cade aproximativ sub eticheta lui, dar la un dealer cu nume mai scurt sau mai lung alunecă vizibil în stânga/dreapta faţă de „CUMPĂRĂTOR:".

**Dovada.** `src/templates/defaults/anexaSpec.ts:91-100 (două paragrafe cu şiruri fixe de spaţii; confirmat şi în body_json-ul salvat al ambelor exemplare). Toate celelalte şabloane folosesc tabelul fără chenar introdus exact pentru asta: src/templates/defaults/specBlocks.ts:190-208 (signatoryCols, comentariu: „space-padding can't align proportional-font columns — user 2026-06-30"), folosit de cvcCadru.ts:467, pvr.ts:127, testDrive.ts:106 şi ofertă (specBlocks.ts:168). PDF-ul păstrează spaţiile literal: api/_pdf/utils/template-engine.ts:286 (`body p { white-space: pre-wrap }`).`

**Reparație.** Înlocuieşte cele două paragrafe cu `signatoryCols()`, ca în restul şabloanelor. NEVERIFICAT: pragul exact de la care rândul se rupe pe două rânduri (n-am randat PDF-ul).

### Respinse la contestare (4)

- **PJ: pe semnătură apare doar firma — persoana care semnează nu e numită nicăieri** — VERDICT: NU REZISTĂ. Faptele invocate sunt exacte, dar concluzia („bug / cumpărătorul PJ rămâne neidentificat") cade la cinci verificări independente.

CE IESE EFECTIV PE HÂRTIE (Anexa 1, ultimul rând)
- PF (Andrei Ionescu): „VÂNZĂTOR: Test Dealership SRL … CUMPĂRĂTOR: Andrei Ionescu"
- PJ (Control Pozitiv Auto SRL): „VÂNZĂTOR: Test Dealership SRL … CUMPĂRĂTOR: Control Pozitiv Auto SRL"
Confirm partea factuală: src/templates/defaults/anexaSpec.ts:99 pune chip('customer','full_name'), iar resolve
- **Regimul TVA se citeşte doar de pe maşină: „deductibil" se scrie şi unei persoane fizice, şi când dealerul nu e plătitor de TVA** — NU REZISTĂ. Partea factuală e corectă (chip-ul `car.vat_regime` citește doar `car.vat_deductible`/`car.tva_la_marja`; în bază dealership.vat_payer=false, car.vat_deductible=true → „TVA inclus deductibil" iese identic la PF și PJ), dar concluzia că e bug cade pe ambele jumătăți.

JUMĂTATEA 1 („deductibil" n-are ce căuta la PF) — demontată de documentul-sursă al partenerului, pe care șablonul îl copiază 1:1: `docs/superpowers/specs/source-documents/Draft_Contract_Cadru_-_Autoturism_rulat.txt:13-15
- **Fişa tehnică tipăreşte valorile brute din bază, nu etichete („automata", „fata", „break")** — VERDICT: NU REZISTĂ (așa cum e formulată). Observația de cod e corectă, dar exemplele, dovada și remediul cad la verificare — iar pentru 2 din cele 4 rubrici comportamentul „brut" e chiar cel corect.

CE E ADEVĂRAT (și rămâne)
Resolverul chiar întoarce coloana nemodificată: documentVariablesContext.tsx:511 (fuel_type), :522 (transmission), :524 (body_type), :526 (drivetrain). Chip-urile chiar stau în tabelul „Detalii Autoturism" al Anexei (anexaSpec.ts:49 → specBlocks.ts:80, :86, :92 și :84), ia
- **Marca apare de două ori, modelul de trei ori** — NU REZISTĂ. Numărătoarea e corectă, calificarea ca defect nu.

CE IESE PE HÂRTIE (date de control, identic PF și PJ): cu CTRL-POZITIV-01 (make="Volkswagen", model="Passat", confirmat în bază) Anexa 1 tipărește (1) centrat sub subtitlu „Volkswagen Passat", (2) în tabel MARCA|Volkswagen și MODEL|Passat, (3) „Dotări (selecție) echipare – Passat:". Am confirmat asta nu doar în cod, ci în șablonul ACTIV din bază (rând global 6b290acd-32ec-4aa1-8233-7a2e0605a5af, is_active=true): exact 2 chip-uri „mak

---

## Anexa 2 — Acord prelucrare date (GDPR)

**Persoană fizică.** Corect în esență: singurul câmp de client din tot documentul, „Nume și Prenume", iese „Andrei Ionescu" — exact persoana care e și parte în contract, și persoană vizată; ce rămâne stricat (data semnării, website-ul, consimțământul care nu ajunge în fișa clientului) nu ține de felul cumpărătorului.

**Persoană juridică.** NU: pe toată anexa nu apare nicăieri „Control Pozitiv Auto SRL" — sub titlul „CLIENT" se tipărește doar „Maria Georgescu", fără firmă, fără CUI, fără Reg. Com. și fără calitatea de Administrator, iar pe exemplarul PJ antetul trimite la „Contractul de Vânzare – Cumpărare —", deci acordul nu se poate lega de nimic.

### Confirmate (1)

#### 1. [MEDIE · ambele] Antetul poate trimite la „Contractul de Vânzare – Cumpărare —"

**Ce iese pe hârtie.** PF (GDPR-2026-000001, legat de contractul cadru CC-2026-000010): „ANEXA NR. 2 la Contractul de Vânzare – Cumpărare CC-2026-000010" — corect. PJ (GDPR-2026-000002, care în bază are parent_contract_id gol): „ANEXA NR. 2 la Contractul de Vânzare – Cumpărare —". Adică o anexă care declară că e anexă la ceva, dar nu spune la ce. Nu e o ramură PF/PJ din cod: aplicația permite explicit anexa fără contract cadru („Anexă generată fără contract cadru", pentru dealerul care a semnat contractul pe hârtie). Măsurat în bază: 1 din 44 de anexe GDPR n-are contract-părinte.

**Dovada.** `src/templates/defaults/gdpr.ts:66-69 (chip-ul din antet) + src/components/contracts/document-editor/documentVariablesContext.tsx:636-637 (fără părinte întoarce nimic) + src/components/contracts/document-editor/freezeChips.ts:34 (nimic → „—" la generare); calea care lasă anexa fără părinte: src/pages/contracts/DocumentFormPage.tsx:190-197`

**Reparație.** Când anexa n-are contract-părinte, chip-ul să întoarcă blancul de completat de mână („________", constanta FILL_IN_BLANK din src/lib/documentFieldMarkers.ts:51) în loc de liniuță — dealerul scrie numărul contractului de pe hârtie. Liniuța afirmă „nu se știe"; blancul spune „se completează aici", și e exact cazul pe care fluxul îl susține.

### Respinse la contestare (7)

- **La firmă, cumpărătorul nu apare nicăieri pe anexă — sub „CLIENT" se scrie doar reprezentantul** — VERDICT: NU REZISTĂ. Descrierea e corectă, diagnosticul e greșit — „golul" reclamat e chiar comportamentul corect, iar „reparația" cerută ar reintroduce un bug deja închis în acest cod.

═══ CE AM CONFIRMAT (autorul n-a inventat și n-a citit un fișier nefolosit) ═══
Am numărat chip-urile: 15 în total, dintre care EXACT UNUL e de client — `customer.signatory_name` (gdpr.ts:262). Restul: 12 de dealer + `contract.parent_number` + `contract.signed_date`. Aritmetica afirmației e bună.
Am verificat și
- **„Data: —" pe majoritatea anexelor, deși dedesubt urmează un rând de semnat de mână** — VERDICT: NU REZISTĂ (pentru „Anexa 2 — Acord prelucrare date (GDPR)", așa cum e formulată).

═══ 1. Pe hârtie, la Anexa 2 GDPR, nu iese NIMIC — niciodată n-a ieșit ═══
Toate cele 44 de anexe GDPR din bază sunt CIORNE (status='draft'); zero sunt generate.
  SQL: `select count(*) filter (where status<>'draft') from contracts where document_type='gdpr' and deleted_at is null` → 0 din 44.
Liniuța „—" nu se naște la afișare, ci EXCLUSIV la apăsarea butonului „Marchează generat", când `freezeChips` sc
- **Bifele de marketing de pe hârtie nu ajung în fișa clientului, iar ce scrie în fișă nu ajunge pe hârtie** — VERDICT: NU REZISTĂ. Faptele tehnice invocate sunt exacte, dar concluzia („bug") e greșită: cele patru căsuțe goale sunt comportamentul CORECT, iar legarea lor de fișa clientului ar strica documentul, nu l-ar repara.

CE SE VEDE PE HÂRTIE (verificat, nu presupus)
La ambii clienți de control, secțiunea „COMUNICĂRI COMERCIALE ȘI MARKETING" tipărește identic:
„Prin bifarea opțiunii de mai jos îmi exprim acordul expres pentru:" urmat de patru rânduri cu pătrat gol — oferte comerciale / promoții și c
- **Firmă fără reprezentant completat ⇒ acord GDPR fără niciun nume** — VERDICT: NU REZISTĂ ca problemă a Anexei 2 (GDPR). Mecanismul descris există, dar argumentul central al afirmației — că există un nume disponibil pe fișă pe care documentul îl ignoră — e greșit, iar „remediul" sugerat ar fi o înrăutățire juridică. În plus, aplicația NU tace: îi spune dealerului pe nume câmpul care va rămâne gol, înainte de generare.

────────────────────────
CE AM CONFIRMAT (afirmația nu e inventată)
1. Pe Anexa 2 singurul chip care ține de client este într-adevăr unul singur: `
- **„Website: —" la orice dealer fără site** — VERDICT: NU REZISTĂ. Mecanismul descris e real, dar diagnosticul („liniuța minte") e greșit, iar premisa pe care se sprijină e inventată și, pentru singurul dealer real din bază, demonstrabil falsă.

CE E ADEVĂRAT (confirmat, ca să nu par că apăr codul degeaba)
- Rândul există și e chipuit: `src/templates/defaults/gdpr.ts:101` — `p(text('Website: '), chip('dealership','website','Website'))`. Nu are ramură PF/PJ, fiindcă e blocul OPERATORULUI (dealerul), nu al cumpărătorului.
- Resolverul întoarc
- **Numele dealerului tipărit de cinci ori pe același document** — NU REZISTĂ. Numărătoarea e corectă (5 apariții reale, identice la PF și PJ — bază confirmă company_name="Test Dealership SRL", city="București", reg_commerce="J40/1234/2026", cui="RO12345678"), dar nu e un defect.

1) FIDELITATE 1:1 CU CIORNA PARTENERULUI. Ciorna reală din care s-a construit șablonul — docs/superpowers/specs/source-documents/Draft_-_Anexa_2_-_Acord_Prelucrare_Date_-_GDPR.txt — conține „HardTech Motors SRL" de exact 5 ori, în exact aceleași 5 poziții: linia 6 (paragraf operator) 
- **„Reprezentant autorizat: ____" rămâne blanc deși CRM-ul știe numele** — VERDICT: NU REZISTĂ ca defect. Faptul brut e adevărat (linia chiar iese goală), dar argumentul pe care stă afirmația — „e asimetric față de client" — se prăbușește la verificare: exact aceeași „asimetrie" există, prin convenție de produs, pe TOATE celelalte foi din pachet.

=== CE E ADEVĂRAT (verificat, nu contest) ===
1. Linia e literalmente goală. src/templates/defaults/gdpr.ts:265 — `p(text('Reprezentant autorizat: __________________'))`, text simplu, fără chip.
2. Nu e doar în cod: șablonul 

---

## Anexa 3 — Proces verbal predare-primire

**Persoană fizică.** Da — pentru persoana fizică documentul e completat corect: toate cele 19 chip-uri se rezolvă, cumpărătorul apare cu nume, CNP, serie/număr C.I. și domiciliu, nimic nu iese „—” și nimic nu rămâne de completat de mână; problemele găsite sunt cosmetice (adresa cu „str. Strada”, cele două formate de dată).

**Persoană juridică.** Aproape — firma e corect tratată ca parte contractantă (CUI, Reg. Com., sediu, reprezentant, fără CNP), dar documentul nu spune pe rândul de semnătură cine a primit efectiv mașina (apare doar „Control Pozitiv Auto SRL”), iar fraza de identificare repetă „în calitate de”, ceea ce poate face reprezentanta să pară cumpărătoare.

### Confirmate (3)

#### 1. [MEDIE · ambele] Două date pe aceeași pagină, în două formate — și pot să nu fie aceeași zi

**Ce iese pe hârtie.** Sus: „Încheiat azi 28.07.2026 la sediul societății noastre Test Dealership SRL…”. Jos: „Predarea s-a efectuat azi 28 iulie 2026 la sediul Test Dealership SRL din București.” Identic la PF și la PJ. Două formate diferite pentru ce ar trebui să fie una și aceeași zi. Mai grav: data de sus e ziua în care documentul e marcat „generat” (se îngheață atunci), nu ziua predării aleasă de agent. Dacă agentul pregătește PV-ul azi pentru o predare de mâine, hârtia se contrazice singură: „încheiat azi 28.07.2026 … predarea s-a efectuat azi 29 iulie 2026”. În draftul partenerului ambele locuri erau data predării.

**Dovada.** `src/templates/defaults/pvr.ts:52 (`contract.today`) vs src/templates/defaults/pvr.ts:117 (`contract.signed_date`); formatele în src/components/contracts/document-editor/documentVariablesContext.tsx:643-644 („dd.MM.yyyy”) vs :633 („dd MMMM yyyy”)`

**Reparație.** Ambele locuri să folosească `contract.signed_date` (data predării, aleasă de agent), cu același format. `contract.today` rămâne potrivit doar acolo unde chiar se cere data emiterii.

#### 2. [MICA · ambele] Adresa clientului se tipărește cu „str.” dublat

**Ce iese pe hârtie.** PF: „domiciliul: str. Strada Aviatorilor, nr. 12, bl. A, sc. 2, et. 3, ap. 15, București, jud. București, cod poștal 011853”. PJ: „sediul: str. Strada Memorandumului, nr. 28, …”. Cuvântul „strada” apare de două ori, o dată prescurtat și o dată întreg, fiindcă în bază câmpul conține deja „Strada …”, iar aplicația mai pune un „str. ” în față.

**Dovada.** `src/components/contracts/document-editor/documentVariablesContext.tsx:111 (`c.street && \`str. ${c.street}\``)`

**Reparație.** La compunerea adresei, dacă valoarea începe deja cu un tip de arteră („Strada”, „Str.”, „Bulevardul”, „Bd.”, „Calea”, „Aleea”, „Șoseaua”…), se tipărește ca atare, fără prefix adăugat. Alternativ (sau în plus) se normalizează la salvarea clientului — dar reparația în resolver acoperă și cele ~toate rândurile deja existente.

#### 3. [MICA · ambele] Adresa dealerului iese cu localitatea de două ori și cu țara în mijlocul frazei

**Ce iese pe hârtie.** De două ori pe aceeași pagină (în prima frază și în blocul „Între:”) iese: „cu sediul în Str. Test Nr. 1, București, București, 400001, Romania”. Localitatea și județul sunt amândouă „București”, deci se repetă, iar „Romania” (fără diacritice, cum e în bază) apare într-un contract intern unde nu-și are rostul.

**Dovada.** `src/components/contracts/document-editor/documentVariablesContext.tsx:667-672 (`dealership.full_address` lipește address+city+county+postal_code+country fără nicio verificare); folosit de src/templates/defaults/pvr.ts:56 și :63`

**Reparație.** La compunere: sari peste județ dacă e identic cu localitatea (cazul municipiilor-județ) și scoate țara când e România. Repetarea adresei în două paragrafe consecutive NU e bug — așa e și draftul partenerului.

### Respinse la contestare (3)

- **La firmă, rubrica de semnătură conține doar numele firmei — nu scrie nicăieri cine a primit efectiv mașina** — VERDICT: NU REZISTĂ. Partea mecanică a afirmației e adevărată (celula „Cumpărător:" conține `customer.full_name`, adică numele firmei la PJ), dar concluzia — „nu scrie nicăieri cine a primit efectiv mașina" — e FALSĂ, dovedit pe documentul real din bază.

═══ CE SE VEDE PE HÂRTIE (PVR-2026-000002, PJ, id 1a86b726-955d-455b-ac11-f44324633a45, corp înghețat citit direct din `contracts.body_json`) ═══

Blocul 5, la ~10 rânduri deasupra semnăturilor („și" → chip `customer.party_identity`), tipărește
- **La firmă, fraza spune de două ori „în calitate de”, iar reprezentanta poate fi citită drept cumpărător** — NU REZISTĂ. Partea factuală e adevărată — formula „în calitate de" chiar apare de două ori în aceeași frază la PJ (pvr.ts:75 adaugă literal „, în calitate de cumpărător." peste segmentul compus la documentVariablesContext.tsx:363-368) — dar paguba invocată, adică „reprezentanta poate fi citită drept cumpărător", cade din trei motive verificate la sursă.

(1) Mecanismul descris nu se produce pe documentul de control. Afirmația spune că a doua formulă vine „imediat după numele reprezentantei". Nu 
- **La persoana fizică nu se tipărește cine a eliberat cartea de identitate, deși e completată în bază** — NU REZISTĂ. Faptele mecanice invocate sunt toate adevărate și le-am confirmat la sursă: PF Andrei Ionescu are `id_issued_by = "SPCLEP Sector 1"` în bază (SQL direct pe `customers`); coloana e adusă în interogare (src/hooks/useContracts.ts:548); e rezolvabilă ca chip separat (documentVariablesContext.tsx:253-254); iar ramura PF a lui `party_identity` tipărește doar seria și numărul (documentVariablesContext.tsx:375 — `C.I.: seria ${c.id_series} nr. ${c.id_number}`). Pe hârtie la PF iese „Andrei I

---

## Contract înstrăinare-dobândire (ITL 054)

**Persoană fizică.** DA, în esență corect: toate rubricile persoanei fizice se completează unde trebuie — numele la „Subsemnatul(a)”, CNP-ul în rubrica C.N.P/C.I.F, buletinul la „identificat prin”, iar rubricile de firmă („Subscrisa”, „reprezentată prin”) rămân punctate, așa cum cere formularul; cu datele de control nu rămâne niciun gol, defectele fiind doar de formă („str. Strada Aviatorilor”, adresa introdusă de „cu sediul în”, sectorul lipsă).

**Persoană juridică.** NU: blocul cumpărătorului amestecă firma cu reprezentanta ei — Maria Georgescu apare în rubrica rezervată persoanei fizice dobânditoare ȘI a doua oară la „reprezentată prin”, buletinul ei se tipărește în rubrica de identificare a firmei (care n-are buletin), iar rubrica proprie a reprezentantului rămâne punctată, deși CNP-ul ei e completat în CRM; corecte sunt doar denumirea firmei la „Subscrisa”, sediul pe rubrici și CUI-ul RO45123208 în rubrica C.N.P/C.I.F.

### Confirmate (5)

#### 1. [MARE · PJ] La firmă, în rubrica rezervată persoanei fizice cumpărătoare se scrie reprezentanta

**Ce iese pe hârtie.** Formularul ITL 054 are, la punctul (2), două rubrici alternative: „Subsemnatul(a)” = cumpărătorul persoană fizică, „Subscrisa” = cumpărătorul firmă. Se completează UNA, cealaltă rămâne punctată. PF (Andrei Ionescu) — corect: „Subsemnatul(a)3: Andrei Ionescu, Subscrisa ..................... cu sediul în ...”. PJ (Control Pozitiv Auto SRL) — greșit: „Subsemnatul(a)3: Maria Georgescu, Subscrisa Control Pozitiv Auto SRL cu sediul în ...”. Din act reiese că ar fi DOI dobânditori — persoana fizică Maria Georgescu ȘI firma — deși mașina se cumpără de firmă, iar Maria Georgescu doar o reprezintă. Actul se depune la organul fiscal local pentru înmatriculare și pentru impozitul auto, unde contează exact cine e dobânditorul. Că regula e cunoscută se vede la punctul (1), unde vânzătorul (tot o firmă) are „Subsemnatul(a)3 ………” lăsat punctat și numai „Subscrisa” completat — cvcNational.ts:103-104. Agravant: 16 din cele 37 de firme din bază n-au deloc reprezentant salvat, la ele rubrica va tipări „—”.

**Dovada.** `src/templates/defaults/cvcNational.ts:147-148 (rubrica „Subsemnatul(a)” primește chip-ul customer.signatory_name, etichetat chiar în șablon „Semnatar (persoană fizică)”); src/components/contracts/document-editor/documentVariablesContext.tsx:172-185 (signatory_name întoarce reprezentantul când customer_type === 'business')`

**Reparație.** Rubrica „Subsemnatul(a)” din (2) are nevoie de un chip propriu, simetric cu customer.company_name (documentVariablesContext.tsx:238-243): la PF întoarce prenume+nume, la PJ întoarce RUBRICA_NEAPLICABILA (puncte). customer.signatory_name trebuie lăsat NEATINS — pe test drive și pe GDPR chiar semnatarul e persoana cerută, deci schimbarea lui ar strica alte documente.

#### 2. [MEDIE · PJ] Numele reprezentantei apare de două ori în aceeași frază

**Ce iese pe hârtie.** PJ: „Subsemnatul(a)3: Maria Georgescu, Subscrisa Control Pozitiv Auto SRL ... reprezentată prin5) Maria Georgescu, în calitate de proprietar/.../administrator/...”. Același om, de două ori, în două calități care se bat cap în cap: o dată ca dobânditor, o dată ca reprezentant al dobânditorului. PF: nicio dublare — „Subsemnatul(a)3: Andrei Ionescu ... reprezentată prin5) .....................”, cea de-a doua rubrică rămâne corect punctată.

**Dovada.** `src/templates/defaults/cvcNational.ts:148 (chip signatory_name) și cvcNational.ts:177-180 (chip representative_name); ambele se rezolvă la representative_first_name + representative_last_name pentru 'business' — documentVariablesContext.tsx:180-184 și 313-323`

**Reparație.** Dispare de la sine odată rezolvată prima constatare: dacă „Subsemnatul(a)” se golește la PJ, numele rămâne o singură dată, acolo unde îi e locul — la „reprezentată prin”.

#### 3. [MEDIE · ambele] Rubricile de adresă necompletate ies „—” în loc să rămână punctate, ca pe formular

**Ce iese pe hârtie.** Cu datele de control (adresă completă la amândoi) rubricile ies corect: PF „str. ..., nr. 12, bl. A, sc. 2, et. 3, ap. 15”; PJ „..., nr. 28, bl. C, sc. 1, et. 4, ap. 7”. Dar pentru un cumpărător care stă la casă și nu are bloc/scară/etaj/apartament, documentul generat tipărește „bl. —, sc. —, et. —, ap. —”. Liniuța înseamnă „nu știm”, ceea ce e o afirmație falsă: omul chiar nu are bloc. Pe formularul tipizat rubrica aceea se lasă punctată — exact cum e lăsată la vânzător, unde șablonul păstrează „bl. ....., sc. ......, et. ..., ap. ...” ca text (cvcNational.ts:114). Măsurat în baza de test: 34 de clienți au strada completată dar niciun bloc, 33 niciun apartament.

**Dovada.** `src/components/contracts/document-editor/documentVariablesContext.tsx:220-227 (building/staircase/floor/apartment întorc null când coloana e goală) → src/components/contracts/document-editor/freezeChips.ts:33 (`frozenText: resolved ?? '—'`); rubricile: src/templates/defaults/cvcNational.ts:161-168`

**Reparație.** Rubricile de formular au nevoie de propriul marcaj: chip-urile de adresă opționale să întoarcă RUBRICA_NEAPLICABILA (punctele) când coloana e goală, nu null. Atenție la efectul secundar dorit: azi poarta de dinaintea generării le raportează ca „goale” (collectEmptyChips.ts:66), ceea ce e corect pentru stradă/număr, dar zgomot pentru bloc/scară — deci separarea „obligatoriu” vs „opțional” trebuie făcută explicit.

#### 4. [MICA · ambele] Eticheta „str.” se dublează cu textul din baza de date: „str. Strada Aviatorilor”

**Ce iese pe hârtie.** PF: „..., str. Strada Aviatorilor, nr. 12, ...”. PJ: „..., str. Strada Memorandumului, nr. 28, ...”. Șablonul scrie literal „str. ”, iar în coloană oamenii scriu tot „Strada ...” (câmpul din formularul de client se numește „Stradă”). În baza de test 55 din 133 de clienți au strada salvată cu prefix (Strada/Str./Bd./Calea/Șos.), deci apare pe ~4 documente din 10. La vânzător problema nu există, fiindcă acolo șablonul folosește un singur chip care înghite eticheta (cvcNational.ts:112). Caz mai urât, specific firmelor: la completarea automată după CUI, TOATĂ adresa returnată de ANAF („Strada X, Nr. 28, Bl. C”) se scrie în coloana `street` — atunci rândul devine „str. Strada X, Nr. 28, Bl. C, nr. —, bl. —, sc. —”.

**Dovada.** `src/templates/defaults/cvcNational.ts:157-158 (text „, satul/sectorul ....................., str. ” + chip customer.street); src/features/customer-form/hooks/useCuiLookup.ts:99 (`form.setValue('street', data.address)`, unde data.address e adresa compusă din supabase/functions/lookup-cui/index.ts:164-170)`

**Reparație.** Fie se scoate „str. ” literal din șablon și se lasă valoarea așa cum a scris-o utilizatorul, fie se curăță prefixul la tipărire. Separat, completarea după CUI ar trebui să nu mai îndese adresa întreagă în rubrica de stradă — asta e însă în afara documentului, o notez ca observație.

#### 5. [MICA · ambele] „satul/sectorul” rămâne punctat chiar și pentru un cumpărător din București

**Ce iese pe hârtie.** PF (domiciliat în București): „..., municipiul/orașul/comuna: București, satul/sectorul ....................., str. ...”. Sectorul lipsește, deși pentru București el decide la ce organ fiscal se plătește impozitul auto — adică exact scopul pentru care se depune acest formular. Nu e un chip nerezolvat: pur și simplu nu există chip, fiindcă nu există coloană. Am verificat în bază: tabela `customers` nu are nicio coloană de sector sau sat (doar `country`). Același gol la PJ, dacă firma e din București.

**Dovada.** `src/templates/defaults/cvcNational.ts:157 (text literal „, satul/sectorul ....................., ”, fără chip) — lipsa coloanei e recunoscută și în comentariul șablonului, cvcNational.ts:141-144`

**Reparație.** E o lipsă de model de date, nu de șablon: are nevoie de o coloană nouă la client (sector/sat) plus câmpul în formularul de client, abia apoi de chip. Depășește documentul — de escaladat ca decizie, nu de cârpit aici.

### Respinse la contestare (2)

- **Buletinul reprezentantei se tipărește în rubrica de identificare a firmei, iar rubrica lui propriu-zisă rămâne punctată** — NU REZISTĂ (redarea e descrisă corect, dar interpretarea „rubrică greșită" cade).

CE E ADEVĂRAT, verificat la sursă:
- PJ tipărește la (2): „… identificat prin B.I./C.I./C.I.P./Pașaport seria RD nr. 112233, C.N.P/C.I.F4 RO45123208 …". `customer.id_full` chiar cade pe `representative_id_series/representative_id_number` la `business` (src/components/contracts/document-editor/documentVariablesContext.tsx:244-252); `formatCui` păstrează RO (:62-67). Datele de control confirmă RD/112233 = Maria Geor
- **La persoană fizică, adresa atârnă gramatical de „Subscrisa ... cu sediul în”** — VERDICT: NU REZISTĂ.

═══ 1. CE SE VEDE PE HÂRTIE (confirmat, cu datele de control) ═══

Descrierea autorului despre ce se tipărește este CORECTĂ. La PF, secțiunea (2) iese:
„(2) PERSOANA CARE DOBÂNDEȘTE Subsemnatul(a)3: Andrei Ionescu, Subscrisa ..................... cu sediul în ROMÂNIA/...................., județul: București, codul poștal: 011853, municipiul/orașul/comuna: București, satul/sectorul ....................., str. Strada Aviatorilor, nr. 12, bl. A, sc. 2, et. 3, ap. 15, identific

---

## Proces verbal test drive

**Persoană fizică.** Aproape corect: toate datele persoanei ies exact unde trebuie (Andrei Ionescu, CNP 1850214123456, „seria RX nr. 654321", permis B123456, mașina completă), dar semnătura dinspre dealer iese „—", iar traseul/durata/kilometrajul de start rămân puncte deși aplicația le cere și le păstrează.

**Persoană juridică.** Nu: datele semnatarului sunt corect luate de la reprezentant (Maria Georgescu, CNP 2900321123456, „seria RD nr. 112233", permis B998877), dar firma — care e clientul din CRM — nu apare NICĂIERI pe hârtie, iar persoana fizică e trecută sub rubrica „Client" și declară „în calitate de client", ceea ce e fals.

### Confirmate (4)

#### 1. [MARE · PJ] La firmă, hârtia nu pomenește firma deloc — sub „Client" apare persoana fizică

**Ce iese pe hârtie.** PF — „Client: / Nume și prenume: Andrei Ionescu" (corect: el ESTE clientul). PJ — „Client: / Nume și prenume: Maria Georgescu", și atât. Nicăieri pe document nu apar „Control Pozitiv Auto SRL", CUI RO45123208, J40/1234/2019 sau sediul din Cluj-Napoca, deși toate sunt completate în bază. Cine citește hârtia înțelege că test drive-ul a fost făcut de Maria Georgescu pe cont propriu; legătura cu firma care e clientul se pierde complet, iar rubrica „Client" conține o persoană care nu e clientul.

**Dovada.** `src/templates/defaults/testDrive.ts:47-57 (blocul „Client" e format doar din signatory_name/cnp/id_full/driving_license) + src/components/contracts/document-editor/documentVariablesContext.tsx:172-185 (signatory_name întoarce reprezentantul la customer_type='business')`

**Reparație.** Adaugă în blocul „Client" un rând de firmă cu chip-ul care există deja pentru exact acest scop: chip('customer','company_name') — la PJ tipărește denumirea, la PF tipărește punctele de rubrică neaplicabilă (documentVariablesContext.tsx:238-243), plus, opțional, chip('customer','cui'). Rândul persoanei rămâne, dar etichetat ca semnatar/conducător auto, nu ca „Client".

#### 2. [MEDIE · ambele] Semnătura dinspre dealer iese „—": „în prezența reprezentantului societății: —"

**Ce iese pe hârtie.** Identic la PF și la PJ: fraza „Testul de conducere se desfășoară în prezența reprezentantului societății: —." și, în tabelul de semnături, coloana „Reprezentant:" goală, cu o liniuță. Pe cele două exemplare de control assigned_agent_id e NULL, deci exact asta se tipărește. Agentul e singurul om al dealerului de pe acest document — nu există alt nume dinspre vânzător, spre deosebire de contractul cadru/PVR/contractul național, care tipăresc reprezentantul legal al firmei.

**Dovada.** `src/templates/defaults/testDrive.ts:103 și :109 (ambele chip('agent','full_name')) → src/components/contracts/document-editor/documentVariablesContext.tsx:702-703 → src/hooks/useDocumentVariablesData.ts:69 (agentul vine din contract.assigned_agent_id) → nerezolvat = „—" prin src/components/contracts/document-editor/freezeChips.ts:34. Câmpul e opțional și fără valoare implicită: src/features/document-form/schema.ts:27 și src/features/document-form/mappers/emptyValues.ts:13. În bază: contracts.assigned_agent_id IS NULL pe TD-2026-000001 și TD-2026-000002.`

**Reparație.** Fie agentul devine obligatoriu pentru test_drive în superRefine (src/features/document-form/schema.ts:175-184, unde deja e o regulă specifică test drive-ului), fie chip-ul cade pe reprezentantul legal al dealerului — chip('dealership','representative_name'), cum fac cvcCadru.ts:136, pvr.ts:67 și cvcNational.ts:122, care e mereu completat („DSADA Owner" în tenantul de test).

#### 3. [MEDIE · ambele] Traseul, durata și kilometrajul de start rămân puncte deși aplicația le cere și le salvează

**Ce iese pe hârtie.** La PF și la PJ, la fel: „Traseu: ..............", „Durată estimată: ..............", „Kilometraj la începutul testului: .............." — trei rânduri punctate, de completat de mână. În aceeași pagină, mai sus, apare „Kilometraj curent: 68.400 km" (din fișa mașinii), deci hârtia are un kilometraj tipărit și unul gol, unul lângă altul. Datele astea se introduc în formularul de document (Traseu, Durată (min), Km Plecare — cu buton de sincronizare din KM-ul mașinii) și se văd în fișa documentului din aplicație, dar niciun chip nu le duce pe hârtie. Pe cele două exemplare de control coloanele sunt NULL, deci acolo punctele ar fi rămas oricum goale — lipsa e structurală, nu de date.

**Dovada.** `src/templates/defaults/testDrive.ts:74-76 (linii punctate fixe; comentariul de la :13-16 recunoaște că „no chips exist for them in v1"). Câmpurile există: src/features/document-form/components/DateTab.tsx:417 (Traseu), :435 (Durată), :454 (Km Plecare) → src/features/document-form/mappers/formValuesToInsert.ts:27-30 → coloanele contracts.test_drive_route/test_drive_duration/test_drive_km_start; se afișează în aplicație la src/components/contracts/DocumentIdentityCard.tsx:259-269. În CHIP_CATALOG nu există niciun chip contract.test_drive_route/duration/km (documentVariablesContext.tsx:897-928 — grupul „Contract" se termină la test_drive_date).`

**Reparație.** Trei chip-uri noi în resolver + catalog (contract.test_drive_route, contract.test_drive_duration → „X min", contract.test_drive_km_start → „X km") și înlocuirea celor trei rânduri punctate cu ele; punctele rămân doar acolo unde valoarea lipsește (chip nerezolvat → „—", semnalat oricum de poarta de pre-generare).

#### 4. [MICA · ambele] Ora test drive-ului se pierde la tipărire, deși formularul o cere obligatoriu

**Ce iese pe hârtie.** Pe hârtie, la ambele: „Încheiat astăzi 20 iulie 2026 la sediul societății Test Dealership SRL…" — doar ziua. În aplicație, aceeași dată se vede cu oră („dd MMM yyyy, HH:mm"), iar în formular câmpul e „Data și Ora *", obligatoriu. Pe un formular de răspundere, intervalul orar e singurul lucru care delimitează perioada acoperită, cu atât mai mult cu cât „Durată estimată" e lăsat punctat.

**Dovada.** `src/components/contracts/document-editor/documentVariablesContext.tsx:645-648 (formatare 'dd MMMM yyyy') vs src/components/contracts/DocumentIdentityCard.tsx:255 ('dd MMM yyyy, HH:mm') și eticheta „Data și Ora *" din src/features/document-form/components/DateTab.tsx:400-405. În bază: contracts.test_drive_date e timestamptz (2026-07-20 00:00:00+00 pe ambele exemplare).`

**Reparație.** Formatare 'dd MMMM yyyy, HH:mm' pentru chip-ul contract.test_drive_date (folosit doar de acest document), sau un chip separat pentru oră dacă se vrea păstrată fraza „Încheiat astăzi …" curată.

### Respinse la contestare (2)

- **Declarația spune „Subsemnatul, în calitate de client" — fals la firmă, la masculin pentru toți** — NU REZISTĂ (afirmația principală cade; rămâne doar un moft de exprimare, nu bugul reclamat).

CE SE VEDE PE HÂRTIE (verificat pe draftul real din bază, nu doar în cod)
Am scos textul documentului „Proces verbal test drive" generat pentru FIRMA de control (contract 5976b0a2-3f93-4858-b4bb-289e54b6445c, client 78baf5fc… = Control Pozitiv Auto SRL). Pe pagină scrie, în ordine: „Client:" (titlu de bloc) → Nume și prenume: Maria Georgescu → CNP: 2900321123456 → Act de identitate: seria RD nr. 112233 
- **Numele agentului se tipărește de două ori, la două rânduri distanță** — VERDICT: NU REZISTĂ. Faptul e real (numele agentului chiar apare de două ori), dar nu e un defect — e forma normală a unui act, copiată din documentele scrise de mână ale partenerului, și e intenționată din prima zi.

CE E ADEVĂRAT DIN AFIRMAȚIE
Chip-ul `agent.full_name` apare exact de două ori pe „Formular Test Drive": în fraza de la src/templates/defaults/testDrive.ts:101-105 și în prima celulă a blocului de semnături (:106-112, prin `signatoryCols({names:[...]})`). Am confirmat că nu e o disc