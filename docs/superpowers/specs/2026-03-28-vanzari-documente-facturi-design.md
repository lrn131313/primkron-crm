# Design Spec: Vânzări · Documente · Facturi — Customer Detail Tabs

**Date:** 2026-03-28
**Status:** Draft
**Scope:** Redesign conceptual + vizual al tab-urilor Vânzări, Documente, Facturi pe pagina de client + sidebar regrouping + KPI-uri contextuale + automatizări + lead status decoupling

---

## 1. Arhitectură

### 1.1 Entități principale

```
Deal (Vânzare) ──→ Contract (Document juridic) ──→ Factură (Document fiscal)
     │                    │                              │
     └── customer_id      └── deal_id                    └── deal_id / contract_id
     └── car_id           └── customer_id                └── customer_id
     └── agent_id         └── car_id                     └── e-Factura ANAF
```

- **Deal** = pipeline de vânzare cu 8 etape. Un client poate avea N deal-uri simultane.
- **Contract** = document juridic generat din deal (sau standalone). Immutable after signing.
- **Factură** = document fiscal. Auto-generat ca draft din deal. e-Factura ANAF obligatorie (B2B + B2C din 2025).

### 1.2 Lead Status vs Deal Stage — decuplate

**Lead Status** (pe Customer — lifetime, forward-only):

| Status | Semnificație | Cum se setează |
|--------|-------------|----------------|
| `nou` | Tocmai adăugat, niciun contact | Default la creare customer |
| `contactat` | Cel puțin o comunicare cu răspuns | Auto: prima comunicare logată (doar dacă status = `nou`) |
| `interesat` | Are cel puțin un deal activ | Auto: la creare deal (doar dacă status < `interesat`) |
| `client` | A cumpărat cel puțin o mașină | **Derivat**: `deals.where(stage='livrat').count() >= 1` |
| `client_fidel` | A cumpărat 2+ mașini | **Derivat**: `deals.where(stage='livrat').count() >= 2` |

**Reguli:**
- Forward-only — nu merge niciodată înapoi
- `client` și `client_fidel` sunt **derivate** din deals livrate, nu stocate manual
- **"Pierdut" NU există ca lead status** — doar deal-urile pot fi pierdute, nu clientul
- Comunicare logată când status > `nou` → fără schimbare
- Deal creat când status = `client` sau `client_fidel` → fără schimbare
- Admin override permis cu audit trail + motiv obligatoriu

**Deal Stage** (pe Sale — per deal, bidirectional cu validare):

| Stage | Probabilitate | Descriere |
|-------|--------------|-----------|
| `prospect` | 10% | Primul contact, interes vag |
| `calificat` | 25% | Buget confirmat, vehicul identificat |
| `oferta` | 50% | Ofertă de preț trimisă |
| `negociere` | 75% | Preț în discuție activă |
| `castigat` | 90% | Client decis, avans/contract în curs |
| `pregatire_livrare` | 95% | PDI, documente, înmatriculare |
| `livrat` | 100% | Cheile predate, deal complet |
| `pierdut` | 0% | Deal nefinalizat (motiv obligatoriu) |

**Sub-statusuri existente** (pe `castigat` / `pregatire_livrare`):
- Financial: `unpaid` / `partial` / `fully_paid`
- Checklist: `pdi_done`, `detailing_done`, `rca_issued`, `invoice_issued`, `plates_done`, `handover_signed`

**Motiv Pierdut** (obligatoriu, structurat):

| Cod | Label |
|-----|-------|
| `pret` | Preț prea mare |
| `finantare_refuzata` | Finanțare refuzată |
| `concurenta` | A ales concurența |
| `amanat` | A amânat achiziția |
| `indisponibil` | Vehicul indisponibil |
| `alt_motiv` | Alt motiv (text liber obligatoriu) |

### 1.3 Deal Stage History

Tabelă nouă `deal_stage_history`:

```sql
id, deal_id, stage, entered_at, exited_at, changed_by, note
```

