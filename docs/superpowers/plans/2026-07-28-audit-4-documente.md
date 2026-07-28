# Audit 4 documente — Anexa 1, GDPR, PV predare-primire, CVC național

> 28 iulie 2026 · 12 agenți (opus 5 + fable 5), fiecare constatare verificată
> advers înainte de a intra aici. **55 confirmate, 40 respinse.**
> Sursă: draft-urile partenerului din `/home/lrn/Desktop/PRIMKRON DOCUMENTS`.


---

## 1. Anexa 1 — Specificatie autoturism

**Verdict.** NU e gata de dat unui client real azi. Tabelul de specificații (7×4) e 1:1 cu draftul, chip cu chip, iar 20 din cele 25 de câmpuri galbene au chip corect — partea de date a documentului e solidă. Ce-l blochează sunt trei lucruri care ies TIPĂRITE pe hârtie: (1) sub „Pachet Beneficii incluse în preț" șablonul scrie literal „Lorem ipsum dolor sit amet." — măsurat în baza de date, 42 din 48 de anexe și 51 din 61 de oferte îl poartă acum, iar 3 oferte l-au ÎNGHEȚAT deja la generare; (2) pe linia „VALOARE PLATĂ … (regim TVA)" iese „________" pentru 85 din 98 de mașini, fiindcă cele două bife de regim fiscal sunt amândouă `false` implicit; (3) „Reducere comercială: —" pe cele 14 anexe fără reducere completată, fără ca dialogul de generare să spună ceva, pentru că formatarea de bani întoarce liniuța ca text, nu ca valoare lipsă. Peste ele stă o gaură de date reală: cele 5 rânduri galbene de beneficii din draft n-au nicio sursă în schemă (`contracts.offer_benefits` există din februarie cu 0 rânduri completate, fără chip și fără câmp în formular). Fluxul are un singur blocaj fără ieșire: o anexă ștearsă interzice PENTRU TOTDEAUNA recrearea aceleiași anexe pe același contract cadru. Restul (semnături aliniate cu spații, moștenirea financiară ratată pe calea de auto-legare, pachet necoerent după sincronizarea prețului) sunt reparabile fără decizii de produs.

### Constatări confirmate (16)

#### 1.1 [MARE] „Lorem ipsum dolor sit amet." se tipărește sub „Pachet Beneficii incluse în preț"
*Categorie:* `camp_in_plus` · *Efort:* mediu

`src/templates/defaults/anexaSpec.ts:49` seedează `ul(li(text('Lorem ipsum dolor sit amet.', italic)))` — text simplu, nu chip. Poarta de pre-generare nu-l poate vedea: `collectEmptyChips` (collectEmptyChips.ts:46-47) intră DOAR pe nodurile `contractVariable`, iar `freezeChips` copiază textul verbatim în `body_html`, pe care api/generate-pdf.ts îl tipărește ca atare. Nu există niciun gardian dedicat („lorem" nu apare nicăieri în src/ sau api/ în afara celor două șabloane). MĂSURAT ACUM în bază: 42 din 48 de anexa_spec și 51 din 61 de oferte au „Lorem ipsum" în `body_html`, iar TREI oferte l-au înghețat deja la generare (OFR-2026-000010, OFR-2026-000008, OFR-2026-000024, toate status=generated). Același placeholder e partajat cu oferta prin specBlocks.ts:115.

**Reparație.** Două mișcări, ambele necesare. (a) `src/components/contracts/document-editor/collectEmptyChips.ts` — poarta trebuie să raporteze și textul-placeholder, nu doar chip-urile: marchează bulina seedată cu un atribut (ex. `data-placeholder="beneficii"` pe nodul de listă) și listeaz-o în dialogul „Marchezi documentul ca generat?" alături de câmpurile goale. (b) `src/templates/defaults/anexaSpec.ts:49` + `specBlocks.ts:115` — înlocuiește textul latinesc cu un rând care spune ce trebuie completat în română (ex. „«completează beneficiile incluse în preț»"), ca un document scăpat pe hârtie să nu arate a document de test.

#### 1.2 [MARE] Cele 5 rânduri galbene de beneficii din draft n-au nicio sursă în aplicație
*Categorie:* `date_lipsa_schema` · *Efort:* decizie de produs

Draftul, par. 34-38, are cinci rânduri TOATE galbene (deci câmpuri dinamice, per regula partenerului): „8 ani de la Data Debut Garantie - Baterie + drive unit … sau 192.000km;", „12 Luni sau 20.000 km. – Garantie vehicul de baza;", „Carte Identitate Vehicul & Certificat de Autenticitate incluse in pret;", „Numere Provizorii & RCA – Incluse in pret;", „Detailing interior extins;". Șablonul nu are niciun chip pe toată secțiunea. Sursele candidate sunt fie moarte, fie insuficiente: `contracts.offer_benefits text[]` există din 20260211_add_contract_template_fields.sql:10 și e citită doar de calea veche de PDF (api/_pdf/data/fetchContractData.ts:260) — 0 rânduri completate din 337, zero chip în catalog, zero câmp în `src/features/document-form/`; `cars.warranty_date` / `cars.warranty_km` EXISTĂ și se editează în modulul Mașini (CarDocumentsTab.tsx:199-230) dar sunt completate pe 20 din 98 de mașini și nu pot exprima „12 luni sau 20.000 km" plus garanția separată de baterie; `cars.documents` are chip (`car.documents`) și e completată pe 78 din 98 de mașini, dar acoperă doar rândul cu CIV/Certificat.

**Reparație.** Decizie de produs: firma trebuie să spună dacă beneficiile sunt per MAȘINĂ (atunci: coloană nouă `cars.benefits text[]`, bifată/editată în fila mașinii + chip `car.benefits`, exact tiparul lui `car.documents`) sau per DOCUMENT (atunci: se învie `contracts.offer_benefits`, câmp în `src/features/document-form/` + chip `contract.offer_benefits`). Până la răspuns nu se poate alege — a ghici înseamnă a scrie a doua coloană moartă în același loc.

#### 1.3 [MARE] Regimul TVA iese „________" pe hârtie pentru 85 din 98 de mașini
*Categorie:* `bug_flux` · *Efort:* mediu

Linia de plată a anexei e `chip('car','vat_regime')` (anexaSpec.ts:75). Resolver-ul (documentVariablesContext.tsx:422-429) întoarce FILL_IN_BLANK când `vat_deductible` și `tva_la_marja` coincid — corect ca principiu (a afirma un drept de deducere inexistent e expunere fiscală). Problema e că starea „ambele false" e IMPLICITĂ, nu excepțională: `src/features/car-form/schema.ts:79` are `vat_deductible: z.boolean().default(false)`, iar `tva_la_marja` e tot bifă independentă. MĂSURAT: 85 mașini cu (false,false), 12 cu (true,false), 1 cu (false,true). Deci pe 87% din parc anexa tipărește „VALOARE PLATĂ (Pachet beneficii inclus): 21.600€ (________);". Poarta de completitudine îl semnalează (hasFillInBlank), dar nu blochează — se poate genera peste avertisment.

**Reparație.** `src/features/car-form/components/pricing/PricingTab.tsx` + `src/features/car-form/schema.ts` — cele două bife independente devin O alegere obligatorie („TVA deductibil" / „TVA la marjă"), fără valoare implicită, astfel încât o mașină nouă să nu poată intra în stoc cu regimul nedeclarat. Backfill-ul celor 85 de mașini existente e decizie a firmei (contabilul stabilește regimul), dar UI-ul trebuie reparat oricum, altfel se adaugă mașini noi în aceeași stare.

#### 1.4 [MARE] O anexă ștearsă blochează DEFINITIV recrearea aceleiași anexe pe același contract cadru
*Categorie:* `bug_flux` · *Efort:* mic

