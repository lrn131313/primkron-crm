# Detail Page Cloning — Design Spec

## Goal

Clone CustomerDetailsPage L-frame architecture to all 6 modules: Service, Test Drive, Sales, Tasks, Contracts, Invoices. Identical layout, navigation, and UX patterns — only domain content differs.

## Gold Standard: CustomerDetailsPage

**Architecture:**
```
Sticky Header (sticky top-0 z-10, fixed height)
├── ← (back arrow, no text)
├── Type Badge + Entity Title
├── Status Badge Dropdown (direct change)
├── Action Button (primary) + Actions Dropdown (secondary actions + Șterge last)
└── [flex-1 flex flex-col]
    ├── Left Sidebar (hidden lg:flex w-44, sticky top-[77px])
    │   └── Collapsible Sections (localStorage persistence)
    │       └── Nav items with optional badge counts
    │
    └── Main Content (flex-1 min-w-0)
        ├── KPI Cards Grid (grid-cols-2 sm:grid-cols-4, context-aware per active tab)
        └── Tab Content (hash-based URL: /entity/:id#tab_name)
            └── Scrollable content area
```

**Key patterns:**
- Tab navigation via URL hash (`location.hash`), default `#info`
- Sidebar sections collapsible with `localStorage` persistence
- Mobile: sidebar becomes Sheet drawer
- KPI cards change based on active tab
- All data fetched via `useQuery` hooks
- Live updates (real-time subscriptions, no refresh needed)
- No vertical 3-dots menu (⋮) — all actions in Actions dropdown, Șterge always last

## Shared Components (to create)

| Component | Purpose |
|-----------|---------|
| `DetailPageLayout.tsx` | L-frame: sticky header + sidebar + main content |
| `DetailPageHeader.tsx` | Back arrow, title, status dropdown, action buttons |
| `DetailPageSidebar.tsx` | Collapsible sections, nav items, badges, mobile Sheet |
| `DetailPageKPIs.tsx` | Context-aware KPI grid (config-driven per module) |
| `useDetailPageTabs.ts` | Hash-based tab navigation hook |

## Golden Rules

1. **Info + Note + Activitate** — mandatory on ALL modules
2. **Sticky header height** — identical to Customer, no overflow from extra elements
3. **First sidebar item = `#info`** — always the default/landing tab
4. **Live updates** — no page refresh needed
5. **No ⋮ dropdown** — Actions dropdown includes Șterge as last item
6. **Sidebar is contextual** — sections vary per module, not forced 3 sections
7. **Preserve all existing functionality** — no existing feature should be lost during cloning. If something exists today, it must appear in the new L-frame layout.
8. **Soft-delete for fiscal entities** — Invoices, Contracts, Service Orders cannot be hard-deleted (Romanian accounting law). Use `deleted_at` column. Hard delete only for Tasks and Test Drives.

## Shared Component Interfaces

```typescript
interface DetailPageConfig {
  backTo: string;                    // e.g., '/service'
  title: ReactNode;                  // e.g., "Revizie 30.000 km"
  subtitle?: string;                 // e.g., "#CMD-00123"
  statusField: string;               // DB column name
  statusOptions: { value: string; label: string; color: string }[];
  primaryAction: { label: string; onClick: () => void; type: 'navigate' | 'inline' | 'action'; conditionalOn?: string[] };
  secondaryActions: { label: string; onClick: () => void; destructive?: boolean }[];
  sidebarSections: SidebarSection[];
  kpiConfigs: Record<string, KPICard[]>;  // keyed by tab hash
}

interface SidebarSection {
  title: string;
  items: { hash: string; label: string; icon: LucideIcon; count?: number; alertCount?: number }[];
}
```

Note: `primaryAction.type`:
- `'navigate'` = goes to /entity/:id/edit (Service, Sales, Contracts)
- `'inline'` = toggles inline editing mode (Customer)
- `'action'` = executes an action directly (Test Drive "Finalizează", Task "Marchează finalizat")