- Se populează automat la fiecare tranziție de stage
- Permite: timp mediu per etapă, bottleneck detection, agent performance
- `changed_by` = FK la profiles (cine a mutat deal-ul)

---

## 2. Tab: Vânzări

### 2.1 UI Structure

```
KPI-uri globale (înlocuite când tab Vânzări e activ):
┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
│Pipeline  │ │Deal-uri  │ │Câștigate │ │Conversie │
│€24.500   │ │active: 1 │ │1         │ │50%       │
└──────────┘ └──────────┘ └──────────┘ └──────────┘

┌─────────────────────────────────────────────────────────────┐
│ Gradient card (rounded-xl border bg-gradient-to-b)          │
│                                                             │
│ 📈 Vânzări [3]                              [+ Deal nou]   │
│                                                             │
│ ┌─ Dacia Duster 2025 ── VIN: UU1H... ── Mihai P. ────────┐│
│ │ [Negociere] [Neachitat]                    €24.500    → ││
│ └─────────────────────────────────────────────────────────┘│
│ ┌─ BMW X3 2024 ── VIN: WBAU... ── Ana R. ── Livrat: 15ian┐│
│ │ [Livrat] [Integral]                        €23.000    → ││
│ └─────────────────────────────────────────────────────────┘│
│ ┌─ Toyota Corolla 2024 ── Motiv: preț ── Mihai P. ───────┐│  ← opacity redusă
│ │ [Pierdut]                                               ││
│ └─────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Comportament

- **"+ Deal nou"** → navighează la `/sales/new?customerId={id}`
- **Click pe deal** → navighează la `/sales/{deal.id}`
- **KPI-uri**: înlocuiesc cele 4 globale când tab-ul e activ
  - Pipeline activ (€) — click: filtrează doar active
  - Deal-uri active — click: filtrează active
  - Câștigate — click: filtrează câștigate + livrate
  - Rata conversie (%) — fără acțiune
- **Deal-uri pierdute**: opacity redusă (0.6), dar text lizibil
- **Fiecare entry**: marcă+model+an, VIN trunchiat, agent, stage badge (color-coded), financial badge, preț

### 2.3 Date afișate per deal

| Câmp | Sursa |
|------|-------|
| Mașină (marcă, model, an) | `cars` via `car_id` |
| VIN (trunchiat) | `cars.vin` |
| Agent responsabil | `profiles` via `assigned_agent_id` |
| Stage badge | `sales.status` → mapare la noul pipeline |
| Financial badge | Calculat: `unpaid` / `partial` / `fully_paid` |
| Preț | `sales.sale_price` |
| Data livrare (dacă livrat) | `sales.actual_delivery_date` |
| Motiv pierdut (dacă pierdut) | `sales.lost_reason` |

---

## 3. Tab: Documente

### 3.1 UI Structure

```
┌─────────────────────────────────────────────────────────────┐
│ Gradient card                                               │
│                                                             │
│ 📄 Documente [5]                        [+ Adaugă document] │
│                                                             │
│ ── VÂNZARE #127 — Dacia Duster 2025 ──────────── [▼]       │  ← colapsabil
│   📝 Contract V-C #CVC-2025-089        [Semnat]  👁 ⬇      │
│   📝 Proces-Verbal Predare-Primire     [Draft]   ✏️ 👁     │
│                                                             │
│ ── VÂNZARE #098 — BMW X3 2024 ────────────────── [▼]       │
│   📝 Contract V-C #CVC-2024-045        [Semnat]  👁 ⬇      │
│                                                             │
│ ── ALTE DOCUMENTE ────────────────────────────── [▼]        │
│   📎 Copie CI — Ion Popescu.pdf    12 mar 2025   ⬇ 🗑      │
│   📎 Extras CUI firma.xlsx         10 mar 2025   ⬇ 🗑      │
│   ┌─────────────────────────────────────────────┐          │
│   │  Trage fișiere aici sau click pentru upload  │          │
│   │  PDF, DOCX, XLSX, JPG, PNG (max 25MB)       │          │
│   └─────────────────────────────────────────────┘          │
└─────────────────────────────────────────────────────────────┘
```

### 3.2 Comportament

- **"+ Adaugă document"** → navighează la `/documente/generator?customerId={id}`
- **Upload zone** (drag & drop + click) → upload direct în "Alte documente"
  - Tipuri acceptate: PDF, DOCX, DOC, ODT, TXT, XLSX, XLS, CSV, JPG, PNG, WEBP, HEIC, TIFF, BMP
  - Limită: 25MB per fișier
- **Grupare**: per vânzare (header cu nr deal + mașină) + "Alte documente"
- **Grupuri colapsabile**: click pe header toggle expand/collapse
- **Acțiuni per document** (hover): view (👁), download (⬇), edit (✏️), delete (🗑)
- **Generare PDF**: buton pe documente cu template disponibil (cvcs, cvc_cadru, oferta, pvr)
- **KPI-uri**: default (nu înlocuiește cele globale — documentele nu au KPI specific)
- **Empty state cu grupuri goale**: "Documentele legate de vânzări vor apărea automat aici."

### 3.3 Document versioning

- Câmp `version` pe contracte (1, 2, 3...)
- Link `previous_version_id` → FK la versiunea anterioară
- La generare nouă versiune: versiunea veche devine `superseded`, noua devine `draft`
- Istoric versiuni vizibil pe document detail page

### 3.4 Fișiere uploadate (customer_documents)

Tabelă nouă `customer_documents` (pentru fișiere externe, non-contract):

```sql
id, customer_id, deal_id (nullable), file_name, file_url, file_type, file_size,
uploaded_by, created_at, deleted_at (soft delete)
```

---

## 4. Tab: Facturi

### 4.1 UI Structure

```
KPI-uri globale (înlocuite când tab Facturi e activ):
┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
│Total     │ │Plătit    │ │Restant   │ │ANAF      │
│€47.500   │ │€28.000   │ │€19.500   │ │pending: 1│
└──────────┘ └──────────┘ └──────────┘ └──────────┘