Indexul unic `contracts_parent_annex_uniq` (supabase/migrations/20260611120100_document_module_foundations.sql:12-14) are predicatul `WHERE parent_contract_id IS NOT NULL AND status <> 'cancelled'` — fără `deleted_at IS NULL`. Ștergerea e însă SOFT: `delete_contract_with_cascade` face doar `UPDATE contracts SET deleted_at = now()` (20260611120200_db_functions_new_type_slugs.sql:985-990). Deci rândul șters rămâne în index și respinge orice Anexa 1 nouă pe acel cadru, la infinit. Ieșirea propusă de UI e falsă: `DocumentFormPage.tsx:137-158` prinde eroarea, rezolvă documentul cu care s-a ciocnit prin `findExistingAnnex` (care oglindește intenționat indexul, fără filtru `deleted_at` — comentariul din useContracts.ts:719-724 recunoaște singur „looks like a constraint bug") și oferă butonul „Deschide" către el; dar interogarea de detaliu filtrează `deleted_at IS NULL` (useContracts.ts:563), deci butonul duce în gol. Nu s-a produs încă în tenantul de test (0 anexe soft-șterse), dar calea e neîndoielnică și fără ieșire din interfață.

**Reparație.** Migrare nouă: se recreează indexul cu `WHERE parent_contract_id IS NOT NULL AND status <> 'cancelled' AND deleted_at IS NULL` și se aliniază filtrul din `findExistingAnnex` (src/hooks/useContracts.ts:~730) plus comentariul lui. Verifică întâi că nu există deja perechi (parent, tip) duplicate printre rândurile vii — indexul nu se creează altfel.

#### 1.5 [MEDIE] „Reducere comercială: —" pe hârtie când reducerea nu e completată, fără niciun avertisment
*Categorie:* `bug_flux` · *Efort:* mic

`formatContractPriceEUR` întoarce ȘIRUL '—' pentru null (`src/lib/contractFieldFormat.ts:46`), iar `sale.discount` trece prin el (documentVariablesContext.tsx, `case 'sale.discount': return money(contract.discount ?? null)`). `collectEmptyChips` decide pe `resolved == null || hasFillInBlank(resolved)` (collectEmptyChips.ts:59) — '—' nu trece niciunul dintre teste, deci dialogul de generare tace. MĂSURAT: 14 din 48 de anexa_spec au `discount` NULL, deci tipăresc „Reducere comercială: — (TVA inclus);" în mijlocul unui bloc aritmetic care în draft se închide (21.900 − 300 = 21.600). În plus e inconsecvent: alte 33 de anexe au discount = 0 și tipăresc „0€" pentru exact aceeași realitate („nu s-a dat reducere").

**Reparație.** `src/components/contracts/document-editor/documentVariablesContext.tsx`, cazul `sale.discount`: `return money(contract.discount ?? 0)`. Blocul „Preț Listă − Reducere = VALOARE PLATĂ" e un rezultat CALCULAT — excepția documentată de la regula „zero pe bani = nesetat" — iar o reducere absentă este zero, nu necunoscut. Efect: cele 14 anexe fără reducere tipăresc „0€" și aritmetica se închide, iar cele 33 cu zero rămân neschimbate.

#### 1.6 [MEDIE] Blocul de semnături e singurul rămas pe aliniere cu spații — numele clientului fuge de sub „CUMPĂRĂTOR:"
*Categorie:* `bug_flux` · *Efort:* mic

`src/templates/defaults/anexaSpec.ts:87-96` aliniază cele două coloane cu șiruri literale de spații. Toate celelalte cinci șabloane au trecut pe `signatoryCols()` — tabelul fără chenar introdus exact pentru asta (cvcCadru.ts:467, pvr.ts:127, testDrive.ts:106, oferta prin specBlocks.ts:163). Motivul e scris în specBlocks.ts:166-176: cu font proporțional, spațiile nu pot alinia coloane, fiindcă numele firmei e mai lat decât „VÂNZĂTOR:", deci numele cumpărătorului se deplasează. PDF-ul păstrează spațiile (`body p { white-space: pre-wrap }`, api/_pdf/utils/template-engine.ts), deci defectul se vede exact așa pe hârtie. Nu e o decizie: niciun commit pe anexaSpec.ts n-a atins blocul după introducerea lui `signatoryCols` pe 2026-06-30.

**Reparație.** `src/templates/defaults/anexaSpec.ts` — se importă `signatoryCols` din './specBlocks' și se înlocuiesc liniile 87-96 cu `signatoryCols()`. Valorile implicite („VÂNZĂTOR:"/„CUMPĂRĂTOR:" + chip firmă / chip nume client) sunt exact ce are anexa acum. Reseed obligatoriu al șabloanelor după modificare.

#### 1.7 [MEDIE] Anexa creată singură și auto-legată la un cadru existent nu moștenește cifrele cadrului
*Categorie:* `cross_sync` · *Efort:* mediu

Ramura (b) din `src/pages/contracts/DocumentFormPage.tsx:119-136` găsește cadrul abia la submit și creează anexa cu `{ ...data, parent_contract_id: parent.id }` — adică valorile FORMULARULUI. În modul creare, `list_price` se hidratează de pe MAȘINĂ (`DateTab.tsx:94-95`), iar `discount` pornește gol (`emptyValues.ts:21`). Pachetul creat cu bifele face invers, explicit și cu comentarii care explică de ce (useContractMutations.ts:385-410 moștenește sale_price, signed_date, discount, down_payment, payment_method, list_price_at_signing — „a patra oară aceeași listă"). Rezultat pe hârtie: cadrul spune 21.600 cu reducere 300, iar anexa legată de el spune „Preț Listă 21.900 / Reducere — / VALOARE PLATĂ 21.900" — exact contradicția pe care moștenirea a fost scrisă s-o împiedice.

**Reparație.** `src/pages/contracts/DocumentFormPage.tsx`, ramura (b): după `findMostRecentAnnexParent`, suprascrie din părinte același set de câmpuri ca `useCreateContractPackage` (sale_price, discount, down_payment, payment_method, list_price_at_signing, signed_date, assigned_agent_id). Ideal, lista să fie extrasă într-un singur loc partajat cu useContractMutations.ts:385-410, ca a cincea repetare să nu mai fie posibilă.

#### 1.8 [MEDIE] Sincronizarea prețului rescrie cadrul dar refuză anexa — pachetul rămâne cu două cifre diferite
*Categorie:* `cross_sync` · *Efort:* decizie de produs

`apply_contract_sync` (supabase/migrations/20260727022527_contract_sync_writes_price_column.sql:51) declară `v_breakdown_types := ARRAY['oferta','anexa_spec']` și, la :88, sare peste ele cu motiv explicit. `cvc_cadru` NU e în listă, deci cadrul semnat se actualizează. Refuzul în sine e corect (rescrierea doar a valorii de plată ar lăsa 21.500 − 300 = 20.000 pe anexă), iar `useContractSync.ts:196-206` avertizează cinstit — dar rezultatul e un pachet în care cadrul are prețul nou și Anexa 1 pe cel vechi, iar toast-ul cere „Reemite documentul" fără să existe vreun buton sau flux de reemitere a unei anexe generate.

**Reparație.** Decizie de produs între două căi coerente: (a) se adaugă `cvc_cadru` la `v_breakdown_types` — nimic din pachet nu se mai schimbă tăcut și dealerul reemite tot pachetul; (b) se construiește fluxul lipsă: acțiune „Reemite anexa cu prețul nou" pe documentul blocat, care duplică anexa în ciornă cu valorile actualizate. Nu se poate alege fără să știm dacă firma acceptă reemiterea unui document deja trimis clientului.

#### 1.9 [MICA] Corectarea datelor financiare pe cadrul-ciornă nu atinge anexele deja create
*Categorie:* `cross_sync` · *Efort:* mediu

Moștenirea din useContractMutations.ts:385-410 se aplică EXCLUSIV la creare. `useUpdateContract` (useContractMutations.ts:458-560) scrie doar rândul lui. Deci după ce agentul corectează prețul de listă sau reducerea pe contractul cadru încă în ciornă, Anexa 1 ciornă continuă să poarte copiile vechi (`sale_price`, `discount`, `list_price_at_signing` sunt COLOANE pe rândul anexei, nu citiri live din părinte), fără niciun avertisment. Pe hârtie: două documente din același pachet, cu prețuri diferite.

**Reparație.** `src/hooks/useContractMutations.ts`, `useUpdateContract`: când documentul e `cvc_cadru`, iar câmpurile financiare/`signed_date` se schimbă, propagă aceleași valori către anexele CIORNE ale lui (`parent_contract_id = id AND status = 'draft' AND deleted_at IS NULL`) — anexele generate/semnate se lasă neatinse, ca la sincronizarea de preț. Minim acceptabil: un avertisment în formular care enumeră anexele rămase în urmă.

#### 1.10 [MICA] Anexa „fără contract cadru" iese cu titlul „ANEXA 1 – Contract: —/—" și nu are unde fi completat
*Categorie:* `bug_flux` · *Efort:* mediu

Fluxul e susținut explicit (dealerul a semnat cadrul pe hârtie): `DocumentFormPage.tsx:185-199` creează anexa cu `parent_contract_id: null`. Titlul șablonului e însă construit din `chip('contract','parent_number')` + `chip('contract','parent_date')` (anexaSpec.ts:38-42), care se rezolvă din părinte (documentVariablesContext.tsx:572-578) — null aici. Poarta de completitudine LE SEMNALEAZĂ corect, dar e un avertisment fără ieșire: nu există niciun câmp în formular pentru numărul și data contractului de hârtie. Există deja o astfel de anexă în bază (1 din 48 fără părinte).

**Reparație.** `src/features/document-form/` — la alegerea „fără contract cadru" se cer numărul și data contractului extern, stocate în `contracts.contract_data` (ex. `external_parent_number` / `external_parent_date`); resolver-ul `contract.parent_number` / `parent_date` din documentVariablesContext.tsx:572-578 cade pe ele când nu există părinte.

#### 1.11 [MICA] „Dotări (selecție) echipare – «Model»:" — numele modelului iese neîngroșat, în draft e bold
*Categorie:* `text_juridic` · *Efort:* mic

Draftul, par. 43: TOATE run-urile sunt BOLD, inclusiv „Model " + „3" (verificat cu extractorul: `'Model ' BOLD 10.0pt`, `'3' BOLD 10.0pt`). În șablon, `anexaSpec.ts:80-84`, eticheta și „:" poartă `bold`, dar `chip('car','model','Model')` de la linia 82 nu primește `{ bold: true }`. CSS-ul de PDF forțează `font-weight: inherit !important` pe orice chip și e bătut doar de `[data-contract-variable][data-bold="true"]` (api/_pdf/utils/template-engine.ts, regulile de chip), deci `<strong>`-ul din jur nu ajunge la el. Cele trei chip-uri de preț de deasupra au `{ bold: true }` corect. Aceeași scăpare în ofertă (specBlocks.ts:155).

**Reparație.** `src/templates/defaults/anexaSpec.ts:82` și `src/templates/defaults/specBlocks.ts:155` — `chip('car','model','Model', { bold: true })`. Reseed șabloane.

#### 1.12 [MICA] Linia de identificare a mașinii de sub titlu n-are versiunea (trim) și nu e îngroșată
*Categorie:* `camp_lipsa` · *Efort:* mic

Draftul, par. 1: o linie punctată pe toată lățimea, galbenă și BOLD, imediat sub titlu. Poziția și formatul sunt identice cu ale draftului de Ofertă, unde aceeași linie e completată cu „TESLA Model 3 Standard Range - RWD" (verificat cu extractorul pe Oferta autorulat-PHASE1DONE.docx, par. 0). Oferta CRM redă acea linie ca make + model + trim (`oferta.ts:27-34`), Anexa 1 doar make + model, fără bold (`anexaSpec.ts:45`). `cars.trim` e completat pe 87 din 98 de mașini, deci nu e un câmp gol.

**Reparație.** `src/templates/defaults/anexaSpec.ts:45` — se adaugă `text(' ')` + `chip('car','trim','Versiune')` și se marchează cele trei chip-uri cu `{ bold: true }`, ca linia să arate ca în draft. Reseed șabloane.

#### 1.13 [MICA] Poarta de completitudine e oarbă la TOATE chip-urile de bani, nu doar la reducere
*Categorie:* `bug_flux` · *Efort:* mic

Aceeași cauză ca la reducere: `formatContractPriceEUR` întoarce '—' ca string (contractFieldFormat.ts:46), iar `collectEmptyChips` testează `resolved == null || hasFillInBlank(resolved)` (collectEmptyChips.ts:59). Deci `car.list_price` și `sale.sale_price` pot îngheța ca „—" fără un cuvânt în dialog, contrar promisiunii din propriul docstring („Lists the chips that freezeChips is about to freeze as «—»"). Pe documentele NOI riscul e acoperit din altă parte — `anexa_spec` e în `PRICE_REQUIRED_DOC_TYPES` (documentTypeGroups.ts:50-55) și schema cere `list_price > 0` (schema.ts:108-120) — de aceea severitatea e mică; rămâne descoperit pe rândurile vechi și pe orice cale care ocolește formularul.

**Reparație.** Fie `money()` întoarce `null` la valoare lipsă și `freezeChips` pune liniuța (curat, dar atinge toate documentele), fie `collectEmptyChips` primește lista chip-urilor de bani și tratează '—' venit de la ele ca gol. A doua e mai puțin invazivă.

#### 1.14 [MICA] Dialogul de ștergere promite că anexele „devin independente" — nu se întâmplă
*Categorie:* `text_juridic` · *Efort:* mic

`src/components/contracts/ContractAnnexesDeleteNotice.tsx:8-13,42-45` scrie: „Anexele nu vor fi șterse — rămân documente de sine stătătoare, fără legătura cu contractul cadru", bazându-se pe FK `ON DELETE SET NULL` (20260611120100:4-6). Dar ștergerea e SOFT (20260611120200:985-990), deci FK-ul nu se declanșează niciodată: `parent_contract_id` rămâne setat, iar chip-urile `contract.parent_number`/`parent_date` continuă să se rezolve, fiindcă interogarea părintelui din `src/hooks/useDocumentVariablesData.ts:98-104` nu filtrează `deleted_at`. Același comentariu fals se repetă în useContractMutations.ts:1191-1195. Anexa NU devine independentă — rămâne agățată de un cadru șters.

**Reparație.** Se alege comportamentul și se aliniază ambele: dacă anexele TREBUIE detașate, `delete_contract_with_cascade` face `UPDATE contracts SET parent_contract_id = NULL WHERE parent_contract_id = p_contract_id`; dacă rămân legate (util — anexa își păstrează numărul contractului de care aparține), se rescrie textul din ContractAnnexesDeleteNotice.tsx:42-45 și comentariul din useContractMutations.ts:1191-1195.

#### 1.15 [MICA] Anularea/rezilierea cadrului semnat nu semnalează anexele lui
*Categorie:* `cross_sync` · *Efort:* mediu

`get_signed_contract_revert_impact` și `cancel_signed_contract` (supabase/migrations/20260611120200_db_functions_new_type_slugs.sql) nu au nicio referire la `parent_contract_id` — preview-ul enumeră mașina, pipeline-ul, vânzarea și clientul, dar nu anexele. Anexa 1 semnată rămâne activă și continuă să tipărească numărul unui contract anulat. Nu e același lucru cu ștergerea, unde există totuși notificarea de anexe.

**Reparație.** `get_signed_contract_revert_impact` întoarce și lista anexelor active (`parent_contract_id = p_contract_id AND deleted_at IS NULL AND status <> 'cancelled'`), iar dialogul de anulare le afișează cu aceeași notificare chihlimbarie ca la ștergere. Dacă anexele trebuie și ele anulate automat e decizie de produs; listarea nu e.

#### 1.16 [MICA] Aceeași pagină tipărește data în două formate diferite
*Categorie:* `text_juridic` · *Efort:* mic

În titlu, `contract.parent_date` trece prin `formatDateRo` → „18.05.2026" (documentVariablesContext.tsx:68-69, 574-578). Trei rânduri mai jos, `contract.signed_date` se redă cu 'dd MMMM yyyy' → „18 mai 2026" (documentVariablesContext.tsx:568-569). Draftul scrie ambele ca dd.MM.yyyy („Data: 18.05.2026", par. 46).

**Reparație.** `src/components/contracts/document-editor/documentVariablesContext.tsx:568-569` — atenție, `contract.signed_date` e folosit de TOATE șabloanele, iar formatul lung poate fi intenționat în fraza contractului cadru („încheiat azi, 18 mai 2026"). Deci fie se introduce un chip separat cu format scurt pentru documentele care tipăresc „Data:" pe linie proprie (anexa, oferta, gdpr), fie se confirmă cu partenerul că trece pe format lung peste tot. Verifică drafturile cadrului înainte de a schimba global.

### Respinse la verificare (9)

- **`car.engine_serial` ar trebui să întoarcă „Nu se aplică" pe mașinile electrice, ca vecinii lui din tabel** — 
- **„Capacitate cilindrică: Nu se aplică" contrazice draftul, care scrie „0 cmc"** — 
- **An fabricație și Emisii CO2 adaugă text față de draft („prima înmatriculare la…", „g/km")** — 
- **Ierarhia titlului diferă: draftul are un singur paragraf 10pt non-bold, CRM-ul are h1 12pt + h2 11pt** — 
- **Rândurile goale sunt în alte locuri decât în draft** — 
- **Sufixul de regim TVA diferă de draft („regim special de taxare la marja de profit" în loc de „TVA inclus deductibil")** — 
- **Preview-ul de ștergere a cadrului nu enumeră anexele** — 
- **Nu există nicio coloană de garanție în schema `cars`** — 
- **Anexa 1 ar trebui să folosească chip-ul `car.documents`, care există deja** — 

---

## 2. Anexa 2 — Acord prelucrare date (GDPR)

**Verdict.** Documentul e cel mai fidel din pachet — toate cele 11 secțiuni, toate cele 6 liste și blocul de semnături sunt reproduse cuvânt cu cuvânt, iar „zero câmpuri galbene" e REAL, verificat run cu run în OOXML. Se poate folosi azi pe un client real, dar iese vizibil neterminat pe majoritatea tenanților: adresa operatorului se tipărește cu localitatea de două ori și cu „Romania" la coadă (7 dealeri din 8 au `city = county`), iar rândul „Website:" iese „Website: —" tot pe 7 din 8. Nimic nu blochează generarea și niciun text juridic nu e greșit. Ce trebuie reparat înainte de prima folosire serioasă sunt cele două defecte de mai sus plus riscul de anexă nedatată — 33 din cele 42 de anexe GDPR existente nu au `signed_date`, deci s-ar îngheța cu „Data: —" pe o declarație de consimțământ, iar marcarea ulterioară ca semnat nu re-randează hârtia. Separat, dar la fel de important pentru conformitate: semnarea Anexei 2 nu bifează `customers.gdpr_consent`, deci CRM-ul va arăta „GDPR: ✗ Nu" pentru clienți care au acordul semnat pe hârtie. Numerotarea 1.–11. și literarea a)–k) lipsesc pentru că șablonul a fost construit din dump-ul .txt, nu din OOXML — reparație mecanică, cu precedent în `cvcCadru`, dar comentariul din `gdpr.ts:41-46` susține explicit contrariul și trebuie șters odată cu ea, altfel constatarea se reînchide ca „intenționată".

### Constatări confirmate (13)

#### 2.1 [MEDIE] Adresa operatorului iese cu localitatea de două ori și cu „Romania" — pe 7 din 8 dealeri
*Categorie:* `text_juridic` · *Efort:* mic

gdpr.ts:96 folosește chip `dealership.full_address`, rezolvat la documentVariablesContext.tsx:603-608 prin lipire brută: `[d.address, d.city, d.county, d.postal_code, d.country].filter(Boolean).join(', ')`. Fără prefixe, fără dedup, cu țara adăugată. Pe tenantul de test iese „Adresă: Str. Test Nr. 1, București, București, 400001, Romania;". Măsurat în bază: 7 din 8 dealerships au city = county și 8 din 8 au country completat. Draftul (par. 6) scrie „Adresă: Brasov, Str. Buzesti, nr.11, Jud. Brasov;" — cu prefix „Jud.", fără țară. Iar compunerea pentru CLIENT din același fișier (composeCustomerAddress, liniile 110-130) pune corect „jud. …" și „cod poștal …" și NU adaugă țara: pe aceeași foaie adresa cumpărătorului e scrisă normal, a vânzătorului nu. Același chip e și pe cvcCadru.ts:124/347/462 și pvr.ts:56/63.

**Reparație.** src/components/contracts/document-editor/documentVariablesContext.tsx:603-608 — compunere simetrică cu composeCustomerAddress: prefix „jud. " pe county, „cod poștal " pe postal_code, sări peste county când e egal (case-insensitive) cu city, scoate country. Verifică efectul și pe cvcCadru.ts:124/347/462 + pvr.ts:56/63, apoi reseed șabloane.

#### 2.2 [MEDIE] „Website: —" pe 7 din 8 dealeri — câmp opțional, dar rândul se tipărește oricum
*Categorie:* `camp_lipsa` · *Efort:* decizie de produs

gdpr.ts:101 — p(text('Website: '), chip('dealership','website','Website')). Câmpul e opțional în CompanyEditPage.tsx:121 (`z.string().nullable().optional()`) și OnboardingStep1.tsx:35 (`.optional()`), rezolverul întoarce null (documentVariablesContext.tsx:630), freezeChips.ts:34 îngheață '—'. Măsurat: 7 din 8 dealerships au website NULL. Spre deosebire de subsolul PDF, care sare peste segmentele goale, rândul din corp se tipărește indiferent. Atenuare: dialogul „Marchează generat" listează chip-urile goale (DocumentActions.tsx:120-124 + 467-478), deci agentul poate șterge rândul manual — dar valoarea implicită pentru 7 dealeri din 8 e o notă GDPR care spune „Website: —".

**Reparație.** Decizie: (a) scoate rândul „Website:" din src/templates/defaults/gdpr.ts:101 (valoarea era HardTech-specifică în draft), sau (b) fă website obligatoriu în OnboardingStep1.tsx:35 + CompanyEditPage.tsx:121. Nu ghicesc care variantă vrea firma.

#### 2.3 [MEDIE] Secțiunile 1.–11. și lista a)–k) și-au pierdut numerotarea; comentariul din cod susține contrariul
*Categorie:* `text_juridic` · *Efort:* mic

Măsurat în word/numbering.xml: cele 11 titluri ALL-CAPS sunt o listă Word REALĂ — numId 19/20/22/24/25/26/27/28/29/30/31, toate numFmt=decimal lvlText="%1." cu startOverride 1…11 (par. 3, 11, 28, 42, 49, 61, 63, 68, 80, 88, 96). Lista de la SCOPURILE PRELUCRĂRII (par. 30-40) e pe numId=23 → abstract 19, numFmt=lowerLetter, lvlText="%1)", start=1 — singura literată din document. În CRM: gdpr.ts:79/102/126/161/169/187/193/209/222/237/252 sunt 11 `h(2, text('…'))` fără număr, iar gdpr.ts:128-160 e `ul(li(…)×11)`, buline. Cauza: șablonul a fost construit din dump-ul .txt din docs/superpowers/specs/source-documents/, care a aruncat numerotarea. Mai grav: gdpr.ts:41-42 afirmă „the docx has them as plain body paragraphs" și gdpr.ts:45-46 „the docx uses flat paragraphs, no real list" — ambele FALSE, deci constatarea se reînchide ca intenționată la următoarea verificare. 0 din cele 32 de versiuni de șablon din bază au numerotare.

**Reparație.** src/templates/defaults/gdpr.ts — (1) șterge afirmațiile false din comentariul de la liniile 41-46; (2) numerele literal în titlu ca la cvcCadru.ts:159-418: h(2, text('1. OPERATORUL DE DATE')) … h(2, text('11. DECLARAȚIA PERSOANEI VIZATE')); (3) liniile 128-160: ul(li(…)) → jp(text('a) identificarea…')) … jp(text('k) transmiterea…')), precedent cvcCadru.ts:175-176. Reseed șabloane obligatoriu după edit.

#### 2.4 [MEDIE] Anexa poate ieși la client nedatată: „Data: —" — 33 din 42 de anexe existente n-au dată
*Categorie:* `bug_flux` · *Efort:* mediu

gdpr.ts:260 — p(text('Data: '), chip('contract','signed_date','Data semnării')). signed_date e opțional în formular (schema.ts:46). La „Marchează generat" (DocumentActions.tsx:153) chip-ul îngheață; gol → freezeChips.ts:34 pune '—'. La „Marchează semnat" (DocumentActions.tsx:290-306) se scrie signed_date în bază, dar NU se re-îngheață corpul și NU se re-randează PDF-ul (comentariul de la linia 160-171 confirmă că API-ul scrie pdf_url doar pe draft/generated). Măsurat: 33 din cele 42 de contracte gdpr existente au signed_date NULL — 79% ar ieși cu „Data: —" pe o declarație de consimțământ. Atenuări: câmpul „Data Semnării" (DateTab.tsx:145-161), moștenirea din cadru (useContractMutations.ts:396), gate-ul de chip-uri goale — niciuna blocantă.

**Reparație.** src/components/contracts/document-editor/DocumentActions.tsx:290-306 — la handleMarkSigned, re-îngheață chip-ul contract.signed_date și re-randează PDF-ul persistat; SAU fă signed_date obligatoriu înainte de „Marchează generat" (gate-ul îl listează deja, dar nu blochează).

#### 2.5 [MEDIE] Anexa „fără contract cadru" tipărește „la Contractul … —", fără câmp pentru numărul de pe hârtie
*Categorie:* `bug_flux` · *Efort:* mediu

gdpr.ts:66-69 pune chip('contract','parent_number') în antet. Traseul legitim „Anexă generată fără contract cadru" (DocumentFormPage.tsx:190-197) trimite parent_contract_id: null explicit; la generare antetul îngheață ca „ANEXA NR. 2 la Contractul de Vânzare – Cumpărare —". Gate-ul de completitudine listează „Nr. contract părinte" ca lipsă, dar nu există niciun câmp în care agentul să introducă numărul contractului semnat pe hârtie — singura cale e ștergerea manuală a chip-ului din editor. (Chip-ul e o adăugare a CRM-ului: par. 0 din docx se termină cu „…de Vanzare – Cumparare ", spațiu final, zero placeholder — adăugare bună, doar cazul null e problema.)

**Reparație.** src/components/contracts/DocumentPackageDialog (confirmarea „fără contract cadru") + src/pages/contracts/DocumentFormPage.tsx:190-197 — câmp opțional „Numărul contractului semnat pe hârtie" salvat pe contract și citit de rezolverul contract.parent_number (documentVariablesContext.tsx:572).

#### 2.6 [MEDIE] Semnarea acordului GDPR nu bifează consimțământul în fișa clientului
*Categorie:* `cross_sync` · *Efort:* mediu

useContractMutations.ts:560-693 — blocul justSigned face cascada mașinii (doar pentru SALES_CONTRACT_TYPES) și snapshot-ul clientului în contract_party_snapshots, dar nu are nicio ramură pentru document_type='gdpr'. Coloanele există din migrarea 20260302120000: customers.gdpr_consent + gdpr_consent_date, afișate în CustomerIdentityCard.tsx:43 („✓ Da" / „✗ Nu"), GdprSection.tsx:21-46, CustomerDetailsSheet.tsx:264 și exportate în exportCustomersCsv.ts:102-103. Azi se bifează exclusiv manual în formularul de client. Rezultat: un client care a semnat Anexa 2 apare în CRM cu „GDPR: ✗ Nu". Încă nu s-a materializat (0 anexe gdpr semnate — toate 42 sunt draft), deci e o reparație preventivă.

**Reparație.** src/hooks/useContractMutations.ts:578 — ramură nouă în justSigned: dacă document_type='gdpr' și customer_id există, update customers set gdpr_consent=true, gdpr_consent_date=signed_date (constrângerea chk_gdpr_consent_date cere data non-null când consent=true). Aceeași tratare de eroare ca la snapshot (Sentry, non-blocantă).

#### 2.7 [MICA] Dialogul „Marchezi contractul ca semnat?" promite fals că mașina va fi vândută
*Categorie:* `bug_flux` · *Efort:* mic

DocumentActions.tsx:575-578 afișează, necondiționat de tipul documentului: „După semnare, documentul devine blocat — nu mai poate fi editat. Mașina va fi marcată automat ca vândută și vânzarea va avansa în pipeline." Pentru gdpr e fals de două ori: gdpr nu e în SALES_CONTRACT_TYPES (documentTypeGroups.ts:5 = doar cvc_cadru, cvc_national), deci needsForwardCascade (useContractMutations.ts:626-633) e mereu false și apply_sold_car_cascade nu se declanșează; iar anexa nici nu are mașină (requiresCar=false, useContracts.ts:206; pachetul forțează car_id undefined la useContractMutations.ts:390).

**Reparație.** src/components/contracts/document-editor/DocumentActions.tsx:575-578 — condiționează fraza despre mașină/pipeline pe isSalesContractType(contract.document_type); pentru restul tipurilor păstrează doar avertismentul de blocare.

#### 2.8 [MICA] „Reprezentant autorizat" rămâne linie goală, deși numele e tipărit pe celelalte 3 foi din pachet
*Categorie:* `camp_lipsa` · *Efort:* decizie de produs

gdpr.ts:265 — p(text('Reprezentant autorizat: __________________')), documentat ca intenționat la gdpr.ts:39-40. PENTRU statu-quo: draftul are exact aceleași underscore-uri (par. 107), deci fidelitatea e 1:1. CONTRA: pe aceeași foaie blocul CLIENT a fost chipuit (gdpr.ts:262, customer.signatory_name), iar chip-ul dealership.representative_name există în catalog (documentVariablesContext.tsx:625-626 + 860) și e tipărit pe cvcCadru.ts:136, pvr.ts:67, cvcNational.ts:122 — clientul primește un pachet în care numele reprezentantului e tipărit pe 3 foi și scris de mână pe a 4-a. CONTRA-argument de date: 5 din 8 dealerships nu au representative_name completat, deci chipuirea ar produce „—" pentru ei, mai rău decât o linie de completat.

**Reparație.** src/templates/defaults/gdpr.ts:265 — fie chip('dealership','representative_name','Reprezentant legal') (ca pe pvr.ts:67), fie se lasă underscore-ul. Decizia depinde de dacă firma vrea consistență în pachet sau o linie de semnat manual, și de dacă representative_name devine obligatoriu la onboarding.

#### 2.9 [MICA] Cele 4 bife de marketing de pe hârtie n-au unde să se întoarcă în CRM
*Categorie:* `date_lipsa_schema` · *Efort:* decizie de produs

gdpr.ts:239-246 — cele 4 jp(text('□ …')) sunt statice, bifate de mână. Asta e CORECT față de draft (par. 90-93 sunt tot text simplu cu „□ "), deci nu e o abatere de fidelitate. Problema e de flux: CRM-ul are customers.marketing_consent + marketing_consent_date + marketing_consent_channels (migrarea 20260317140000, gestionate în MarketingTab.tsx:88-140), dar coloanele modelează CANALE (email/sms/telefon), nu SCOPURILE de pe hârtie (oferte comerciale / promoții și campanii / invitații la evenimente / chestionare de satisfacție). Nici măcar cu o ramură de sincronizare n-ar exista unde să scrii ce s-a bifat.

**Reparație.** Migrare nouă: customers.marketing_consent_purposes text[] pentru starea curentă, plus poză per document în contracts.contract_data->'gdpr_bife' scrisă la „Marchează semnat"; UI în MarketingTab.tsx. Alternativ, firma poate decide că bifele rămân doar pe hârtie. Nu ghicesc.

#### 2.10 [MICA] Retragerea consimțământului nu lasă nicio urmă, deși documentul o promite explicit
*Categorie:* `date_lipsa_schema` · *Efort:* decizie de produs

gdpr.ts:247-250 tipărește „Sunt informat(ă) că îmi pot retrage consimțământul în orice moment…". În CRM se poate doar debifa gdpr_consent, iar constrângerea măsurată azi — chk_gdpr_consent_date CHECK ((gdpr_consent = false) OR (gdpr_consent_date IS NOT NULL)) — cere dată doar la ACORDARE. formValuesToInsert.ts:31-33 șterge gdpr_consent_date la revocare (confirmat de testul „clears gdpr_consent_date when consent is revoked", formValuesToInsert.test.ts:137). Nu rămâne nici data, nici urma retragerii — exact ce art. 7(3) GDPR cere să poți demonstra.

**Reparație.** Migrare nouă: customers.gdpr_consent_withdrawn_at timestamptz + marketing_consent_withdrawn_at timestamptz, sau un rând scris automat în activity_log la tranziția true→false din src/features/customer-form/mappers/formValuesToInsert.ts:31-37.

#### 2.11 [MICA] Rândul gdpr iese cu mașină sau fără, după traseu: pachetul o forțează NULL, standalone-ul o permite
*Categorie:* `bug_flux` · *Efort:* mic

useContractMutations.ts:390 forțează `car_id: annexType === 'gdpr' ? undefined : (parent.car_id ?? undefined)`. Standalone, PartiTab.tsx afișează selectorul „Mașină" ca opțional (requiresCar: false, useContracts.ts:206, deci fără steluță) și dacă agentul alege una, rândul gdpr se salvează CU car_id. Zero efect pe hârtie — șablonul n-are chip-uri de mașină. Efect real în două gate-uri: findUploadedTypedDoc (DocumentFormPage.tsx:87-102) filtrează pe carId, iar apply_contract_sync filtrează pe „AND (v_sale.car_id IS NULL OR car_id = v_sale.car_id)" (supabase/migrations/20260727022527_contract_sync_writes_price_column.sql:82). Aceleași date produc rânduri care se comportă diferit. Azi neexercitat: 0 din 42 de contracte gdpr au car_id.

**Reparație.** O singură regulă: în src/hooks/useContractMutations.ts createContractRow (linia 103), normalizează car_id la null când typeRow.requires_car e false; sau ascunde selectorul „Mașină" în src/features/document-form/components/PartiTab.tsx pentru tipurile cu requiresCar=false.

#### 2.12 [MICA] Anularea cadrului semnat nu listează anexele în previzualizarea de impact
*Categorie:* `cross_sync` · *Efort:* mediu

useContractMutations.ts:886-918 — interfața SignedContractRevertImpact are câmpuri pentru contract, car, pipeline_deal, auto_sale și customer, dar NICIUNUL pentru anexe. CancelContractDialog.tsx nu conține cuvântul „anexă" (grep: 0 rezultate). RPC-urile get_signed_contract_revert_impact / cancel_signed_contract (migrarea 20260512210000) nu ating parent_contract_id (grep: 0 rezultate). Pentru GDPR necascadarea e apărabilă juridic — consimțământul supraviețuiește rezilierii — dar convenția proprie a proiectului („delete impact preview") cere ca decizia să fie ARĂTATĂ agentului. Singura protecție existentă: un cadru mort nu mai primește anexe NOI (useContracts.ts:683).

**Reparație.** src/hooks/useContractMutations.ts:886 — câmp `annexes: Array<{id, number, document_type, status}>` în SignedContractRevertImpact, populat de get_signed_contract_revert_impact (migrare nouă peste 20260512210000, SELECT pe parent_contract_id), afișat read-only în CancelContractDialog.tsx cu nota că anexele rămân neatinse.

#### 2.13 [MICA] Pasul „Date" spune „Continuă la pasul următor" pe ULTIMUL pas, chiar sub câmpul de dată
*Categorie:* `bug_flux` · *Efort:* mic

DateTab.tsx:517-521 afișează pentru gdpr (non-financiar, non-test-drive): „Acest tip de document nu necesită date suplimentare. Continuă la pasul următor." Dar STEPS din schema.ts:9-14 e tip → parti → date, deci „Date" e ultimul, iar butonul de acolo e „Creează Document" (DocumentFormShell.tsx:143). În plus, chiar deasupra mesajului stă câmpul „Data Semnării" (DateTab.tsx:145-161, randat pentru toate tipurile) — adică exact data care se tipărește pe document prin chip-ul contract.signed_date, despre care mesajul sugerează că nu e necesară.

**Reparație.** src/features/document-form/components/DateTab.tsx:517-521 — text corect: „Completează data semnării dacă o cunoști — apare pe document; apoi apasă «Creează Document»." sau elimină mesajul.

### Respinse la verificare (9)

- **Chip-ul contract.parent_number e un „câmp în plus" față de draft** — 
- **Cele 4 bife de marketing sunt „câmpuri lipsă" (raportul de fidelitate)** — 
- **Formatul datei diferă: draftul are „___ / ___ / ______", CRM-ul „26 iulie 2026"** — 
- **Majusculele numelui firmei diferă între paragrafe** — 
- **Blocul de contact: draftul are Companie+Adresă într-un singur paragraf, CRM-ul în două** — 
- **Titlurile de secțiune sunt bold/mai mari în CRM, text simplu 10pt în draft** — 
- **Rândul gdpr rămâne cu sale_price vechi după apply_contract_sync** — 
- **requires_car=false ar fi greșit pentru GDPR** — 
- **Drift între gdpr.ts și șabloanele reîncărcate în bază** — 

---

## 3. Anexa 3 — Proces Verbal Predare-Primire

**Verdict.** Textul juridic e fidel: toate cele 12 câmpuri galbene ale draftului au chip, nicio clauză nu lipsește, „2 exemplare" și fraza de asumare a viciilor estetice sunt verbatim, iar `car.documents` chiar e sursă unică între art. 3.3 din cadru și lista din PV. Dar documentul NU e gata de dat unui client azi, din cauza datării: pvr.ts:52 e singurul chip `contract.today` din toate cele 7 șabloane, deci PV-ul tipărește data ceasului la „Încheiat azi" și `signed_date` (moștenit de la cadru) la „Predarea s-a efectuat azi" — două date, în două formate, pentru UN singur eveniment, pe un act pe care clientul îl semnează. Nu e nici corectabilă din formular, nici semnalată de poarta de câmpuri goale, fiindcă `contract.today` nu întoarce niciodată null. Al doilea blocaj practic: „Marchează semnat" scrie doar coloana `signed_date`, fără să re-înghețe chip-ul și fără să golească `pdf_url` — PDF-ul deja predat rămâne pe data veche. Restul (factura fiscală atestată necondiționat, telefonul în fraza de identificare, „C.I." hardcodat) sunt reale, dar se pot livra după. Reparația minimă ca să poți folosi PV-ul mâine: o linie în pvr.ts:52.

### Constatări confirmate (10)

#### 3.1 [MARE] PV-ul tipărește două date diferite pentru același eveniment (predarea)
*Categorie:* `text_juridic` · *Efort:* mic

Draftul are UN singur moment: par. 2 „Incheiat azi «câmp galben»" și par. 19 „Predarea s-a efectuat azi 06.06.2026" — aceeași zi. În CRM, pvr.ts:52 folosește chip('contract','today'), iar documentVariablesContext.tsx:579-580 îl rezolvă ca `safeFormatDate(new Date().toISOString(), 'dd.MM.yyyy')` — ceasul mașinii, nicio coloană din bază; pvr.ts:117 folosește `contract.signed_date`, formatat 'dd MMMM yyyy' (documentVariablesContext.tsx:569). În fluxul pachet anexele moștenesc `signed_date` de la cadru (useContractMutations.ts:395-396), deci un pachet cu semnare pe 06.06 generat pe 28.07 iese literal: „Încheiat azi 28.07.2026 … Predarea s-a efectuat azi 06 iunie 2026". Verificat: `grep "'today'" src/templates/defaults/` întoarce EXACT o linie — pvr.ts:52; celelalte 6 șabloane folosesc toate `signed_date`. Agravant: `contract.today` nu întoarce niciodată null, deci collectEmptyChips.ts:59 nu-l poate semnala, iar agentul nu are niciun câmp în formular prin care să-l corecteze — singura cale e ștergerea manuală a chip-ului din editor înainte de fiecare generare.

**Reparație.** src/templates/defaults/pvr.ts:52 — înlocuiește chip('contract','today','Data curentă') cu chip('contract','signed_date','Data semnării'), la fel ca linia 117. Actualizează jurnalul de abateri din pvr.ts:22 (spune azi „date → `contract.today` chips"). Efect secundar dorit: ambele rânduri capătă același format și data devine editabilă din formular („Data Semnării", DateTab.tsx:147) și semnalabilă de poarta de câmpuri goale.

#### 3.2 [MEDIE] „Marchează semnat" schimbă data în bază, dar nu în PDF-ul deja predat clientului
*Categorie:* `bug_flux` · *Efort:* mediu

handleMarkSigned (DocumentActions.tsx:290-306) apelează doar `updateContract` cu `{status:'signed', signed_date}`. Înghețarea chip-urilor rulează exclusiv în handleGenerate (DocumentActions.tsx:152: `freezeChips(currentJson, variables.resolve)`), iar `pdf_url` se golește doar la scrierea corpului (useContractMutations.ts:842) și la „Editează din nou" (useContractMutations.ts:1045). useServerPdf.ts:156 servește `pdf_url` verbatim. Consecință concretă pe PVR, unde tot documentul atestă o dată: PV generat pe 27.07, predare reală pe 29.07 marcată din dialog — hârtia semnată de client spune „Predarea s-a efectuat azi 27 iulie 2026", baza spune 29.07. Mecanismul de rescriere a textului înghețat există deja (apply_contract_sync, useContractSync.ts), dar e legat doar de vânzare.

**Reparație.** src/components/contracts/document-editor/DocumentActions.tsx:290-306 — după update, dacă data aleasă diferă de textul înghețat al chip-urilor `contract.signed_date`, fie (a) rescrie `frozenText` în body_json+body_html și golește `pdf_url` (reutilizând tiparul din apply_contract_sync), fie (b) afișează în dialogul de semnare, ÎNAINTE de confirmare, avertismentul că PDF-ul deja generat păstrează data veche și oferă „Editează din nou". Varianta (b) e o linie de UI, (a) e reparația corectă.

#### 3.3 [MEDIE] PV-ul atestă necondiționat că s-a predat factura fiscală — draftul nu conține rândul
*Categorie:* `camp_in_plus` · *Efort:* decizie de produs

pvr.ts:101-102 lipește după chip-ul `car.documents`, cu \n în ACELAȘI paragraf: „– Un exemplar semnat al contractului de vânzare-cumpărare;" și „– Factura fiscală;". În draft, par. 9-14 sunt șase rânduri punctate GOALE (toate galbene, deci câmpuri dinamice), completate de mână la predare — nicio mențiune de factură. Diferența față de cadru e de timp gramatical: cvcCadru.ts:225-227 are aceleași două rânduri într-o clauză de OBLIGAȚIE viitoare („se obligă să predea"), unde e corect; PV-ul spune „au fost predate" (pvr.ts:90) — o constatare pe care clientul o semnează. La predarea cu factura emisă ulterior, dealerul obține semnătura clientului pe o afirmație falsă. Fiind text fix în paragraf, nu se poate debifa din fișa mașinii; agentul trebuie să șteargă rândul din editor la fiecare generare. Colateral: dacă `cars.documents` e gol, chip-ul îngheață „—" (freezeChips.ts:34) și PV-ul arată o liniuță singură deasupra celor două rânduri fixe.

**Reparație.** Decizie de firmă: (a) se scot cele două rânduri din src/templates/defaults/pvr.ts:101-102 și rămâne doar `car.documents` (cadrul le păstrează, e obligație); sau (b) devin bife pe formularul documentului („s-a predat factura" / „s-a predat exemplarul de contract"), deci chip-uri condiționate, nu text fix. Nu ghicesc care — depinde dacă firma emite întotdeauna factura la predare.

#### 3.4 [MEDIE] Actele și rulajul mașinii, editate între generarea cadrului și a PV-ului, dau două hârtii care se contrazic
*Categorie:* `cross_sync` · *Efort:* mare

Sincronizarea existentă e strict pe vânzare: useContractSync.ts expune `get_contract_sync_impact(saleId, fieldChanges)` / `apply_contract_sync(saleId, …)`, iar formularul mașinii nu are niciun dialog de impact pe contracte. Chip-urile `car.*` îngheață la „Marchează generat", PER DOCUMENT (DocumentActions.tsx:152), nu pe pachet. Deci: cadru generat luni (art. 3.3 `car.documents`, cvcCadru.ts:224; „g) Kilometraj Certificat" `car.mileage`, cvcCadru.ts:184), agentul bifează un act în plus sau corectează kilometrajul marți, PV generat miercuri (pvr.ts:87 și pvr.ts:99) — în același pachet, contractul promite o listă și un rulaj, procesul-verbal consemnează altele. Exact contradicția pe care unificarea sursei din 2026-07-27 a vrut s-o elimine; a rezolvat-o doar pentru ciorne.

**Reparație.** Două căi: (a) extinde impact/sync la câmpurile `car.*` — RPC-urile acceptă azi doar `saleId`, deci cer o semnătură nouă (src/hooks/useContractSync.ts + migrarea RPC); (b) minim viabil: în formularul mașinii, la salvarea `documents`/`mileage`, un avertisment care listează documentele generate/trimise/semnate ce conțin chip-uri `car.*` înghețate, fără a le modifica.

#### 3.5 [MEDIE] Dialogul de semnare promite că mașina devine vândută — pe PV nu se întâmplă nimic
*Categorie:* `bug_flux` · *Efort:* mic

DocumentActions.tsx:575-578 afirmă static: „După semnare, documentul devine blocat… Mașina va fi marcată automat ca vândută și vânzarea va avansa în pipeline." Cascada rulează însă doar pentru tipurile de vânzare: documentTypeGroups.ts:5 `SALES_CONTRACT_TYPES = ['cvc_cadru','cvc_national']`, iar useContractMutations.ts:572 calculează `isSalesType = isSalesContractType(data.document_type)` — `pvr` (o anexă, documentTypeGroups.ts:8) e exclus. Comportamentul e corect (un PV nu vinde mașina), textul e cel greșit: agentul care semnează întâi PV-ul crede că starea mașinii s-a actualizat și nu mai verifică.

**Reparație.** src/components/contracts/document-editor/DocumentActions.tsx:575-578 — condiționează a doua frază pe `isSalesContractType(contract.document_type)`; pentru anexe rămâne doar „documentul devine blocat — nu mai poate fi editat".

#### 3.6 [MEDIE] „legitimat cu …" iese mereu „C.I." — tipul actului de identitate nu există în bază
*Categorie:* `date_lipsa_schema` · *Efort:* mediu

Draftul par. 6 are un câmp galben distinct: „legitimat cu ……………", adică tip + serie + număr. CRM-ul îl acoperă prin compozitul `customer.party_identity` (pvr.ts:74), care la documentVariablesContext.tsx:311 scrie literalul: `C.I.: seria ${c.id_series} nr. ${c.id_number}`. În schema `customers` există `id_series`, `id_number`, `id_issued_by` — dar NICIO coloană pentru tipul actului (verificat în src/integrations/supabase/types.ts:2270-2272). Un cumpărător cu pașaport sau permis de ședere e tipărit ca legitimat cu carte de identitate, pe un act semnat de el.

**Reparație.** Migrare: `customers.id_document_type text` (implicit 'CI', valori CI/pașaport/permis de ședere — lista e decizie de firmă), câmp în formularul de client, apoi documentVariablesContext.tsx:311 și 360 (`party_identity_block`) folosesc eticheta în loc de literalul „C.I.". Atinge și cvc_cadru și cvc_national, care folosesc aceleași două chip-uri.

#### 3.7 [MICA] Spațiul de scris de la „Observații" s-a redus de ~4 ori față de draft
*Categorie:* `text_juridic` · *Efort:* mic

Măsurat direct în OOXML: paragraful 17 al draftului are 893 de caractere („*Observatii: " + 880 de puncte) — circa 4-5 rânduri la 10pt, justificat. pvr.ts:112 are 203 puncte, adică aproximativ un rând. Pe un proces-verbal de predare-primire acesta e exact locul unde se consemnează de mână viciile constatate la predare (zgârieturi, lipsuri) — rândul care dă valoare probatorie documentului.

**Reparație.** src/templates/defaults/pvr.ts:112 — lungește șirul de puncte la ~880 de caractere, ca în draft.

#### 3.8 [MICA] Telefonul apare în fraza de identificare, iar ordinea domiciliu/act/CNP e inversată față de draft
*Categorie:* `camp_in_plus` · *Efort:* decizie de produs

Draftul par. 6: „«NUME», cu domiciliul «…», legitimat cu «…», CNP: «…» in calitate de cumparator." — patru elemente, în ordinea nume → domiciliu → act → CNP, cu conectorii „cu domiciliul" / „legitimat cu". Resolverul (documentVariablesContext.tsx:308-315) produce pentru PF: „Nume, CNP: X, C.I.: seria Y nr. Z, domiciliul: A, telefon: P" — CNP-ul urcă înaintea domiciliului, conectorii dispar și se adaugă telefonul, care nu apare nicăieri în draft. Rezultatul pe hârtie: „…, domiciliul: str. …, telefon: 0722…, în calitate de cumpărător." Ironia e că propriul comentariu al resolverului (documentVariablesContext.tsx:279-281) citează exact forma draftului PVR ca justificare a variantei inline, dar codul nu o produce. Notă: chip-ul e partajat cu cvc_national, deci orice schimbare atinge două documente.

**Reparație.** Decizie de firmă: telefonul e util în practică la predare, chiar dacă draftul nu-l cere. Dacă se elimină → documentVariablesContext.tsx:313 (și 304 pentru PJ). Dacă se aliniază ordinea/conectorii la draft → rescrie segmentele din documentVariablesContext.tsx:308-315 ca „Nume, cu domiciliul A, legitimat cu C.I. seria Y nr. Z, CNP: X", verificând întâi că fraza națională („Subsemnatul(a): …") rămâne citibilă.

#### 3.9 [MICA] Anularea/rezilierea contractului cadru semnat nu vede anexele lui semnate
*Categorie:* `cross_sync` · *Efort:* decizie de produs

`SignedContractRevertImpact` (useContractMutations.ts:886-918) enumeră contract / car / pipeline_deal / auto_sale / customer — nicio anexă. Migrarea 20260512210000_cancel_signed_contract_restore_with_bypass.sql nu atinge `parent_contract_id`. Rezultat: un PV rămâne „semnat" și activ sub un cadru anulat, iar agentul nu află din preview-ul de impact că mai există hârtii semnate atașate. (Ștergerea, prin contrast, tratează cazul: FK SET NULL + invalidare cache, useContractMutations.ts:1191-1195.)

**Reparație.** Decizie de firmă înainte de cod: un PV semnat consemnează un fapt care CHIAR s-a petrecut, deci probabil nu trebuie revertit automat — dar trebuie LISTAT. Minimul: adaugă un câmp `annexes` în SignedContractRevertImpact (useContractMutations.ts:886) și afișează-l în CancelContractDialog.tsx, informativ, fără cascadă.

#### 3.10 [MICA] Avertismentul de câmpuri goale trimite în fișa clientului un câmp care stă în formularul documentului
*Categorie:* `bug_flux` · *Efort:* mic

DocumentActions.tsx:498-502: „Completează-le în fișa clientului sau a mașinii dacă trebuie să apară" — text unic pentru TOATE chip-urile raportate de collectEmptyChips. Pe pvr, chip-ul care poate rămâne gol e `contract.signed_date` (pvr.ts:117), iar locul lui e pasul „Date" al formularului documentului (DateTab.tsx:145-159, „Data Semnării", vizibil pentru toate tipurile) — nu fișa clientului sau a mașinii, unde câmpul nici nu există. Cazul apare la documentele deschise în editare care aveau `signed_date` null (contractToFormValues.ts:62 nu backfilează) sau când agentul golește câmpul; documentele noi primesc implicit data de azi (emptyValues.ts:31).

**Reparație.** src/components/contracts/document-editor/DocumentActions.tsx:498-502 — separă mesajul după `chip.sourceTable`: pentru `contract.*` trimite la formularul documentului („Editează documentul → pasul Date"), pentru `customer.*`/`car.*` rămâne textul actual.

### Respinse la verificare (12)

- **Câmp lipsă: data încheierii PV-ului (par. 2) nu are chip** — 
- **Câmp lipsă: „legitimat cu …" (par. 6) nu are chip separat** — 
- **Anexa standalone auto-legată nu moștenește signed_date, deci PV-ul iese cu data predării goală („—")** — 
- **Chip-ul `contract.signed_date` îngheață ca „—" fiindcă în schema formularului câmpul e opțional (schema.ts:46)** — 
- **apply_contract_sync lasă `contracts.sale_price` vechi pe rândul pvr** — 
- **Lipsește `contracts.mileage_at_signing` — kilometrajul la predare nu are poză** — 
- **`dealership.city` apare a treia oară în fraza de predare** — 
- **CUI-ul dealerului iese fără prefixul „RO" (draftul are RO49548767)** — 
- **Îngroșări inversate față de draft („Între:"/„și"/„Furnizor:" bold, numele dealerului plain)** — 
- **Titlul e redat la 12pt, draftul îl are la 10pt** — 
- **Punctuație, majuscule și aliniere: „Documente"→„documente", virgulă după anul fabricației, „Km"→„km", p() vs jp() pe blocul actelor, paragrafe goale de spațiere** — 
- **Formatul de dată e inconsistent în același document (dd.MM.yyyy vs dd MMMM yyyy)** — 

---

## 4. Contract Instrainare-Dobandire (national)

**Verdict.** Nu e gata de dat unui client real azi. Corpul juridic e reprodus fidel (cele 5 secțiuni, textul declarațiilor, termenul de 30 de zile, randarea fără antet/subsol — toate verificate), iar CVCN-01 chiar e livrat. Ce-l blochează sunt trei lucruri care se văd pe hârtie: (1) toată adresa cumpărătorului — județ, cod poștal, localitate, stradă, nr., bl., sc., et., ap. — rămâne puncte, deși coloanele există și sunt completate, în timp ce chip-ul compozit `customer.party_identity` îndeasă aceleași date în rubrica de NUME și tipărește CNP-ul, seria/nr. C.I. și telefonul de câte DOUĂ ori; (2) pentru un cumpărător persoană juridică datele firmei ies în rubrica pentru persoană fizică, iar rubrica „Subscrisa" rămâne goală; (3) lipsește tot scheletul oficial al formularului (cartușele A/B/C, antetul „Anexa nr. 2 / Model 2016 ITL 054", caseta REMTII, banda „Copie 1–4"), deși draftul îl conține — fără cartușele A/B organul fiscal local nu are unde ștampila „fără debite", deci hârtia nu poate fi depusă. La astea se adaugă un blocaj de flux serios: sincronizarea de preț vânzare→contract NU atinge niciodată acest tip de document, deci un național generat rămâne permanent pe prețul vechi, iar ștergerea lui anulează tacit contractul cadru pereche.

### Constatări confirmate (16)

#### 4.1 [MARE] Adresa cumpărătorului: 10 rubrici galbene fără chip, deși coloanele există și sunt completate
*Categorie:* `camp_lipsa` · *Efort:* mediu

Draft par. 64: judeţul, codul poştal, municipiul/oraşul/comuna, satul/sectorul, str., nr., bl., sc., et., ap. sunt TOATE evidențiate galben cu text roșu — deci câmpuri ale aplicației. În șablon (cvcNational.ts:136-138) sunt un singur `text()` literal cu puncte. Asimetrie față de vânzător, care are chip pe fiecare rubrică (liniile 106, 108, 110, 112). Coloanele există în `customers` (city, county, street, street_number, building, staircase, floor, apartment, postal_code — scrise de formValuesToInsert.ts:19-27), sunt selectate în query-ul contractului (useContracts.ts:547-548) și sunt deja folosite de `composeCustomerAddress`. Catalogul de chip-uri (CHIP_CATALOG, documentVariablesContext.tsx:659-724) nu are niciun chip granular de adresă pe client — doar `customer.address` compozit. Pe hârtia depusă la fisc, adresa cumpărătorului apare doar îndesată în rubrica de nume, iar rubricile oficiale rămân puncte.

**Reparație.** 1) `src/components/contracts/document-editor/documentVariablesContext.tsx` — cazuri noi în `buildResolver` + intrări în CHIP_CATALOG pentru `customer.county`, `customer.city`, `customer.postal_code`, `customer.street` (str.+nr., cum face deja `dealership.address`). 2) `src/templates/defaults/cvcNational.ts:136-138` — sparge literalul în rubrici cu chip, exact ca la vânzător. 3) Reseed obligatoriu al șabloanelor în `document_types` după edit.

#### 4.2 [MARE] `customer.party_identity` tipărește CNP-ul, C.I. și telefonul de două ori pe același formular
*Categorie:* `camp_in_plus` · *Efort:* mic

cvcNational.ts:135 pune chip-ul compozit `customer.party_identity` în rubrica „Subsemnatul(a)3:". Pentru o persoană fizică el întoarce (documentVariablesContext.tsx:316-324): „Nume Prenume, CNP: …, C.I.: seria … nr. …, domiciliul: str. …, jud. …, cod poştal …, telefon: …". Dar formularul are rubrici proprii pentru fiecare, iar șablonul le chipuiește separat imediat mai jos: `customer.id_full` (linia 139), `customer.fiscal_id` (linia 141), `customer.phone` (linia 143). Rezultat pe hârtie: CNP de două ori, seria/nr. C.I. de două ori, telefonul de două ori — în timp ce rubricile de adresă rămân puncte.

**Reparație.** `src/templates/defaults/cvcNational.ts:135` — înlocuiește `customer.party_identity` cu `customer.signatory_name` (există deja în catalog, întoarce numele curat). Datele repetate sunt deja acoperite de chip-urile de pe liniile 139-145; adresa merge în rubricile ei (vezi constatarea precedentă).

#### 4.3 [MARE] Cumpărător persoană juridică: firma iese în rubrica pentru persoană fizică, iar „Subscrisa" rămâne goală
*Categorie:* `camp_lipsa` · *Efort:* mediu

Pentru `customer_type = 'business'`, `customer.party_identity` întoarce „FIRMA, CUI: …, Nr. Reg. Com.: …, sediul: …, reprezentată prin …, telefon: …" (documentVariablesContext.tsx:290-315) — și se tipărește în slotul „Subsemnatul(a)3:", care e rubrica pentru persoană fizică. Rubrica „Subscrisa ....................................." (galbenă în draft, par. 64) rămâne puncte. Vânzătorul e tratat corect: `dealership.company_name` chiar în rubrica „Subscrisa" (cvcNational.ts:104). În catalog nu există `customer.company_name` — `customer.full_name` întoarce company_name pentru PJ, dar nu poate umple două rubrici alternative.

**Reparație.** `documentVariablesContext.tsx` — chip nou `customer.company_name` (null pentru PF). `src/templates/defaults/cvcNational.ts:134-137` — „Subsemnatul(a)3: {customer.signatory_name}, Subscrisa {customer.company_name}". Decide explicit ce se tipărește în rubrica neaplicabilă (gol vs „—") — vezi și convenția „zero pe bani = nesetat".

#### 4.4 [MARE] Sincronizarea de preț vânzare→contract nu atinge NICIODATĂ contractul național
*Categorie:* `cross_sync` · *Efort:* mare

`get_contract_sync_impact` (20260505190000_sale_contract_sync.sql, clauza `AND p_field_changes ? (sourceTable || '.' || sourceField)`) listează doar contractele care au un chip pe cheia schimbată. Dialogul emite o singură cheie: `changes['sale.sale_price']` (SaleFormPage.tsx:53). Șablonul național nu are chip `sale.sale_price` — el tipărește `sale.price_lei` și `sale.price_lei_words` (cvcNational.ts:195, 197). Deci un cvc_national generat/trimis/semnat nu apare niciodată în preview, nu ajunge în `p_contract_ids` și nu e atins de `apply_contract_sync`: nici textul în lei de pe hârtie, nici coloana `contracts.sale_price`. Comentariul din 20260727022527 („Contractul cadru și cel național tipăresc o singură cifră, deci la ele rescrierea lasă hârtia coerentă") e fals măsurat pentru național. Efect: cadrul se sincronizează, formularul oficial rămâne permanent pe prețul vechi, iar cele două documente ale aceleiași tranzacții se contrazic.

**Reparație.** `src/pages/sales/SaleFormPage.tsx:36-55` — pe lângă `sale.sale_price`, emite și `sale.price_lei` + `sale.price_lei_words`, calculate cu cursul înghețat al contractului (`contracts.lei_rate_used`), nu cu cursul de azi. Cum cursul e per contract, cel mai curat e o variantă server-side: `apply_contract_sync` să recalculeze cele două chip-uri din `p_sale_price * lei_rate_used` pentru document_type='cvc_national'. Alternativa onestă, dacă recalculul e prea mult: refuză explicit naționalul la sincronizare (ca ofertă/anexă, `v_breakdown_types`) cu mesajul „reemite documentul".

#### 4.5 [MARE] Ștergerea unui național semnat anulează tacit contractul cadru pereche și eliberează mașina
*Categorie:* `bug_flux` · *Efort:* mare

`delete_contract_with_cascade` (20260611120200_db_functions_new_type_slugs.sql) apelează `revert_sold_car_cascade` când documentul e semnat și are mașină. Pasul 1 al acesteia face `UPDATE contracts SET status='cancelled' WHERE car_id = … AND status='signed' AND document_type IN ('cvc_cadru','cvc_national')` — adică ANULEAZĂ și contractul cadru semnat de pe aceeași mașină. Pasul 2 întoarce pipeline-ul la „negociere", iar apelantul pune mașina pe „available". Dialogul de confirmare (DocumentDetailPage.tsx:568-577) spune doar „Documentul va fi marcat ca șters, dar va rămâne în baza de date conform legislației contabile" plus o notă despre anexe — zero avertisment despre anularea cadrului. Nu există preview de impact aici, spre deosebire de fluxul de anulare.

**Reparație.** Două schimbări. `supabase/migrations/…` — funcție nouă de impact pentru ștergere (pe modelul `get_signed_contract_revert_impact`) care numără celelalte contracte de vânzare semnate pe mașină, plus excluderea lor din pasul 1 al `revert_sold_car_cascade` când sunt încă valabile. `src/pages/contracts/DocumentDetailPage.tsx:568-577` — randează impactul înainte de „Arhivează".

#### 4.6 [MARE] Lipsește tot scheletul oficial ITL 054: cartușele A/B/C, antetul, caseta REMTII, banda „Copie 1–4"
*Categorie:* `text_juridic` · *Efort:* decizie de produs

Draftul le conține (par. 0-50 și 96-153, verificate cu extractorul): cartușele A și B „Vânzătorul nu are debite la data de întâi a lunii următoare înregistrării actului de înstrăinare-dobândire2)" cu Prenumele/Numele/Funcția/LS., antetul „Anexa nr. 2" + „Model 2016 ITL 054", caseta organului fiscal local (Denumirea, CIF/Cod SIRUTA, Adresa, Tel/fax/e-mail, REMTII1), „Nr. …/…2016", „Rol nr.: …", marcajul „Original / Copie", banda „Copie 1 – 4 «Conform cu originalul» (Se semnează doar pe copii)" și cartușul C. Șablonul CRM începe direct cu titlul (cvcNational.ts:100) și se termină la semnături + nota 7). Fără cartușele A/B organul fiscal local nu are unde atesta lipsa debitelor — art. 159 alin. (5) din L. 207/2015 — deci hârtia tipărită din CRM nu e depozabilă ca formular oficial. Omisiunea e documentată ca CVCN-05 „pending partner confirmation" (liniile 52-55), dar confirmarea nu a venit.

**Reparație.** Decizie de produs mai întâi: firma vrea ca aplicația să tipărească formularul oficial complet (caz în care cartușele se transcriu în șablon ca tabele + `api/_pdf` trebuie verificat pentru randarea lor), sau doar corpul, urmând ca dealerul să-l scrie pe formularul tipizat cumpărat? Dacă e prima variantă: `src/templates/defaults/cvcNational.ts` + un test de randare PDF pe formatul rezultat.

#### 4.7 [MEDIE] Marcajele 3, 4, 5), 6) trimit la note de subsol care nu se tipăresc; nota 7) explică un cartuș C inexistent
*Categorie:* `text_juridic` · *Efort:* mediu

Corpul păstrează trimiterile „Subsemnatul(a)3" (cvcNational.ts:103, 134), „C.N.P/C.I.F4" (114, 140), „5)" și „6)" (122-124, 147), dar dintre cele șapte note ale draftului (par. 79-93) se tipărește DOAR nota 7) (242-246). Cifrele apar și ca text simplu pe linia de bază, nu ca exponent — pe hârtie arată a greșeală de tastare, nu a trimitere. Mai grav, nota 7) tipărită spune „Cartuşul C se completează de organul fiscal local…", iar cartușul C nu există în document. Se pierde și singura trimitere legală din formular (L. 207/2015 art. 159 alin. (5), nota 2).