`primaryAction.conditionalOn` = array of statuses where the action is visible. E.g., Test Drive "Finalizează" only on `['scheduled']`.

## States (Loading / Error / 404)

All detail pages must handle:
- **Loading:** Skeleton layout matching L-frame structure (sidebar skeleton + header skeleton + content skeleton)
- **Error:** ErrorCard with retry button
- **404 / Deleted:** Navigate back to list page with toast "Entitatea nu a fost găsită"

---

## Module 1: Service (`/service/:id`)

### Sticky Header
- ← (back arrow)
- **Title** (new field, e.g., "Revizie 30.000 km") + `#CMD-00123` small subtitle
- Mașină (nr. înmatriculare + make model, link to car detail)
- Client + telefon (link, dacă există)
- Status dropdown: `scheduled | in_service | completed | cancelled`
- Primary: **Editează**
- Actions: Adaugă Lucrare (→ form #items) · Adaugă Piesă (→ form #parts) · Șterge

### Sidebar
1. **General:** Info, Lucrări & Piese, Garanție, Note, Activitate
2. **Financiar:** Documente, Facturare
3. **Media:** Fotografii, Comunicare

**Sidebar badges:**
- Lucrări & Piese: `count` (nr. items + parts)
- Note: `count` (nr. note)
- Fotografii: `count` (nr. photos)

### KPI Cards
- **Default (info):** Data recepție · Manoperă (RON) · Piese (RON) · Total general (RON)
- **Lucrări tab:** Nr. lucrări · Subtotal manoperă · Ore estimate · Total general

### Info Tab
- Date generale: mașină (link), mecanic, km recepție, date programare
- Subsecțiune **Garanție** (warranty_until, acoperit da/nu) — summary only, detail in Garanție tab

**Existing features to preserve:**
- `isOverdue` visual indicator — red card border + "Termen depășit" banner when `estimated_completion` passed
- Priority badge display
- Customer link (→ `/customers/:id`) when customer exists
- Estimated completion date in KPI or Info
- "Adaugă la pipeline" action — navigates to `/pipeline/deals/new?car_id=...`
- Linked Sale cross-link ("Oportunitate de vânzare" badge)

**Note on `title` field:** This is a NEW field. Existing orders will show empty title until backfilled. `order_number` remains visible as subtitle.

### Garanție Tab (NEW)

#### Secțiune 1: Detalii Garanție
| Câmp | Tip | Descriere |
|------|-----|-----------|
| Tip garanție | Select | Legală (24 luni) · Producător · Extinsă · Piese & Manoperă · Anticoroziune · Recall |
| Data început | Date | Start garanție |
| Data expirare | Date | `warranty_until` |
| KM limită | Number | Garanție valabilă până la X km |
| KM la recepție | Number | `km_at_reception` (referință) |
| Acoperit de garanție | Select | Da · Nu · Parțial |
| Ce acoperă | Text | "Doar manopera" / "Piese + manoperă" / detalii |

#### Secțiune 2: Claim Producător
| Câmp | Tip | Descriere |
|------|-----|-----------|
| VIN | Text | Auto-populat de la mașină |
| Cod defect producător | Text | Cod specific producătorului |
| Cod operațiune (barem timp) | Text | Codul de manoperă normat |
| Nr. referință claim | Text | Cod intern producător |
| Status claim | Select | Trimis · Aprobat · Respins · Plătit |
| Aprobare prealabilă necesară | Boolean | Pentru reparații majore |

#### Secțiune 3: Financiar Garanție
| Câmp | Tip | Descriere |
|------|-----|-----------|
| Piese decontate (RON) | Number | Valoare acoperită de producător |
| Manoperă decontată (RON) | Number | La barem producător |
| Contribuție client (RON) | Number | Diferența plătită de client |
| Status plată | Select | Nedecontat · Trimis · Aprobat · Plătit |

#### Secțiune 4: Documente Garanție
- Upload: Ordin de reparație, Certificat control calitate, Carnet service, Talon auto
- Reclamația scrisă a clientului

#### Notă legală
**OUG 140/2021:** Reparația în garanție max 15 zile calendaristice. Countdown indicator vizual dacă comanda e sub garanție.

### DB Changes (Service)
- `service_orders.title` (text, nullable) — titlu comandă
- `service_parts.links` (jsonb, default `'[]'`) — linkuri furnizori per piesă
- Tabel `service_warranty_claims` sau câmpuri pe `service_orders`:
  - `warranty_type`, `warranty_start`, `warranty_end`, `warranty_km_limit`
  - `warranty_covered` (enum: yes/no/partial), `warranty_coverage_details`
  - `claim_defect_code`, `claim_operation_code`, `claim_reference`
  - `claim_status`, `claim_preapproval_required`
  - `warranty_parts_reimbursed`, `warranty_labor_reimbursed`, `warranty_client_contribution`
  - `warranty_payment_status`

### Cleanup (Service)
- Scoatem tab Tasks de pe Service detail (Note e suficient)

---

## Module 2: Test Drive (`/test-drives/:id`)

### Sticky Header
- ← (back arrow)
- **Client — Mașină** (e.g., "Ion Popescu — Dacia Duster 2024")
- Status dropdown: `scheduled | completed | cancelled | no_show | incident`
- Primary: **Finalizează**
- Actions: Reprogramează · Raportează Incident · Anulează · Șterge

### Sidebar
1. **General:** Info, Note, Activitate
2. **Financiar:** Documente (+ warning dacă lipsesc obligatorii, + documente Service linkate)
3. **Interacțiuni:** Incident / Raport daune

### KPI Cards
- **Default:** Data programată · Durata (min) · KM start · KM final

### Info Tab
- Mașină (link → car detail)
- Client (link → customer detail) + telefon
- Agent responsabil
- **Pre-drive checklist** — warning vizual dacă lipsesc:
  - 🔴/✅ Permis conducere
  - 🔴/✅ Asigurare RCA/CASCO
  - 🔴/✅ Consimțământ GDPR
  - 🔴/✅ KM start completat
  - 🔴/✅ Combustibil completat
- **"Clientul este interesat"** — badge vizibil
- Inspecție: KM start, KM final, nivel combustibil start/final

### Incident Tab
- Descriere incident, data, fotografii daune (existent via `report_incident` RPC)
- Link către comanda de Service creată din incident (dacă există)

**Existing features to preserve:**
- `test_drive_route` field display
- "Clientul este interesat" toggle (not just badge — `useUpdateTestDriveInterested` mutation)
- Reschedule dialog fields: new date, route, duration
- KM parcurși (computed: `km_end - km_start`)
- Linked Sale cross-link badge ("Există o vânzare legată")
- Service order link from Incident — navigate to `/service/:id` (not filtered list)

**Cleanup detail:**
- `test_drive_notes` rows with `type='feedback'` — add migration to delete or archive these rows, don't leave orphaned data

### DB Changes (Test Drive)
- Adăugare status `incident` în check constraint pe `test_drives.status`
- `test_drives.fuel_level_start` (text, nullable)
- `test_drives.fuel_level_end` (text, nullable)

### Cleanup (Test Drive)
- Scoatem Check-in din acțiuni și frontend/backend
- Scoatem Comunicare tab complet (frontend + backend)
- Redenumire "Observații interne" → "Note" (inclusiv backend column rename)
- Scoatem "Feedback client" complet (frontend + backend)
- Scoatem tab Tasks de pe Test Drive detail

---

## Module 3: Sales (`/sales/:id`)

### Sticky Header
- ← (back arrow)
- **Client — Mașină** (e.g., "Ion Popescu — Dacia Duster 2024")
- Status dropdown: cele 14 existente (status-urile se vor redefini ulterior — separare leads vs sales)
- Primary: **Editează**
- Actions: Adaugă Plată · Generează Factură · Creează Contract · Șterge

### Sidebar
1. **General:** Info, Note, Activitate
2. **Financiar:** Plăți, Documente, Facturi, Finanțare
3. **Livrare:** Checklist, e-Transport
4. **Interacțiuni:** Sarcini

### KPI Cards
- **Default:** Preț total · Achitat · Rest de plată · Nr. facturi

### Info Tab
- Date vânzare: client (link), mașină (link), agent, data, preț
- Financial badge (neachitat/parțial/integral)
- **Secțiune colapsabilă Trade-in:**
  - Mașină veche (make, model, year, VIN)
  - Rabla eligibil (da/nu)
  - Certificat casare (upload/status)
  - Atestare fiscală ANAF
  - Valoare trade-in (RON)

### Finanțare Tab
| Câmp | Tip | Descriere |
|------|-----|-----------|
| Tip finanțare | Select | Cash · Leasing · Credit |
| Bancă / IFN | Text | Instituția financiară |
| Nr. aprobare | Text | Număr aprobare credit/leasing |
| Avans (RON) | Number | Down payment |
| Durată contract (luni) | Number | |
| Rată lunară (RON) | Number | |
| Status | Select | În așteptare · Aprobat · Respins |

### Checklist Tab (EXISTS — preserve from current `#checklist`)
- PDI (Pre-Delivery Inspection) status
- Detailing/wash status
- RCA insurance status
- Factură finală status
- Numere provizorii status
- Proces-verbal predare status
- Progress bar showing completion percentage
- `canDeliver` gate: all items must be checked + `is_financially_secured` before status → "livrat"

### e-Transport Tab (EXISTS — preserve from current `#livrare`)
- `EtransportCard` component: status, UIT, upload_id, data, error
- Full e-Transport workflow (required for intra-EU vehicle transport)

### Sale Extras (EXISTS — preserve in Info tab or Financiar)
- `SALE_EXTRAS` checkbox card: CASCO, garanție extinsă, anvelope, etc.
- Stored in `financing_details.sale_extras`

**Existing features to preserve:**
- `is_financially_secured` toggle — overrides payment gate for delivery
- Proces-verbal PDF generation (`useSalePdfGenerator`) — add to Actions dropdown
- Communication logging (`LogCommunicationDialog` + `useCommunicationLogs`) — preserve in Info or add Comunicare to sidebar
- Related Service Orders cross-links (same car)
- Related Test Drives cross-links (same customer+car)
- Related Contracts/Documents cross-links
- `financing_provider` field — carry over to Finanțare tab
- Timeline/milestones (mobile `#timeline` tab → adapt to Activity tab)

**Sidebar badges:**
- Plăți: `count` (nr. payments)
- Documente: `count` (nr. docs)
- Facturi: `count` (nr. invoices)
- Sarcini: `count` (nr. tasks)
- Checklist: `alertCount` (incomplete items)

### DB Changes (Sales)
- `sales.monthly_rate` (numeric, nullable)
- `sales.financing_status` (text, nullable — 'pending' | 'approved' | 'rejected')
- `sales.financing_type` (text, nullable — 'cash' | 'leasing' | 'credit')

### Future Features (Sales — noted, not implemented now)
- Separare leads vs sales status-uri
- Numere provizorii (roșii) cu alertă expirare
- RCA/CASCO tracking pe Info
- Comisioane agent (tab securizat)
- WhatsApp share ofertă
- Auto-fill PDF-uri (factură proformă, contract, proces verbal)
- Vehicle prep status indicator (from Car detail)
- Livrare secțiune colapsabilă în Info (protocol predare-primire)

---

## Module 4: Tasks (`/tasks/:id`)

### Sticky Header
- ← (back arrow)
- **Titlu sarcină**
- Status dropdown: `pending | in_progress | completed | cancelled`
- Primary: **Marchează finalizat** (one-click complete)
- Actions: Editează · Reatribuie · Șterge

### Sidebar
1. **General:** Info, Comentarii, Atașamente, Note, Activitate

### KPI Cards
- **Default:** Zile rămase (countdown, roșu dacă negativ) · Prioritate · Status · Nr. comentarii

### Info Tab
- Descriere sarcină (inline editable with save/cancel — preserve existing UX)
- Task type (`TASK_TYPES` display)
- Prioritate badge
- Termen limită (roșu dacă depășit)
- Assignees (PLURAL — `task_assignees` table, multiple assignees supported, show all with avatars)
- Entitate legată — rich card display:
  - Customer: shows name, CNP/CUI, phone, email, city, lead status
  - Car: shows make/model/year, VIN, stock number, mileage, price, image
  - Simple link for Sale/Service/Test Drive
- Creat de (creator name)
- `completed_at` timestamp (when done)
- Recurrence display (`recurrence_type`, `recurrence_interval`)
- Data creării

### Comentarii Tab (EXISTS — preserve `#comments`)
- `TaskComments` component — full comment thread
- Add comment, reply, edit, delete

### Atașamente Tab (EXISTS — preserve `#attachments`)
- `TaskAttachments` component — file upload/download
- File type validation, size limits

**Existing features to preserve:**
- Role-based permissions (`computeTaskPermissions`) — `canEdit`, `canComplete`, `canDelete`
- Multi-assignee support — spec must NOT use singular "Atribuit la"

### Task Form — Entity Linking
- Field "Entitate legată" (select/search) — permite legare manuală de Sale, Customer, Service, Test Drive etc.

### DB Changes (Tasks)
- Adăugare status `in_progress` în `task_status` enum

---

## Module 5: Contracts (`/contracts/:id`)

**IMPORTANT: Route stays `/documente/:id`** — NOT `/contracts/:id`. There are 15+ existing links across the codebase. No route change.

### Sticky Header
- ← (back arrow)
- **Tip contract — Client** (e.g., "Contract vânzare — Ion Popescu")
- Status dropdown: `draft | generated | trimis | signed | cancelled | reziliat`
- Primary: **Descarcă PDF**
- Actions: Editează · Șterge

### Sidebar
1. **General:** Info, Documente, Note, Activitate

### KPI Cards
- **Default:** Tip contract · Data generare · Data semnare · Valoare contract

### Tabs implemented now (Phase 2):
Info, Documente, Note, Activitate

### Future tabs (Phase 3):
- Clauze (editable contract clauses)
- Finalizare (AML + delivery protocol)
- Plăți
- Facturi

### Info Tab
- Tip contract, client (link), mașină (link), vânzare legată (link)
- Agent, data creării, valabilitate

**Existing features to preserve:**
- PDF preview tab (`#previzualizare`) — iframe with Download + Print buttons → move to Documente tab as inline preview
- Relații tab (`#relatii`) — related documents + sales → preserve as section in Info
- Document sequence workflow (`NEXT_DOCUMENT_MAP`) — "Următorul pas: Generate [NextDocType]" callout
- PDF generation (`usePdfGenerator`) with `canGeneratePdf` check (type-specific)
- Contract snapshot (`useContractSnapshot`) — frozen copy at signing time
- Duplicate document action
- Discount display
- Multiple contract types: oferta, cvcs, cvc_cadru, pvr, ditl_inreg, ditl_scot, test_drive
- `ContractTypeBadge`, `ContractStatusBadge` components

### DB Changes (Contracts)
- Adăugare status `trimis` și `reziliat` în contract_status
- `contracts.aml_check_status` (text, nullable)
- `contracts.digital_signature_status` (text, nullable)
- `contracts.delivery_protocol_signed` (boolean, default false)
- `contracts.delivery_date` (timestamptz, nullable)

### Future Features (Contracts — noted, not implemented now)
- AML prag 10.000€ — semnalare automată tranzacții
- Drept de retragere 14 zile indicator (doar contracte la distanță)
- RAR Auto-Pass upload obligatoriu pentru SH
- Garanție ANPC menționare explicită (min 12 luni SH, 24 luni nou)
- Semnătură electronică calificată via certSIGN/eIDAS API
- TVA marjă vs normal handling
- Co-owner/spouse authority checks
- Proces-verbal predare-primire cu câmpuri complete (km, combustibil, accesorii, chei)

---

## Module 6: Invoices (`/invoices/:id`)

### Sticky Header
- ← (back arrow)
- **Factura #FC-00456**
- Status ANAF dropdown: `draft | xml_generated | sent | accepted | rejected | error`
- Primary: **Descarcă PDF** (safe, frequent action)
- Actions: Generare XML · Trimite e-Factura (with confirmation dialog) · Adaugă Plată · Mark Accepted · Mark Rejected · Stornează · Șterge

### Sidebar
1. **General:** Info, Linii factură, Note, Activitate
2. **Financiar:** Plăți, e-Factura, Documente

### KPI Cards
- **Default:** Total cu TVA · Achitat · Rest de plată · Status SPV

### Info Tab
- Nr. factură, serie, data emiterii
- Data scadenței (roșu dacă depășită)
- Client (link)
- Entitate legată: Vânzare / Comandă Service (clickable link)
- Status stornare: "Stornată de: FC-00789" sau "Stornează: FC-00123"
- Regim TVA (normal / marjă)

### Linii Factură Tab
- Tabel: produse/servicii, cantitate, preț unitar, cota TVA, total per linie
- Subtotaluri per cotă TVA
- Total general cu TVA

### e-Factura Tab
- Status SPV timeline (draft → XML generat → trimis → acceptat/respins)
- Nr. index ANAF (upload_index)
- Data trimitere, data răspuns
- Erori ANAF (mesaj eroare dacă respins)
- Buton retrimite (dacă rejected/error)

**Existing features to preserve:**
- ANAF validation panel (`validateInvoiceForAnaf`) — error/warning lists before XML generation
- "Generare XML" as separate action (intermediate step before "Trimite e-Factura")
- "Descarcă XML salvat" — downloads from Supabase Storage (`xml_storage_path`)
- "Mark as Accepted / Mark as Rejected" manual buttons — for manual ANAF status advancement
- Supplier card (full details: name, CUI, reg.com, address, IBAN, bank, phone, email) — add to Info tab
- `invoice_type` label (standard / avans / storno / proformă) — add to Info tab
- Payment method + payment terms fields — add to Info tab
- Invoice notes (`invoice.notes`) — add to Info tab
- Sale link (`navigate('/sales/:sale_id')`) — already in spec
- "new" mode guard — config message for owners

### Documente Tab
- PDF-uri generate
- XML-uri SPV
- Răspunsuri ANAF
- Audit trail

### DB Changes (Invoices)
- `invoices.storno_invoice_id` (uuid, nullable, FK → invoices.id)

### Security Fixes (to do before production, not now)
- `useInvoice()` — add `.eq('dealership_id', ...)` scoping
- `createInvoiceDataFromSale()` — verify sale belongs to dealership
- Invoice + lines — single DB transaction/RPC

### Future Features (Invoices — noted, not implemented now)
- Warning termen 5 zile lucrătoare SPV
- Factura proformă (ne-fiscală, fără SPV)
- Factura de avans + regularizare
- TVA la marjă (regim special art. 312 Cod Fiscal)
- Audit trail complet SPV (response payload, download state)
- Payment ledger separat (plăți parțiale, split cash/bank)
- Curs valutar metadata pentru facturi non-RON
- Integrare SAF-T / D406
- Factura simplificată B2C

---

## Cross-Module DB Changes

### Tasks entity linking (polymorphic)
- `tasks.linked_entity_type` (text, nullable — 'customer' | 'sale' | 'service' | 'test_drive' | 'contract')
- `tasks.linked_entity_id` (uuid, nullable)
- Note: some tasks already have `customer_id` and `car_id` columns — entity linking is an addition, not replacement

### Invoice → Service link
- `invoices.service_order_id` (uuid, nullable, FK → service_orders.id) — currently missing, needed for "Entitate legată: Comandă Service"

### Storno FK constraint
- `invoices.storno_invoice_id` — add `CHECK (storno_invoice_id <> id)` + `ON DELETE RESTRICT`

## Implementation Strategy

### Phase 1: Shared Components (single terminal)
Create reusable detail page components cloned from CustomerDetailsPage.
Verify by refactoring Customer to use shared components — Customer must remain pixel-perfect.

**Acceptance criteria before Phase 2:**
- Customer detail page uses shared components
- All existing functionality preserved (regression check)
- Mobile Sheet sidebar works
- Hash-based tab navigation works
- KPI cards switch on tab change
- Loading/error/404 states work

### Phase 1a: DB Migrations (single terminal, sequential)
Run ALL database migrations before branching for parallel work:
- New status values (incident, in_progress, trimis, reziliat)
- New columns (service_orders.title, fuel_level_start/end, monthly_rate, etc.)
- New entity linking columns (tasks.linked_entity_type/id, invoices.service_order_id)
- Storno FK constraint
- Test Drive column rename (observații → note) — use expand-migrate-contract approach

### Phase 2: Module Detail Pages (parallel terminals via claude-peers-mcp)
Each terminal on its own git worktree/branch.

### Phase 3: New Tabs (Garanție, Finanțare, Finalizare, etc.)
Implement new features that don't exist today.

### Phase 4: Cleanup
Remove orphaned code, archive old feedback notes, etc.

### Per-module vertical development
Each module follows: spec review → plan → implement → tsc → browser verify → hexa review

---

## Status-uri noi necesare (DB migrations)

| Module | Status nou | Migration |
|--------|-----------|-----------|
| Test Drive | `incident` | ALTER check constraint |
| Tasks | `in_progress` | ALTER enum `task_status` |
| Contracts | `trimis`, `reziliat` | ALTER column (text, not enum) |

## Statuses NOT changed (kept as-is)
- Service: `scheduled, in_service, completed, cancelled` (4)
- Sales: all 14 existing (redesign later — leads vs sales separation)
- Invoices: `draft, xml_generated, sent, accepted, rejected, error` (6 ANAF)

## Romanian Legal References (verified 2026-04-04)

| Law | Status | Key provision |
|-----|--------|---------------|
| OUG 140/2021 | Active (amended by OUG 15/2026) | Warranty: 24mo new, 12mo SH, 15-day repair limit, extend by immobilization days |
| Legea 70/2015 | Active (amended by OUG 115/2023) | Cash limits: B2B max 5.000 lei/zi, **B2C max 1.000 lei/zi** |
| Legea 129/2019 | Active | AML threshold: 10.000€ cash |
| RO e-Factura | Mandatory B2B (2024) + B2C (1 jan 2025) | 5 working days upload to SPV. Fines: 1.000-10.000 lei + 15% B2B |
| RAR Auto-Pass | Mandatory (1 dec 2024) | 42 lei, 60-day validity, required for SH sales |
| OUG 34/2014 | Active | 14-day withdrawal only for distance/off-premises contracts |
| Semnătura electronică | Valid for auto contracts | certSIGN/eIDAS, equivalent to handwritten |

**Important corrections:**
- Cash limit B2C is **1.000 lei/zi** (not 10.000 RON as previously stated)
- Warranty period must be **extended** by the number of immobilization days
- SPV deadline is **5 working days** (not calendar days)
- SPV ZIP with MF digital signature must be stored (not just XML)
- Facturi simplificate are **excluded** from e-Factura obligation