┌─────────────────────────────────────────────────────────────┐
│ Gradient card                                               │
│                                                             │
│ 🧾 Facturi [4]                          [+ Emite factură]  │
│                                                             │
│ ┌─ PRM-2025-0047 ── Factură finală ── Dacia Duster ───────┐│
│ │ Vânzare #127 · 28 mar 2025  [Draft]           €24.500 → ││
│ └─────────────────────────────────────────────────────────┘│
│ ┌─ PRM-2025-0032 ── Factură avans ── Dacia Duster ────────┐│
│ │ Vânzare #127 · 20 mar 2025  [Plătită] [ANAF ✓]  €5.000→ ││
│ └─────────────────────────────────────────────────────────┘│
│ ┌─ PRM-2024-0189 ── Factură finală ── BMW X3 ─────────────┐│
│ │ Vânzare #098 · 15 ian 2025  [Plătită] [ANAF ✓] €23.000→ ││
│ └─────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────┘
```

### 4.2 Comportament

- **"+ Emite factură"** → navighează la pagina de creare factură cu `customerId` pre-selectat
- **Click pe factură** → navighează la `/facturi/{id}`
- **KPI-uri**: înlocuiesc cele globale
  - Total facturat — click: arată tot
  - Plătit — click: filtrează plătite
  - Restant (roșu dacă > 0) — click: filtrează neplătite/parțial
  - ANAF pending — click: filtrează draft/trimis
- **Per factură**: număr (monospace), tip, mașină, link vânzare ("Vânzare #127"), dată, status plată badge, status ANAF badge, sumă bold

### 4.3 Invoice Series (cerință fiscală)

- Tabelă `invoice_series`: `dealership_id, prefix, current_number, declared_at`
- Numerotare secvențială, gap-free, atomică (PostgreSQL sequence sau `SELECT FOR UPDATE`)
- Numărul se atribuie doar la **emitere** (finalizare), nu la creare draft
- Draft-urile au `invoice_number = NULL` până la emitere

### 4.4 Credit Notes (Storno)

- Tip factură: `storno` (referencing `original_invoice_id`)
- Sume negative
- Se generează manual (contabilul decide)
- Apare în lista de facturi cu badge distinct roșu

### 4.5 Auto-generare facturi din deal

| Trigger | Factură generată | Tip |
|---------|-----------------|-----|
| Deal → Câștigat | Factură proformă draft | `proforma` |
| Avans plătit | Factură avans draft | `advance` |
| Deal → Livrat | Factură finală draft | `standard` |

- Auto-generare **idempotentă**: key = `(deal_id, stage, invoice_type)`. Nu creează duplicate.
- Toate sunt DRAFT — contabilul revizuiește și finalizează
- La finalizare: se atribuie număr din serie, se trimite la ANAF

---

## 5. Automatizări

### 5.1 Reguli (toate pe backend — DB triggers / Edge Functions)

| # | Trigger | Condiție | Acțiuni |
|---|---------|----------|---------|
| 1 | Log comunicare | Lead status = `nou` | Lead → `contactat` |
| 2 | Log comunicare | Lead status > `nou` | Fără schimbare lead |
| 3 | Creare deal | Lead status < `interesat` | Lead → `interesat` |
| 4 | Creare deal | Lead status >= `interesat` | Fără schimbare lead |
| 5 | Deal → `castigat` | — | Mașină → `reserved` · Contract V-C draft · Factură proformă draft |
| 6 | Deal regresează de la `castigat` | — | Mașină → `available` (dacă nu are alt deal activ) · Draft-uri → anulate |
| 7 | Avans plătit (sale_payments) | — | Factură avans draft · Task owner: "Transmite la contabilitate" |
| 8 | Deal → `livrat` | — | Factură finală draft · PV Predare-Primire draft · Mașină → `sold` · Task: "Follow-up 3 zile" · (Lead status `client`/`client_fidel` se derivează automat din count deals livrate) |
| 10 | Deal → `pierdut` | Motiv obligatoriu | Mașină → `available` · Draft-uri nefinalizate → anulate |

### 5.2 Validări pe tranziție stage

| Tranziție | Validare |
|-----------|----------|
| Orice → `castigat` | Mașina trebuie să fie `available` sau deja `reserved` de acest deal |
| Orice → `livrat` | Cel puțin un contract semnat + factură emisă |
| Orice → `pierdut` | Motiv obligatoriu (enum + text liber dacă `alt_motiv`) |
| Backward (stage mai mic) | Doar owner/manager — agent nu poate regresa deal |

### 5.3 Idempotență

- Auto-generare documents: key = `(deal_id, trigger_stage, document_type)`
- Dacă există deja un document cu aceeași cheie → nu creează alt draft
- Dacă deal-ul bounce-uiește (Câștigat → Negociere → Câștigat): se verifică dacă draft-ul anterior e încă valid. Dacă da, se reactivează. Dacă nu (date schimbate), se creează versiune nouă.

### 5.4 Contabil (fără acces CRM)

- **Acum**: Task către owner/manager dealership: "Transmite factura #X la contabilitate"
- **Viitor (V2)**: Email automat la `contabilitate@dealer.ro` cu PDF summary
- **Viitor (V3)**: Webhook SmartBill / Saga / FGO

---

## 6. Sidebar — Regrupare

### 6.1 Structura (4 secțiuni colapsabile)

```
── GENERAL ──────────────────
   📋 Info
   📝 Note
   📊 Activitate