**Reparație.** `src/templates/defaults/cvcNational.ts:242-246` — adaugă notele 1)–6) din draft (par. 80-85) înaintea notei 7), cu marcajele randate ca exponent (`<sup>` sau un mark de text în builders.ts). Dacă se decide să NU se tipărească notele, atunci scoate și marcajele din corp și nota 7) — un document nu poate trimite la ce nu are.

#### 4.8 [MEDIE] Cadru + național semnate pe aceeași vânzare = venit numărat de două ori în rapoarte
*Categorie:* `cross_sync` · *Efort:* mediu

`get_monthly_sales` (20260611120200, liniile ~500-518) face `COUNT(c.id)` și `SUM(c.sale_price)` peste `document_type IN ('cvc_cadru','cvc_national') AND status='signed'`. Aceeași cohortă e folosită client-side în `src/hooks/useReportData.ts:168` (`.in('document_type', SALES_CONTRACT_TYPES)`). Fluxul legal normal e să existe AMBELE documente semnate pentru o vânzare — contractul comercial cadru plus formularul ITL 054 necesar la înmatriculare — iar naționalul poartă același `sale_price`. Reparația din 27 iulie a scos din dublă numărare anexa și oferta, nu perechea de contracte de vânzare. Comentariul din useReportData descrie exact acest tip de eroare, dar pe alt caz.

