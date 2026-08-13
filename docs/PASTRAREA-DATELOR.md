# Cât ţinem datele

> Fişierul ăsta se GENEREAZĂ din bază:
> `python3 scripts/verifica-registrul-pastrarii.py --scrie`.
> Nu-l edita de mână — adevărul stă în `public.registrul_pastrarii`.

## Cele două ceasuri

Merg în paralel şi nu ştiu unul de altul. Care se aprinde primul, ăla taie.

1. **Ceasul firmei — 90 de zile.** Dacă un dealer stă 90 de zile la rând fără
   abonament activ, i se şterge tot ce e al lui: date şi fişiere. Între ziua 14
   şi ziua 90 îşi poate descărca arhiva completă de pe `primkron.ro/cont`.
   Atinge **72 din 86** de mese.
2. **Ceasul mesei.** Câteva mese se scurtează singure, indiferent de abonament —
   jurnalele despre folosire. Merg şi cât timp firma plăteşte.

## Ce cere legea

**Legea contabilităţii 82/1991 art. 25** (verificat la sursă, forma în vigoare):
registrele şi documentele justificative, inclusiv statele de salarii, se ţin
**5 ani socotiţi de la 1 iulie a anului URMĂTOR** celui în care s-a încheiat
exerciţiul. O factură din 2026 se ţine până pe 1 iulie 2032.

Obligaţia e a DEALERULUI (el e operatorul datelor clienţilor lui; noi suntem
împuternicitul). De aceea nu punem ceas pe munca lui — dacă i-am şterge
facturile, l-am pune noi în ilegalitate. Arhiva de la ziua 14 e felul în care
pleacă cu tot şi ţine el.

**GDPR art. 5(1)(e)**, limitarea stocării: jurnalele NOASTRE despre folosirea
aplicaţiei (adrese IP, ce a apăsat cine) sunt ale noastre şi trebuie să aibă termen.

## Munca dealerului — 63 reguli

Fără ceas propriu. Cât plăteşte, rămâne.