── VÂNZĂRI ──────────────────
   📈 Vânzări
   📄 Documente
   🧾 Facturi

── INTERACȚIUNI ─────────────
   💬 Comunicare
   ✅ Sarcini
   🚗 Test Drive

── INVENTAR ─────────────────
   🚘 Mașini
   🔒 Rezervări
```

### 6.2 Collapse state

- Persistat în `localStorage` per user
- Default: toate expandate
- Service tab scos (nu e legat de client)

### 6.3 Tab notification badges (Faza 2)

- Badge roșu pe tab icon: "3 documente nesemnate", "1 factură restantă"
- Calculat din datele existente, nu queries extra
- Vizibil chiar și cu secțiunea colapsată

---

## 7. KPI-uri Contextuale

### 7.1 Component: `CustomerDetailKPIs.tsx`

```typescript
const TAB_KPI_CONFIGS: Record<string, KpiCardConfig[]> = {
  default: [
    { label: 'Ultimul Contact', icon: Phone, compute: daysSinceContact, onClick: () => changeTab('communication') },
    { label: 'Sarcini Deschise', icon: ClipboardList, compute: openTasksCount, onClick: () => changeTab('tasks') },
    { label: 'Deal-uri Active', icon: TrendingUp, compute: activeDealsCount, onClick: () => changeTab('sales') },
    { label: 'Restant', icon: CreditCard, compute: totalUnpaid, onClick: () => changeTab('facturi') },
  ],
  sales: [
    { label: 'Pipeline activ', compute: pipelineValue, onClick: () => filterSales('active') },
    { label: 'Deal-uri active', compute: activeDealsCount, onClick: () => filterSales('active') },
    { label: 'Câștigate', compute: wonDealsCount, onClick: () => filterSales('won') },
    { label: 'Conversie', compute: conversionRate },
  ],
  tasks: [
    { label: 'Deschise', compute: openCount, onClick: () => filterTasks('open') },
    { label: 'În progres', compute: inProgressCount, onClick: () => filterTasks('in_progress') },
    { label: 'Finalizate', compute: completedCount, onClick: () => filterTasks('completed') },
    { label: 'Expirate', compute: overdueCount, onClick: () => filterTasks('overdue') },
  ],
  facturi: [
    { label: 'Total facturat', compute: totalInvoiced },
    { label: 'Plătit', compute: totalPaid, onClick: () => filterInvoices('paid') },
    { label: 'Restant', compute: totalOutstanding, onClick: () => filterInvoices('unpaid') },
    { label: 'ANAF pending', compute: anafPending, onClick: () => filterInvoices('anaf_pending') },
  ],
};