**Reparație.** `src/hooks/useReportData.ts:168` și RPC-ul `get_monthly_sales` — deduplicare pe tranzacție (o singură intrare per pereche `customer_id + car_id`, preferând cadrul dacă există). Necesită o decizie: care document e „vânzarea" când ambele sunt semnate.

#### 4.9 [MEDIE] Data aleasă la „Marchează semnat" nu ajunge în document — PDF-ul rămâne cu data de la generare
*Categorie:* `bug_flux` · *Efort:* mediu

`handleMarkSigned` (DocumentActions.tsx:290-306) scrie doar coloana `signed_date`. Chip-ul `contract.signed_date` din „Data şi locul încheierii prezentului contract" (cvcNational.ts:231) a fost înghețat la „Marchează generat" cu valoarea din formular, iar `body_json`/`body_html` nu se mai ating. PDF-ul se servește verbatim din `pdf_url` (useServerPdf.ts:156-177), deci hârtia arată data generării. NU e vorba de un câmp gol — `emptyValues()` îl prepopulează cu ziua curentă (emptyValues.ts:31) — ci de o divergență: document generat luni, semnat miercuri ⇒ hârtia spune luni, baza spune miercuri. Pe formularul oficial data încheierii e rubrică obligatorie și e reperul termenului de 30 de zile pentru transcriere.