| masă | termen | ce ţine |
|---|---|---|
| `agent_achievements` 🔸 | — | 6 rânduri cu insigne câştigate de agenţi: `first_sale`, `revenue_100k`, `leaderboard_1` (cu perioada în `metadata`: 1–31 martie), `sales_10_month`. Fiecare cu ora exactă la care… |
| `agent_streaks` 🔸 | — | Câte zile la rând a lucrat fiecare agent. 4 rânduri: current_streak, longest_streak, last_activity_date — de exemplu un agent cu seria 2 şi recordul 3. Un rând per agent. |
| `agent_targets` | — | Masa e goală azi (0 rânduri), dar coloanele spun tot: firma, agentul, ce se măsoară (`metric`), cifra de atins (`target_value`) şi perioada. Se citeşte în `src/hooks/useGamifica… |
| `branches` | — | Punctele de lucru ale dealerului. 4 rânduri, cu nume, cod, adresă, oraş, judeţ, telefon, email şi un bec de pornit/oprit (`is_active`). |
| `car_documents` | — | Acte scanate lipite de o maşină: file_name, storage_path, file_type, file_size, crm_document_type, plus deleted_at (coş de gunoi). 0 rânduri acum, dar masa e vie: `src/hooks/use… |
| `car_images` | — | 40 de rânduri: pentru fiecare maşină, adresa pozei (`image_url`), ordinea de afişare şi bifa „poza principală". Fişierele stau în depozit; rândul e eticheta care spune unde. |
| `car_notes` | — | Notiţe libere scrise pe o maşină. 4 rânduri cu text scris de mână (text de probă: „asdasdf"), plus cine le-a scris şi când. Atârnă de `cars` prin car_id şi are şi dealership_id. |
| `car_price_history` 🔸 | — | 7 rânduri: maşina, preţul vechi, preţul nou, ce câmp s-a schimbat (`list_price`), cine a schimbat şi când. Exemplu văzut: 16.300 → 15.500, apoi înapoi la 16.300. |
| `car_reservations` | — | 67 de rânduri, 14 mar – 30 apr. Rezervările maşinilor: ce maşină, pentru ce client, cine a rezervat, felul rezervării, până când ţine (`expires_at`), AVANSUL primit (`deposit_am… |
| `cars` | — | 105 maşini. VIN, număr de stoc, marcă/model, dar şi factura de achiziţie (invoice_number, invoice_date), furnizorul, peste 20 de coloane de cost (transport, RAR, plăcuţe, RCA, c… |
| `communication_logs` | — | 8 rânduri, TOATE cu `is_manual = true` — scrise de mână de agent: „am sunat clientul", canal telefon sau sms, subiect, rezumat şi durată (una de 3900 de secunde). Fiecare rând a… |
| `contract_attachments` | — | Fişiere lipite de un contract sau de un test drive: nume, mărime, tip, calea din depozit. 1 rând, un JPEG. Are dealership_id şi atârnă de `contracts` şi de `test_drives`. |
| `contract_clauses` | — | 0 rânduri (masa există, nu e folosită încă). Clauzele adăugate pe un contract: titlu, textul clauzei, ordinea, cine a scris-o şi când. |
| `contract_notes` | — | Notiţe interne lipite pe un contract (`content`, cine a scris, când). Masa e GOALĂ acum (0 rânduri) — judecată după coloane şi legături. |
| `contract_party_snapshots` | — | 2 rânduri. Poza clientului în clipa generării contractului, în `snapshot_data`: cnp, id_series, id_number, cui, iban, bank, adresa completă, email, telefon, legal_form. |
| `contracts` | — | 441 de rânduri, şapte feluri de hârtii: contract-cadru (84), ofertă (74), anexă de specificaţii (64), proces-verbal de recepţie (61), acord GDPR (55), contract naţional (54), fi… |
| `customer_documents` | — | 3 rânduri: `contract-test-2026.pdf` şi două imagini, fiecare cu calea în depozit sub `firma/customers/client/…`. Leagă clientul, uneori vânzarea (`deal_id`), şi cine a încărcat. |
| `customer_notes` | — | 32 de rânduri, 9 feb – 13 mai. Notiţele scrise de agenţi pe fişa clientului: text liber, cine a scris, când s-a scris şi când s-a modificat. |
| `customers` | — | Fişele clienţilor — 139 de rânduri. Ţine tot ce e mai sensibil: CNP, serie şi număr de buletin, cine l-a eliberat şi până când, permis, data naşterii, IBAN şi bancă, adresă comp… |
| `deal_notes` | — | 9 notiţe libere scrise de agenţi pe o oportunitate din pipeline (deal_id → sales_pipeline), cu autorul şi dealership_id propriu. Conţinutul e text liber tastat de om. |
| `dealership_document_templates` 🔸 | — | 434 de rânduri şi, măsurat, TOATE au `dealership_id` gol — sunt cele 7 şabloane implicite ale PRIMKRON, salvate în 434 de versiuni succesive. Coloana pentru firmă există, dar ni… |
| `dealership_features` 🔸 | — | Întrerupătoarele de module pornite pe mâna unui dealer anume, peste ce-i dă planul. 3 rânduri, toate pentru o singură firmă: module.invoices, module.integrations, module.documen… |
| `dealership_settings` | — | 14 rânduri, unul per firmă: logo, şablon de contract (jsonb), semnătura în trei forme, clauze proprii şi toată legătura cu ANAF — `anaf_client_id`, când s-a conectat, când expir… |
| `dealership_spv_credentials` | — | 14 rânduri, 28 iul – 11 aug. Cheile de acces ale firmei la ANAF: `spv_token`, `anaf_client_secret`, `anaf_refresh_token`, plus trei bife care spun DACĂ există secretul, fără să-… |
| `dealership_template_uploads` 🔸 | — | Dealerul îşi urcă propriul şablon de document (contractul lui, cu antetul lui), iar noi îl prelucrăm. 0 rânduri acum; din coloane: numele fişierului original, `storage_path`, ti… |
| `dealerships` | — | 14 rânduri — fişa fiecărei firme: nume, CUI, reg. comerţ, capital social, conturi bancare (jsonb), reprezentant cu serie şi număr de buletin, starea abonamentului şi `inactiv_di… |
| `document_series` | — | 54 de rânduri: contorul de numere pentru hârtii. Fiecare rând are prefixul („F" factură, „CH" chitanţă, „AC" antecontract, „PV" proces-verbal, „STK" stoc), următorul număr liber… |
| `incident_attachments` | — | Poze şi documente de la un incident în test drive. 5 rânduri: tip („photo"/„document"), numele fişierului, calea în depozit şi mărimea — poze cu o maşină, ~35 KB fiecare. |
| `intrastat_reports` | — | 0 rânduri acum. Coloanele arată o declaraţie Intrastat îngheţată: flow (intrare/ieşire), report_month, filter_country, row_count, total_value şi `snapshot_data` jsonb cu rânduri… |
| `invoice_lines` | — | 10 rânduri: liniile scrise pe factură — descriere, cantitate, unitate de măsură, preţ unitar, discount, total pe linie, cota şi suma TVA, plus VIN-ul maşinii vândute. |
| `invoice_notes` | — | Notiţe scrise pe o factură. Un singur rând acum, cu text scurt („dada", de probă). Are invoice_id spre `invoices`, cine a scris şi când, plus dealership_id. |
| `invoice_series` | — | 2 rânduri: prefixul (`PKR` — „Facturi vânzări auto", `PK` — „Abonamente PrimKron"), la ce număr s-a ajuns (`current_number`), dacă seria e activă şi când a fost declarată. |
| `invoices` | — | 22 de rânduri (15 standard, 7 proforme), 26 apr – 9 aug. Număr şi serie, data emiterii şi scadenţa, furnizorul şi clientul COPIAŢI în rând, sumele fără TVA / TVA / cu TVA, moned… |
| `onboarding_progress` | — | Lista de bifat de la pornirea firmei: 7 paşi (datele firmei, datele fiscale, sigla, prima maşină, primul client, invitarea unui agent, metoda de plată), cu câţi sunt gata. 14 râ… |
| `profiles` 🔸 | — | 16 rânduri — oamenii care intră în aplicaţie: nume, email, telefon, poză, funcţie, `last_login`, preferinţe de notificări, filiala implicită. 15 au firmă, 1 nu; 2 au rol de admi… |
| `received_invoices` | — | Facturile PRIMITE de dealer, trase din e-Factura ANAF. 9 rânduri reale: număr („LR-2026-1188"), dată, furnizor („Logistica Rapidă SRL"), sumă fără TVA, TVA, total (3.748,50 RON)… |
| `referral_codes` 🔸 | — | 2 rânduri: un cod scurt (ex. „A2EC1108") per firmă, cu `max_uses` = 5. Creat de RPC-ul de recomandări (`20260321220000_create_referral_system.sql`) şi citit de panoul de adminis… |
| `sale_documents` | — | Actele ataşate unei vânzări, cu fişierul real în depozit. 3 rânduri, fiecare cu file_name, storage_path („<firmă>/sales/<vânzare>/<fişier>"), tip, mărime şi crm_document_type — … |
| `sale_notes` | — | 5 rânduri: text liber legat de o vânzare, cine l-a scris şi când. Are `dealership_id` şi atârnă de `sales` cu ştergere în cascadă. |
| `sale_payments` | — | 12 rânduri, 15 mar – 28 iul. Plăţile primite pe o vânzare: suma, moneda, cursul şi modul cursului, data plăţii, felul ei (avans / rest), metoda, numărul chitanţei şi al facturii… |
| `sale_status_transitions` | — | 63 de rânduri: din ce stare în ce stare („pregatire_livrare" → „contract_semnat" → „castigat"), cine a făcut mutarea şi cu ce rol, motivul, plus câte o POZĂ completă a vânzării … |
| `sales` | — | 21 de vânzări. Preţ de vânzare, discount, cât s-a încasat, cât mai e de plătit, metoda de plată, legătura spre contract şi spre factură, maşina luată la schimb, datele de predar… |
| `sales_pipeline` | — | 21 de rânduri: afacerile în lucru — nume, client (obligatoriu), maşină, etapa, preţul aşteptat, probabilitatea în procente, cine se ocupă, motivul pierderii, notiţe şi data la c… |
| `service_documents` | — | Devize, poze, acte ataşate unei lucrări de service. 0 rânduri acum, dar coloanele spun tot: service_order_id, file_name, storage_path, file_url, tip, mărime, cine a încărcat. Ar… |
| `service_items` | — | 11 rânduri: descriere, tip (`labor`, `diagnostic`), cantitate, preţ unitar, total — ex. manoperă 325 lei. N-are `dealership_id`: atârnă de `service_orders` cu ştergere în cascad… |
| `service_notes` | — | 11 rânduri, 14 mar – 15 apr. Notiţele scrise pe o comandă de service: text liber, cine a scris, când s-a scris şi când s-a modificat. |
| `service_orders` | — | Comenzile din service — 17 rânduri: număr de comandă, maşina, mecanicul, starea, prioritatea, kilometrajul la primire, manoperă, piese, total, cererea clientului, moneda şi curs… |
| `service_parts` | — | 6 rânduri: piesele puse pe o comandă de service — nume piesă („capota"), cod, cantitate, preţ unitar (500.00, 675.00), total (7425.00), furnizor. |
| `service_photos` | — | 7 rânduri: poze din atelier legate de o comandă de service — tipul pozei, calea în depozit, descriere, cine a încărcat-o, numele şi mărimea fişierului. |
| `support_tickets` | — | Tichetele de ajutor trimise NOUĂ: subject, category, message, attachments (jsonb, cu poze în găleata privată `support-attachments`), status, resolved_at, plus cine a scris (crea… |
| `task_assignees` | — | Cine răspunde de care sarcină. 105 rânduri, fiecare doar cu task_id, user_id şi data la care a fost pus. E masa de legătură dintre `tasks` şi oameni — o sarcină poate avea mai m… |
| `task_attachments` | — | 2 rânduri: poze lipite de sarcini interne (`pricing-accent-final.png`, o fotografie de maşină), cu firma, sarcina, cine a încărcat şi calea din depozit. |
| `task_history` 🔸 | — | 338 de rânduri, 14 mar – 28 iul — cea mai populată masă din lot. Ce s-a schimbat la o sarcină: acţiunea, câmpul atins, valoarea veche şi cea nouă, plus o propoziţie gata scrisă … |
| `task_notes` | — | Notiţe pe o sarcină internă (`content`, cine a scris, când). 3 rânduri. |
| `task_templates` | — | 0 rânduri acum. Şabloane de sarcini făcute de dealer: name, title, description, task_type, priority, recurrence_type + recurrence_interval şi `is_shared`. Folosite de `src/hooks… |
| `tasks` | — | 95 de rânduri: sarcinile echipei — titlu, descriere, fel, prioritate, stare, cine a creat-o şi cui i-a dat-o, termen, plus legături spre client, maşină sau vânzare. Are şi sarci… |
| `team_channel_members` | — | Cine e în care cameră de discuţii a echipei. 32 de rânduri: channel_id, user_id, dealership_id, joined_at şi last_read_message_id (până unde a citit omul; la toate cele văzute e… |
| `team_channels` | — | 29 de rânduri, 2-3 per firmă, făcute automat la înscriere: „General", „Anunţuri", plus canale private. Ţine numele canalului, ultimul mesaj şi când a fost. De el atârnă `team_me… |
| `team_message_mentions` | — | 1 rând. Trei coloane: `message_id`, `user_id`, `dealership_id`. Adică: „în mesajul ăsta a fost pomenit (@) omul ăsta". Comentariul mesei: pomeniri, pentru dirijarea notificărilor. |
| `team_messages` 🔸 | — | Discuţia internă a echipei — 177 de rânduri. Mesaje scurte scrise de oameni, cine le-a trimis, în ce canal, la ce mesaj răspund, ataşamente (adresă, tip, nume, mărime) şi o colo… |
| `test_drive_incidents` | — | 1 rând, şi e grăitor: descriere („a intrat in mine"), zonele lovite („verde, usa spate"), cine e vinovat (`responsible_party = third_party`), numărul procesului-verbal de poliţi… |
| `test_drive_notes` | — | 28 de rânduri: notiţe de la test drive, agăţate de un contract sau de un test drive. Şi text scris de om, şi rânduri puse automat: „[Anulat automat — înlocuit cu test drive nou]". |
| `test_drives` | — | Probele de drum: 33 de rânduri, cu client, maşină, agentul care a mers, data, traseul, durata, kilometrajul la plecare şi la întoarcere, nivelul de carburant, o listă de verific… |

## Urme despre folosire — 7 reguli

Au ceas propriu, care merge şi cât timp firma plăteşte.

| masă | termen | ce ţine |
|---|---|---|
| `activity_log` | 24 de luni | 2745 de rânduri de forma „Document creat: PVR-2026-0012" sau „Oportunitate actualizată: Câștigat" — cine a apăsat, ce și când. Are dealership_id, plus legături spre client, mași… |
| `emailuri_inactivitate` 🔸 | 24 de luni | Goală azi (0 rânduri). Comentariul din bază: „Ce mesaj de inactivitate a plecat, catre cine si in ce ciclu. Cheia (firma, ciclu_din, ziua) e tot ce impiedica un al doilea mesaj … |
| `login_history` | 12 luni | Cine s-a logat, de unde şi cu ce. 389 de rânduri, toate cu acţiunea „login", plus adresa IP (ex. 82.76.59.117) şi semnătura navigatorului. Zero conţinut de afaceri. |
| `notifications · citite` | 1 lună | 81 de rânduri: „test drive programat" (48), „dealer nou înscris" (15), „sarcină cu termen aproape" (14), „test drive azi" (4). Fiecare cu titlu, mesaj şi un link către ecranul p… |
| `notifications · citite-fara-ora` | 3 luni | Notificări bifate ca citite, dar fără ora citirii. |
| `notifications · necitite` | 3 luni | 81 de rânduri: „test drive programat" (48), „dealer nou înscris" (15), „sarcină cu termen aproape" (14), „test drive azi" (4). Fiecare cu titlu, mesaj şi un link către ecranul p… |
| `stripe_webhook_events` | 3 luni | 2 rânduri, trei coloane: id-ul evenimentului de la Stripe (`evt_1U2Uar…`), tipul (`setup_intent.succeeded`) şi când l-am prelucrat. N-are `dealership_id`, iar `_unde_e_firma` în… |

## Ale PRIMKRON — 14 reguli

Nu pier odată cu firma.

| masă | termen | ce ţine |
|---|---|---|
| `admin_audit_log` 🔸 | 60 de luni | 71 de rânduri, 22 mar – 12 aug 2026: ce a făcut PERSONALUL PRIMKRON, nu dealerul. invite_dealership (14), enable/disable_feature (23), extend_subscription (16), change_plan (5),… |
| `admin_invites` 🔸 | — | Invitaţiile trimise de PRIMKRON ca să deschidă un cont de dealer. 2 rânduri: adresa de email, cine a invitat, starea („accepted"), planul promis (`plan_code`=„basic"), zilele de… |
| `admin_search_log` | 12 luni | 13 rânduri. Ce a scris un om din PRIMKRON în căutarea din panoul de administrare: query = „Silver", câte rezultate au ieşit şi pe ce categorii (dealers, users, pages, auditLog),… |
| `cui_cache` | 3 luni | Răspunsurile de la registrul firmelor, ţinute deoparte ca să nu întrebăm de două ori pentru acelaşi CUI. 15 rânduri: cheia e CUI-ul, rezultatul un pachet jsonb cu 12 câmpuri, pl… |
| `document_types` | — | Catalogul cu felurile de acte pe care le ştie aplicaţia. 7 rânduri şi TOATE au dealership_id gol: „Ofertă Autorulat", „Contract Vânzare-Cumpărare cadru", „Anexa 1 — Specificaţie… |
| `feature_definitions` | — | 8 rânduri, toate scrise în aceeaşi clipă (25 mai 2026): catalogul modulelor — module.documents, module.integrations, module.invoices, module.messages, module.sales, module.servi… |
| `mese_de_schelarie` | — | 13 rânduri, câte unul pentru fiecare masă considerată „schelărie": admin_invites, dealership_settings, dealership_spv_credentials, document_series, notifications, onboarding_pro… |
| `referrals` | — | 0 rânduri azi. Din migrarea care a creat-o: cine pe cine a recomandat — firma care recomandă, firma recomandată, emailul invitat, codul şi starea: `pending`, `registered`, `acti… |
| `registrul_pastrarii` | — | Registrul de faţă: câte o linie pentru fiecare masă, cu clasa şi termenul ei. |
| `stergeri_firme` 🔸 | 60 de luni | Registrul nostru cu fiecare ştergere de firmă, inclusiv probele „în gol". 0 rânduri (n-a fost nevoie încă). Ţine: ce firmă (cui, denumire), cine era patronul (owner_user_id, own… |
| `subscription_plans` | — | 3 rânduri, scrise pe 3 feb 2026: Silver (`basic`) 245 lei / 49 €, Gold (`premium`) 395 lei / 79 €, Platinum (`enterprise`) 495 lei / 99 €, cu plafoanele de agenţi 5 / 5 / nelimi… |
| `subscriptions` | — | Abonamentul dealerului la PRIMKRON — 13 rânduri, stări „active" şi „expired". Planul, perioada curentă (11 aug → 10 sep 2026), sfârşitul probei, identificatorii Stripe, data anu… |
| `system_settings` | — | 3 rânduri, comutatoarele întregii platforme, citite direct: `maintenance_mode` = false, `default_trial_days` = 14, şi `stergerea_datelor_activa` = false. |
| `user_roles` | — | 17 rânduri, doar user_id + rol: 13 `owner`, 2 `agent`, 2 `saas_admin`. Cheia străină duce la `auth.users` (ştergere în cascadă), NU la o firmă — de aceea `_unde_e_firma` întoarc… |

## Se sting singure — 4 reguli

Pe expirare sau pe eveniment, nu pe vârstă.

| masă | termen | ce ţine |
|---|---|---|
| `arhive_dealeri` | — | 0 rânduri (masa e nouă, 12 aug). E chitanţa pachetului ZIP cu tot ce a construit dealerul, pe care şi-l descarcă între ziua 14 şi ziua 90 de inactivitate: CUI, denumire, patron … |
| `car_shares` | — | Linkuri publice cu o maşină, de trimis unui client pe WhatsApp. 1 rând: un jeton (`token`), un contor de vizualizări (12) şi o dată de expirare — care la rândul ăsta e GOALĂ. |
| `comparison_shares` | — | Linkurile publice prin care dealerul trimite unui client o comparaţie între maşini. 0 rânduri acum. Are token, car_ids, views_count şi expires_at. |
| `rate_limits` | — | 0 rânduri acum. Trei coloane: `key` (cine bate la uşă), `window_start` (minutul curent) şi `request_count`. E numărătoarea care opreşte pe cineva care încearcă 5.000 de parole p… |

## 🔸 Alese la limită

Toate au fost trase spre partea sigură (fără ceas). Merită revăzute de un om:

- **`admin_audit_log`** — Probat acum: `_unde_e_firma('admin_audit_log')` întoarce NULL, deci masa NU intră în ştergerea de la 90 de zile — e a noastră. E jurnalul NOSTRU despre folosire, adică exact ce cere GDPR art. 5(1)(e) să aibă termen. 60 de luni pentru că rândurile astea nu sunt „cine a apăsat un buton": sunt dovada unor decizii cu BANI (600 de zile gratis, schimbare de plan). Le ţinem cât ţine legea contabilităţii pentru actele care explică bani (82/1991 art. 25), ca să n-avem jurnalul mai scurt decât factura pe care o explică.
- **`admin_invites`** — Nu e munca dealerului, e a noastră: cine pe cine a chemat şi ce i-a promis — jurnal de administrare. Fără termen, pentru că e hârtia pe care scrie ce preţ şi câte zile gratis i-am promis, adică baza discuţiei când vine factura. AM EZITAT: ţine şi un email (dată personală), deci un termen ar fi apărat GDPR-ul; am ales să n-o tai, pentru că sunt 2 rânduri şi pierderea doare mai tare decât păstrarea.
- **`agent_achievements`** — E o diplomă pe peretele agentului, nu un jurnal de apăsări: fiecare insignă se naşte dintr-o vânzare reală a firmei, deci e rezultat de afaceri. Am ezitat — seamănă cu un decor şi s-ar putea recalcula din vânzări. Regula 1: la ezitare aleg `dealer`, fără ceas.
- **`agent_streaks`** — Am ezitat: numerele se nasc DIN folosire, deci seamănă a urmă. Dar nu e un jurnal — nu e o listă de „cine ce a apăsat, când". E un singur rând pe agent, cu un record pe care omul l-a câştigat şi pe care i-l arată modulul de gamificare. Un ceas n-ar tăia o urmă, i-ar şterge trofeul. Regula 1: la ezitare, dealer.
- **`car_price_history`** — Am ezitat serios — seamănă cu un jurnal, are „cine a schimbat". Dar ce ţine sunt PREŢURI ale mărfii, nu apăsări de buton, iar preţul dinainte justifică discountul de pe factură şi marja de la art. 312. Regula 1: la ezitare, dealer, fără ceas.
- **`dealership_document_templates`** — Masa e făcută pentru două feluri de rânduri: şablonul din fabrică (fără firmă) şi textul rescris de un dealer (cu firmă). Am clasat după cum e PROIECTATĂ, nu după ce e în ea azi — regula de proiect spune că datele existente nu sunt criteriu de design. Rândurile PRIMKRON n-au firmă, deci ştergerea unei firme nu le atinge: probat, masa nu apare în `ce_date_are_firma` pentru niciun dealer.
- **`dealership_features`** — Conţinutul e al PRIMKRON-ului — doar administratorii scriu aici — dar clasa `platforma` cere explicit „nu piere cu firma", iar rândul ăsta PIERE şi TREBUIE să piară: FK spre `dealerships`, deci intră în `ce_date_are_firma`. Fiind legat de firmă şi fără ceas propriu, se potriveşte la `dealer` după cum sunt definite clasele. Acelaşi test l-am aplicat la `referral_codes` şi `support_tickets`.
- **`dealership_template_uploads`** — Miezul e FIŞIERUL LUI — hârtia firmei, nu un jurnal despre folosire. Cât timp plăteşte, şablonul lui rămâne. AM EZITAT: partea de „stare, cine a prelucrat, notiţe" seamănă cu un bilet de suport, care ar merita ceas; dar biletul şi fişierul stau în acelaşi rând, iar un ceas i-ar lua şi fişierul.
- **`emailuri_inactivitate`** — E jurnalul NOSTRU despre ce i-am scris dealerului, nu conţinut de afaceri al lui ⇒ urmă, cu ceas propriu. Am ezitat între urmă şi platformă: are `dealership_id` şi `_unde_e_firma` o recunoaşte, deci moare odată cu firma — iar platformă, prin definiţie, NU moare cu firma. 24 de luni, aliniat cu `activity_log`, ca să acopere cu mult ciclul de 90 de zile.
- **`profiles`** — Am ezitat: masa stă pe două picioare — agenţii mor odată cu firma, dar `sterge_datele_firmei` DEZLIPEŞTE patronul (`dealership_id = NULL`) ca să rămână lead şi să poată cumpăra din nou. Conţinutul principal rămâne echipa dealerului ⇒ dealer, fără ceas.
- **`referral_codes`** — Am ezitat: codul e mecanica programului NOSTRU, deci ar suna a „platformă". Dar platformă înseamnă „nu piere cu firma", iar ăsta piere: probat acum, `_unde_e_firma('referral_codes')` întoarce `t.dealership_id = $1`, plus FK ON DELETE CASCADE. Cele două lucruri care contează — fără ceas propriu, moare cu firma — sunt exact cele ale clasei „dealer". Acelaşi test l-am aplicat la `support_tickets` şi `dealership_features`.
- **`stergeri_firme`** — Scrie chiar pe masă: „Urma fiecarei stergeri… Fara chei straine: randul trebuie sa supravietuiasca firmei pe care o descrie". CORECTEZ o dovadă din prima trecere: doar `sterge_datele_firmei` o ocoleşte pe nume (`CONTINUE WHEN r.masa = 'stergeri_firme'`) — verificat acum în definiţia funcţiei; `ce_date_are_firma` NU o ocoleşte, iar `_unde_e_firma('stergeri_firme')` întoarce `t.dealership_id = $1`. Concluzia rămâne aceeaşi: supravieţuieşte ştergerii ⇒ platformă. Termen ridicat de la 24 la 60 de luni, ca să fie la fel cu `admin_audit_log`: ambele sunt jurnalul nostru de administrare despre fapte cu urmări (bani dăruiţi, date distruse), şi n-are sens ca dovada că am ŞTERS corect să moară înaintea dovezii că am DĂRUIT un abonament.
- **`task_history`** — AICI AM EZITAT. La prima vedere e urmă curată: „cine ce a apăsat". Două lucruri m-au mutat pe `dealer`. Întâi, FK spre `tasks` cu ON DELETE CASCADE — copilul urmează părintele. Al doilea, `src/hooks/useTaskHistory.ts` îl citeşte şi îl arată pe pagina sarcinii, cu numele şi poza celui care a schimbat. Nu e jurnalul NOSTRU despre folosire, e cronologia pe care o citeşte dealerul. Regula 1 şi direcţia greşelii îmi dau dreptate.
- **`team_messages`** — Tentaţia e să pui ceas, cum face orice aplicaţie de chat. AM EZITAT şi am ales `dealer`: (1) în chat se hotărăsc lucruri cu bani — „dă-i 2.000 discount" — şi mesajul devine dovada înţelegerii interne; (2) dealerul e operatorul datelor din discuţiile lui, deci cât ţine chatul e decizia LUI. Regula direcţiei: când eziţi, fără ceas.

## De ce nu poate deraia

- Regulile stau în `public.registrul_pastrarii`, nu împrăştiate prin cron şi cod.
- Constrângerea `munca_dealerului_nu_primeste_ceas` **interzice în bază** un termen
  pe clasa `dealer`. Nu e o convenţie, e un refuz.
- Mătura `curata_dupa_registru()` mai verifică o dată în mers şi sare peste orice
  rând care ar avea şi clasa `dealer`, şi termen.
- Fără argument, mătura doar NUMĂRĂ. Ca să şteargă, trebuie cerut: `(false)`.
- Santinela `registrul_pastrarii_e_complet()` se plânge când apare o masă nouă
  neclasificată. Se rulează cu `python3 scripts/verifica-registrul-pastrarii.py`.
