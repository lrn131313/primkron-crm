# Documente default Primkron — design spec

**Data:** 2026-06-11
**Status:** aprobat de user (sesiunea 2026-06-11)
**Sursa:** 6 drafturi docx de la partener în `/home/lrn/Desktop/PRIMKRON DOCUMENTS/` (câmpurile evidențiate galben/text roșu = date de umplut din aplicație) + formular test drive conceput intern.

## Scop

CRM-ul generează **doar** setul de documente de mai jos (default global, editabil de admin fără deploy). Tot ce există azi pe generarea de documente (9 tipuri, șabloane Handlebars de contract, PLACEHOLDER_TEMPLATE generic, contractele de test din DB) **se șterge**. Dealerii pot cere în continuare șabloane personalizate prin fluxul existent (intray → admin transcrie → override per-dealer); tipuri complet noi per-dealer rămân posibile prin registry (`document_types.dealership_id`).

## Cele 7 tipuri (registry nou)

| # | Slug | Document | requires_customer | requires_car | E-sign |
|---|------|----------|-------------------|--------------|--------|
| 1 | `oferta` | Ofertă Autorulat | da | da | da |
| 2 | `cvc_cadru` | Contract Vânzare-Cumpărare cadru — autovehicul rulat | da | da | da |
| 3 | `anexa_spec` | Anexa 1 — Specificație autoturism | da | da | da |
| 4 | `gdpr` *(nou)* | Anexa 2 — Acord prelucrare date (GDPR) | da | **nu** | da |
| 5 | `pvr` | Anexa 3 — PV Predare-Primire (PF/PJ adaptiv) | da | da | da |
| 6 | `cvc_national` *(nou)* | Contract Înstrăinare-Dobândire mijloc de transport (național) | da | da | da |
| 7 | `test_drive` | Formular Test Drive (conceput intern) | da | da | da |

- Slug-urile existente se refolosesc (`oferta`, `cvc_cadru`, `anexa_spec`, `pvr`, `test_drive` — zero churn în codul test-drive); `gdpr` și `cvc_national` sunt noi.
- `ditl_inreg`, `ditl_scot`, `atestare`, `cvcs` dispar din registry.
- Doar tipurile active din registry sunt generabile; selectorul de tip devine 100% registry-driven (constanta `CONTRACT_TYPES` dispare ca sursă de adevăr).
- Anexele 1–3 sunt părți integrante ale contractului cadru (cap. 11.3 din draftul partenerului); Oferta și CVC Național sunt independente.

## Decizii (răspunsurile userului)

1. **Ștergem tot** ce e azi pe generarea de documente și implementăm setul partenerului + test drive intern.
2. **Datele existente**: se șterg toate contractele (46 total; HardTech Motors — client real — are doar 7 drafturi din 2026-02, nimic semnat/trimis → neafectat practic). 0 șabloane / 0 upload-uri / 0 tipuri custom în prod.
3. **Anexa 3 PF/PJ**: un singur șablon adaptiv — blocul „cumpărător" rezolvă PF (CNP/CI/domiciliu) sau PJ (denumire/CUI/sediu/reprezentant) după `customers.customer_type`. (Partenerul a livrat doar varianta PF; varianta PJ e acoperită adaptiv.)
4. **Legare anexe**: legate de contractul cadru, dar și generare liberă. Gardă anti-duplicat cu eroare clară. La generarea unei anexe fără contract cadru → dialog „generezi și contractul + alte anexe?" cu bife per document.
5. **Preț în lei (CVC Național)**: curs BNR automat al zilei + sumă editabilă în editor înainte de înghețare. Suplimentar: `cars.price_ron` devine **obligatoriu** în modulul Mașini.
6. **Arhitectură șabloane default**: varianta A — rânduri globale (`dealership_id IS NULL`) în `dealership_document_templates`, editabile de admin din editorul existent, fără deploy.
7. **PV-ul din pagina de vânzare**: butonul existent (pipeline legacy Handlebars) se redirecționează către documentul `pvr`; legacy `sale/proces-verbal.html` dispare.
8. **E-sign**: toate cele 7 tipuri trimisibile la Documenso; dealerul decide per document.
9. **Restore to default**: pe șablonul personalizat al unui dealer, admin (doar admin) are buton „Restaurează la default" → revine pe globalul tipului.
10. **Extensibilitate**: adăugarea de documente/tipuri noi în viitor (global sau per-dealer, la cerere) trebuie să rămână posibilă fără schimbări arhitecturale — acoperită de registry + șabloane globale.