**Reparație.** `src/components/contracts/document-editor/DocumentActions.tsx:290-306` — la marcarea ca semnat, dacă data aleasă diferă de cea înghețată, rescrie chip-ul (același mecanism ca `_update_chip_frozen_text`), re-derivă `body_html` și invalidează `pdf_url`. Varianta minimă: avertisment în dialog când data diferă de cea tipărită.

#### 4.10 [MEDIE] Se poate crea și semna un al doilea contract de vânzare pe o mașină deja vândută altui client
*Categorie:* `bug_flux` · *Efort:* mediu

`DUPLICATE_POLICIES` (src/features/document-form/duplicatePolicy.ts:44-46) are o singură intrare, `oferta`. Comentariul din același fișier anunță intenția pentru contractele de vânzare, dar spune explicit că nu e activată. Selectorul de mașină din PartiTab.tsx:100 include statusul `'sold'`, iar `CarCombobox` afișează doar marcă/model/an + VIN, fără status (CarCombobox.tsx:177-193) — o mașină vândută arată identic cu una liberă. `useDuplicatePickerNotes` nu adnotează nimic fără politică. La semnare, `apply_sold_car_cascade` e idempotentă și sare peste mașina deja vândută, deci `sold_to` rămâne pe primul cumpărător în timp ce al doilea are contract semnat și devine „client".