// Render: const kpis = TAB_KPI_CONFIGS[activeTab] ?? TAB_KPI_CONFIGS.default;
```

### 7.2 KPI default — ajustare

| Actual | Nou |
|--------|-----|
| Rezervări Active | **Deal-uri Active** — mai relevant |

---

## 8. Faze de implementare

### Faza 1 — Core (sprint actual)

- [ ] Tab Vânzări: gradient card, KPI contextuale, lista deal-uri, link la /sales/new
- [ ] Tab Documente: gradient card, grupare per deal, "Alte documente" cu upload
- [ ] Tab Facturi: gradient card, KPI contextuale, lista facturi cu ANAF status
- [ ] CustomerDetailKPIs.tsx — component declarativ cu Record config
- [ ] Sidebar regrouping — 4 secțiuni colapsabile cu localStorage persistence
- [ ] Lead status forward-only automation (reguli #1-4)
- [ ] Deal stage: adăugare `prospect`, `calificat`, `oferta`, `negociere` înainte de statusurile existente
- [ ] Motiv pierdut obligatoriu (enum + text liber)
- [ ] Mașină → `reserved` la Câștigat, → `available` la regresare/pierdut, → `sold` la Livrat

### Faza 2 — Should Add

- [ ] `deal_stage_history` table + populare automată
- [ ] Deal probability % per stage (config, nu hardcoded)
- [ ] Invoice numbering series (atomic, gap-free)
- [ ] Credit notes (storno) — tip factură + sume negative
- [ ] Document versioning (`version`, `previous_version_id`)
- [ ] Admin override lead status / deal stage cu audit trail
- [ ] Tab notification badges pe sidebar
- [ ] Auto-generare draft-uri pe backend (DB triggers / Edge Functions) — reguli #5-10
- [ ] Idempotență auto-generare: key = `(deal_id, stage, document_type)`
- [ ] `customer_documents` table pentru fișiere uploadate

### Faza 3 — V2 (Deferred)

- [ ] Ofertă ca entitate separată (cu versiuni, valid_until)
- [ ] Trade-in UI complet (evaluare, contract preluare, inventar SH)
- [ ] Deal items/lines (accesorii, opțiuni, echipamente)
- [ ] Pipeline configurabil per dealership (din Settings)
- [ ] Competitor tracking pe deal
- [ ] GDPR data retention automation
- [ ] Materialized views pentru KPI-uri (performance)
- [ ] Email automat la contabilitate (SmartBill/Saga webhook)
- [ ] Customer satisfaction score (NPS post-livrare)
- [ ] Deal expected close date + forecasting
- [ ] Automation toggle per dealership (din Settings)

---

## 9. Design System Compliance

### 9.1 Pattern-uri vizuale (consistente cu Info/Note/Sarcini/Comunicare)

| Element | Specificație |
|---------|-------------|
| Card wrapper | `rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5` |
| Header | Icon (text-primary) + titlu (font-semibold) + counter badge + action button |
| Counter badge | `min-w-[18px] h-[18px] rounded-full bg-primary text-primary-foreground text-[11px]` |
| Action button | `size="xs"` cu Plus icon |
| Entry card | `border-border/60`, hover state, click navigare |
| Badge-uri | shadcn Badge cu variant-uri color-coded per status |
| Spacing | Vertical `space-y-5` (20px), horizontal `gap-3` (12px) |
| Dialog width | `max-w-lg` (512px) — unde e cazul |
| Border radius | `rounded-md` (6px) peste tot |

### 9.2 Empty states

| Tab | Mesaj |
|-----|-------|
| Vânzări | "Niciun deal pentru acest client. Creează primul deal." |
| Documente | "Niciun document. Documentele legate de vânzări vor apărea automat aici." |
| Facturi | "Nicio factură pentru acest client." |

---

## 10. Mapping DB existent → Design nou

### 10.1 Sales status migration

| Status existent | Mapare nouă |
|----------------|-------------|
| `waiting_payment` | `castigat` (substatus: financial = unpaid) |
| `preparation` | `pregatire_livrare` (substatus: prep in progress) |
| `documents` | `pregatire_livrare` (substatus: docs in progress) |
| `ready` | `pregatire_livrare` (substatus: ready) |
| `delivered` | `livrat` |
| `cancelled` | `pierdut` |

### 10.2 Noi stagii (adăugate)

| Stage | DB value | Nou |
|-------|----------|-----|
| Prospect | `prospect` | Da |
| Calificat | `calificat` | Da |
| Ofertă | `oferta` | Da |
| Negociere | `negociere` | Da |

### 10.3 Tabele noi

| Tabel | Scop |
|-------|------|
| `deal_stage_history` | Audit trail tranziții stage |
| `customer_documents` | Fișiere uploadate (non-contract) |
| `invoice_series` | Serii numerotare facturi per dealership |

---

## 11. Reviewer Consensus

Design validat de 6 revieweri (Gemini, DeepSeek R1, Codex, Qwen 3.5, Perplexity, Senior CRM Architect). Principalele ajustări incorporate:

- "Pierdut" scos din lead status (Senior Architect)
- "Client"/"Client fidel" derivate, nu stocate (Codex, Qwen)
- Car → "Rezervat" la Câștigat, nu "Vândut" (Senior Architect)
- Automatizări pe backend, nu frontend (Gemini, toți)
- Auto-generare idempotentă (Codex)
- Motiv pierdut structurat (Codex, Senior Architect)
- deal_stage_history table (Senior Architect, DeepSeek)
- Invoice series atomic (Senior Architect, DeepSeek)
- Credit notes/storno (Senior Architect)
- Document versioning (Senior Architect, Qwen)
- e-Factura obligatorie B2B + B2C din 2025 (Perplexity — confirmat)