## 1. Reset (operațiune unică, la livrare)

- DELETE toate rândurile `contracts` (+ `contract_clauses` cascade); reset `document_series` pentru tipurile dispărute.
- PDF-urile de contract din storage se șterg prin **Storage API** (NU SQL — trigger-ul `protect_objects_delete` blochează `DELETE FROM storage.objects`, lecția Cars Bug B).
- `document_types`: se golește și se reseedează cu cele 7 tipuri.
- Se șterg șabloanele Handlebars de contract (`api/_pdf/templates/contract/*`) + `sale/proces-verbal.html`. **`car/car-share.html` și pipeline-ul car_share rămân neatinse.**

## 2. Model de date

- `dealership_document_templates.dealership_id` → **nullable**; NULL = default global per tip.
  - Index unic parțial nou: un singur global activ per `document_type`.
  - RLS: globalele SELECT pentru toți autentificații; INSERT/UPDATE/DELETE doar saas_admin (consistent cu lockdown-ul din migrarea 20260510180000).
  - Rezolvare la creare contract: șablon per-dealer activ → default global. (PLACEHOLDER_TEMPLATE dispare.)
- `contracts.parent_contract_id` uuid NULL, FK → contracts(id) ON DELETE SET NULL.
  - Gardă duplicat: index unic parțial `(parent_contract_id, document_type)` WHERE `parent_contract_id IS NOT NULL AND status <> 'cancelled'` + mesaj prietenos în UI.
  - Ștergerea unui contract cu anexe: convenția delete-impact existentă (listă „vor fi afectate…"); anexele devin standalone (SET NULL).
- `dealerships`: + `representative_name`, `representative_title`, `website` (text, NULL). Editabile din Setări prin fluxul existent de aprobare a modificărilor de profil. Folosite de chips (`Reprezentată prin X în calitate de Y`, blocul de contact GDPR).
- `cars.price_ron`: obligatoriu la nivel de formular (Zod + mesaj RO); fără constrângere DB (rândurile vechi rămân valide); nudge vizual pe pagina mașinii dacă lipsește.

## 3. Catalog de chips (32 → ~70)

- **`car.*` (+~18)**: make, model, year, fabrication_date + first_registration_date (chip combinat „an (prima înmatriculare la …)"), color_exterior, engine_serial, vin, mileage, engine_capacity_cc, fuel_type, horsepower, transmission, body_type, drivetrain, co2_emissions, emission_standard, itp_expiry_date, civ_series, registration_number, features, list_price. Toate coloanele există.
- **`customer.*` (+~12)**: adresă completă compusă (street, street_number, building, staircase, floor, apartment, city, county), id_series + id_number (+ id_issued_by), iban, bank, driving_license_number, birth_date; PJ: company_name, cui, reg_commerce, legal_form, representative (nume complet + funcție).
- **Chips adaptive PF/PJ**: ex. `customer.party_identity` — rezolvă blocul complet de identificare după `customer_type`; folosit în `cvc_cadru`, `pvr`, `cvc_national`. Mecanism: resolver-ul primește customer_type și compune textul.
- **Bifele GDPR**: cele 4 consimțăminte de marketing din Anexa 2 rămân glife statice □ în șablon (se bifează la semnare) — CRM-ul nu stochează aceste 4 consimțăminte distincte (`marketing_consent_channels` ține canale, nu scopuri). Granularitate v2 dacă apare nevoia.
- **`dealership.*` (+3)**: representative_name, representative_title, website.
- **`sale.*` (+~5)**: discount_amount, payment_method, price_lei (sale_price × curs BNR), price_lei_words (număr→litere RO), bnr_rate.
- **`contract.*` (+2)**: parent_number, parent_date (antetul anexelor: „ANEXA 1 – Contract: nr/data").
- **Util nou**: convertor românesc număr→text (`src/lib/numberToWordsRo.ts`) cu teste unitare.
- **Curs BNR**: edge function `bnr-rate` (XML public bnr.ro, fără cheie, fail-soft) + hook client cu cache (staleTime ~12h). Valoarea intră în resolver la generare; suma rămâne editabilă înainte de freeze.

## 4. Editor — suport tabele

`@tiptap/extension-table` (+ TableRow/TableCell/TableHeader) + controale minime în toolbar + CSS de print în scaffold-ul PDF (`renderBodyHtmlDocument`). Necesare pentru tabelul de specificații 4 coloane (Ofertă, Anexa 1). Page break, signature anchors și freeze există deja.

## 5. Corpurile șabloanelor (7 seed-uri globale)

Transcriere fidelă a textului legal din docx → JSON Tiptap, cu regulile:
- datele vânzătorului (HardTech hardcodat în drafturi) → chips `dealership.*` (multi-tenant);
- datele exemplu (Tesla/Toyota/client) → chips `car.*`/`customer.*`/`sale.*`;
- liniile punctate (documente predate la livrare, observații) → text editabil per document;
- „Pachet Beneficii incluse în preț" → seed cu liniile standard ale partenerului, editabil per document;
- ancore de semnătură (`dealer` + `customer`) plasate la secțiunile de semnături;
- checkbox-urile GDPR → glife statice □ (se bifează la semnare).

Formularul Test Drive: conceput intern pe câmpurile existente (`test_drive_date/route/duration/km_start`, CI + permis client din `customers`, identificare mașină, declarație de răspundere + semnături).

## 6. Flux de generare & guards

- Selector tip = doar tipurile active din registry.
- Creare contract cadru → bife opționale „generează și Anexa 1/2/3" (documente copil legate, preiau nr/data).
- Creare anexă fără contract cadru pentru clientul+mașina respectivă → dialog: „Nu există contract cadru. Generezi și contractul + alte anexe?" cu bife per document.
- Anexă duplicată pe același contract → eroare clară (index + handling în mutație).
- Butonul „Proces verbal" din `SaleDetailPage` → creează/deschide documentul `pvr` al vânzării (legat de contractul cadru dacă există).

### Personalizare per-dealer & restore to default

- Dealerul cere personalizarea oricărui șablon prin fluxul existent (intray → admin transcrie → rând per-dealer care suprascrie globalul). Neschimbat.
- **NOU — „Restaurează la default" (doar saas_admin)**: pe șablonul personalizat al unui dealer, buton care șterge/dezactivează rândul per-dealer → dealerul revine automat pe defaultul global. Cu dialog de confirmare; vizibil doar în UI-ul de admin, nu la dealer.

### Extensibilitate (cerință explicită)

- Tipuri noi de documente (globale sau per-dealer, la cerere) se adaugă fără cod prin registry-ul `document_types` + UI-ul admin existent „Tipuri documente" (`/administrare/documente`) + un șablon global/per-dealer autorat în editor. Arhitectura de față nu blochează nimic din asta.

## 7. PDF & e-sign

- `api/generate-pdf` păstrează pentru contracte doar ramura `body_html` (Tiptap); ramura Handlebars de contracte se șterge. Pipeline-urile `sale` (fără proces_verbal) și `car_share` rămân.
- Allowlist Documenso: toate cele 7 tipuri.

## 8. Out of scope (explicit)

- Variantă PJ separată pentru Anexa 3 (acoperită adaptiv; dacă partenerul trimite draft PJ distinct, devine revizie de șablon global — fără cod).
- Semnătura olografă scanată a dealerului în PDF (signature_url există în settings, neabordat acum).
- Facturare/ANAF — neatins.

## 9. Verificare

- Unit (Vitest): convertor număr→litere, resolver adaptiv PF/PJ, compunere adresă, gardă duplicat, creare pachet (contract + anexe), binding chips noi.
- Playwright: generare happy-path pentru fiecare din cele 7 documente (creare → editor → marcare generat → PDF).
- Browser verify (Brave DevTools): zero erori console; verificare vizuală PDF pe date reale pentru fiecare șablon.
- `npm run typecheck` + `npx vitest run` + biome verzi; gitnexus_impact pe schimbările semantice (useCreateContract, resolver, generate-pdf).

## Riscuri & note

- **Fidelitatea textului legal** = responsabilitatea partenerului; transcrierea se verifică vizual PDF vs docx per document. Orice corecție ulterioară = edit pe șablonul global (fără deploy).
- **BNR indisponibil** la generare → chip-ul rămâne nerezolvat (placeholder vizibil), suma se completează manual în editor; nu blocăm generarea.
- **Wipe-ul** e ireversibil — se execută doar după confirmarea finală a userului la implementare, cu raport prealabil (count-uri pe dealership).