**Reparație.** `src/features/document-form/duplicatePolicy.ts` — intrare pentru `cvc_cadru` și `cvc_national` cu `scope: 'car'`, `hardBlock: 'signed'`, plus ramura `car` în `useDuplicatePickerNotes` (azi implementează doar `customer_car`). Minim: afișează statusul mașinii ca rând secundar în `CarCombobox`.

#### 4.11 [MEDIE] Anularea naționalului eliberează mașina chiar dacă contractul cadru pereche rămâne semnat
*Categorie:* `cross_sync` · *Efort:* mediu

În `cancel_signed_contract` (20260611120200), pasul 4 protejează CLIENTUL: numără celelalte contracte semnate de vânzare și nu-l scoate din „client" dacă există (liniile ~685-712). Mașina nu are echivalentul: pasul 3 face necondiționat `UPDATE cars SET status='available', sold_at=NULL, sold_to=NULL` dacă utilizatorul a bifat opțiunea. Deci se poate ajunge la o mașină „disponibilă" în stoc și pe site, cu un contract cadru semnat care încă o vinde.

**Reparație.** `supabase/migrations/…` — în `cancel_signed_contract` pasul 3 și în `get_signed_contract_revert_impact`, aplică mașinii aceeași verificare `blocked_by_other_signed` pe care o are clientul (alte contracte semnate `cvc_cadru`/`cvc_national` pe același `car_id`).

#### 4.12 [MEDIE] Nu există „satul/sectorul" nici la client, nici la dealer — obligatoriu pentru București
*Categorie:* `date_lipsa_schema` · *Efort:* mediu

Rubrica „satul/sectorul" e galbenă în ambele secțiuni (par. 62 și 64). `customers` are street/street_number/building/staircase/floor/apartment/city/county/postal_code/country, dar nicio coloană de sector; `dealerships` are address/city/county/postal_code/country, la fel fără sector. `composeCustomerAddress` nu are ce emite. Pentru un client din București rubrica rămâne goală pe un act depus la organul fiscal de sector — exact organul care îl primește. Aceeași lipsă e deja blocant măsurat la e-Factura (ANAF cere SECTOR1..6), deci o coloană închide două goluri.

**Reparație.** Migrare: `customers.sector` și `dealerships.sector` (text scurt, opțional), câmp în `src/features/customer-form/` și în Setări → Date firmă, chip-uri `customer.sector` / `dealership.sector`, apoi rubricile din `cvcNational.ts:111` și `:136-138`.

#### 4.13 [MEDIE] „dobândit la data de" folosește data primei înmatriculări, nu data la care dealerul a dobândit mașina
*Categorie:* `text_juridic` · *Efort:* decizie de produs

cvcNational.ts:184 pune `car.first_registration_date`, rezolvat la `cars.first_registration_date` (documentVariablesContext.tsx:391). Pentru o mașină rulată înmatriculată prima oară în 2019 și cumpărată de dealer în 2026 se tipărește 2019. Draftul scrie „dobândit la data de …………… conform Certificat de Inmatriculare Vehicul", ceea ce face lectura actuală apărabilă (data ESTE una din talon), dar rubrica din formularul ITL 054 cere data dobândirii de către înstrăinător. Există deja în bază candidatul potrivit: `cars.invoice_date` (data facturii de achiziție, alături de `invoice_number`), pentru care nu există niciun chip.

**Reparație.** Întreabă partenerul/contabilul ce dată vrea rubrica. Dacă e data achiziției: chip nou `car.invoice_date` în `documentVariablesContext.tsx` (resolver + CHIP_CATALOG) și schimbarea liniei 184 din `cvcNational.ts`, plus alinierea textului „conform …". Nu ghicesc — e o dată dintr-un act depus la fisc.

#### 4.14 [MEDIE] Cu feed-ul BNR picat, prețul legal al formularului îngheață ca „—" cu simplu avertisment
*Categorie:* `bug_flux` · *Efort:* decizie de produs

`fetchBnrLegalRate` (useBnrRate.ts:23-28) respinge intenționat cursul de rezervă și întoarce null; `effectiveLeiRate` întoarce null pentru modul 'bnr'/'bnr_plus1' fără feed; `sale.price_lei` și `sale.price_lei_words` se rezolvă null (documentVariablesContext.tsx:556-563) și `freezeChips` le îngheață ca „—" (freezeChips.ts:34). Poarta de la „Marchează generat" (DocumentActions.tsx:466-500) le listează ca avertisment confirmabil — „Preț în lei", „Preț în litere (lei)" — cu textul „continuă, dacă nu se aplică". Pe formularul național prețul în lei ESTE obiectul actului; `lei_rate_used` rămâne NULL, iar după generare singura reparație e revert + regenerare. Formularul are validare pentru modul manual fără curs (schema.ts:167), dar nu și la momentul înghețării.

**Reparație.** `src/components/contracts/document-editor/DocumentActions.tsx` — pentru `document_type === 'cvc_national'`, blochează butonul de confirmare când `sale.price_lei` / `sale.price_lei_words` sunt printre `emptyChips`, cu îndemn spre modul „curs manual". Este o abatere deliberată de la politica generală „avertizează, nu bloca" — confirm-o cu firma.

#### 4.15 [MICA] Dacă flip-ul de status eșuează după înghețare, documentul rămâne „ciornă" cu chip-urile deja fixate
*Categorie:* `bug_flux` · *Efort:* mic

`handleGenerate` (DocumentActions.tsx:159-204) scrie mai întâi corpul înghețat (`updateBody`), apoi randează PDF-ul, apoi face `updateContract` cu `expected_status` ca gardă de concurență. Dacă ultimul pas eșuează (alt tab, versiune schimbată), catch-ul e gol. Chip-urile sunt înghețate prin PREZENȚA lui `frozenText`, nu prin status (variableNode.ts:12-15), deci editorul afișează valori fixate care nu se mai actualizează din surse, într-un document care arată ca ciornă. Fără niciun indiciu vizual.

**Reparație.** `src/components/contracts/document-editor/DocumentActions.tsx:203` — în catch, reîncarcă corpul dinaintea înghețării (sau dezgheață chip-urile) ca starea vizuală să corespundă statusului.

#### 4.16 [MICA] Prețul negociat trimis prin URL din pipeline se pierde silențios la deschiderea formularului
*Categorie:* `bug_flux` · *Efort:* mic

`buildNewDocumentUrl` trimite `salePrice` (newDocumentUrl.ts:28-30), iar `PipelineActionsDropdown.tsx:73` îi dă `deal.expected_price` — prețul NEGOCIAT. `useDocumentForm.ts:63` îl pune doar în `sale_price`. În DateTab, `list_price` se hidratează de pe mașină (linii 84-96) și efectul de la 115-119 suprascrie imediat `sale_price` cu listă − discount(0) — cifra din URL dispare fără mesaj. Din Cars (CarDetailsPage.tsx:322, CarsIndex.tsx:404) nu se vede, fiindcă acolo `salePrice` E prețul de listă. Expunerea reală e „Generează ofertă" din pipeline, nu contractul național; îl raportez fiindcă e același formular de creare.

**Reparație.** `src/features/document-form/components/DateTab.tsx` sau `useDocumentForm.ts` — reconciliază prețul din URL ca la editare (`reconcilePriceTriple`, contractToFormValues.ts:25-33): `list_price = max(listă mașină, salePrice)`, `discount = diferența`.

### Respinse la verificare (10)

- **„customers nu are coloană country" (opus, câmp „ROMÂNIA/…" al cumpărătorului)** — 
- **„Subsemnatul(a)3 …" al vânzătorului lipsește (opus)** — 
- **„identificat prin B.I./C.I./C.I.P./Paşaport seria: …" al vânzătorului n-are chip; lipsesc coloane `dealerships.representative_id_series/number` (opus + fable)** — 
- **Adresa/actul reprezentantului vânzătorului (a doua jumătate a par. 62) rămâne punctată (opus)** — 
- **Chip-ul `car.registration_number` e „în plus" față de draft (opus)** — 
- **Corpul de literă 10pt vs 8-9pt, blocul de jos ne-bold, lungimea separatoarelor cu underscore, diacritice normalizate, „cmc" vs „cm³" (opus)** — 
- **Chip-ul `contract.signed_date` e „deseori gol → —" fiindcă e câmp opțional (fable)** — 
- **Sincronizarea de preț nu actualizează nici coloana `contracts.sale_price` a naționalului „fiindcă șablonul n-are chip-ul" (fable)** — 
- **Totalurile facturii proforme draft nu se actualizează la schimbarea prețului vânzării (fable)** — 
- **Prețul în cifre și cel în litere ar putea să nu coincidă (verificat preventiv, nesusținut)** — 

---

**Total: 55 confirmate, 40 respinse.**
