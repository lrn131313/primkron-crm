# Plan Implementare — Secțiunea Vânzări & Livrări (`/sales`)

> Document consolidat din: research Perplexity + review Gemini + DeepSeek R1 + Codex CLI + decizii Claude Code
> Data: 2026-03-15

---

## 1. Viziune

Secțiunea `/sales` este un **hub post-contract** care preia automat deal-urile câștigate din Pipeline și gestionează tot fluxul de la semnarea contractului până la livrarea mașinii și follow-up post-vânzare.

**Flow complet:**
```
CLIENT NOU → /pipeline (lead-uri active) → CÂȘTIGAT → /sales (vânzări & livrări) → LIVRAT
```

**De ce separat de Pipeline?**
- Pipeline = mindset de persuasiune, Kanban, focus pe closing
- Sales = mindset de fulfillment, list view, focus pe checklist operațional
- Pipeline-ul rămâne curat (nu se acumulează deal-uri câștigate)
- Roluri diferite: Agent (pipeline) vs Admin/Service (sales)

---

## 2. Decizii arhitecturale (post-review)

| Decizie | Motivare |
|---------|----------|
| **Tabel `sales` dedicat** (nu câmpuri extra pe `sales_pipeline`) | Separare clară, schema proprie, nu polueaza pipeline |
| **`sale_payments` tabel separat** (Plan B) | Tracking tranșe, metode plată, chitanțe, refund-uri — scalabil |
| **CHECK constraints** (nu ENUM) | ENUM e greu de alterat; CHECK e flexibil cu `ALTER TABLE` |
| **Un singur `status`** + substatus JSONB | 4 statusuri paralele creează stări contradictorii (DeepSeek + Codex) |
| **Refolosim `activity_log`** (nu `sales_events` nou) | Avem deja activity_log cu entity_type/entity_id — adăugăm `sale` ca entity_type |
| **`sale_id` pe `tasks`** (nu tabel `sales_tasks`) | Modulul tasks e deja complet — adăugăm doar FK |
| **Validare pre-livrare în DB** (trigger/RPC) | Doar UI = bypass-abil; DB enforce = safe (Codex CRITICAL) |
| **UNIQUE constraint pe `pipeline_deal_id`** | Previne duplicate sales pe retry/concurrency (Codex CRITICAL) |
| **Unique active sale per `car_id`** | Previne dubla vânzare (partial unique index) |
| **Optimistic locking** (`version` column) | Agent + Admin + Service editează concurrent (DeepSeek) |
| **Lifecycle timestamps** | `paid_at`, `prep_started_at`, `docs_completed_at`, `delivered_at` — pt KPI/SLA |

---

## 3. Schema DB

### 3.1. Tabela `sales`

```sql
CREATE TABLE sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES dealerships(id),

  -- Legături
  pipeline_deal_id UUID REFERENCES sales_pipeline(id) ON DELETE SET NULL,
  car_id UUID REFERENCES cars(id) ON DELETE SET NULL,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES contracts(id) ON DELETE SET NULL,
  agent_id UUID NOT NULL REFERENCES profiles(id),

  -- Status principal (single source of truth)
  status TEXT NOT NULL DEFAULT 'waiting_payment'
    CHECK (status IN (
      'waiting_payment',  -- Așteptare plată
      'preparation',      -- Pregătire mașină (PDI, detailing)
      'documents',        -- Documente (RCA, înmatriculare, facturare)
      'ready',            -- Gata de livrare
      'delivered',        -- Livrat
      'cancelled'         -- Anulat
    )),

  -- Substatus paralele (JSONB — flexibil, fără stări contradictorii)
  substatus JSONB NOT NULL DEFAULT '{
    "financial": "unpaid",
    "preparation": "not_started",
    "documents": "not_started"
  }'::jsonb,
  -- financial: unpaid | advance_paid | partial | fully_paid | refunded
  -- preparation: not_started | pdi_in_progress | pdi_done | detailing_in_progress | ready
  -- documents: not_started | in_progress | completed

  -- Financiar (sumar — derivat din sale_payments, actualizat via trigger)
  sale_price NUMERIC(12,2) NOT NULL,
  discount_amount NUMERIC(12,2) DEFAULT 0,
  total_paid NUMERIC(12,2) DEFAULT 0,       -- SUM(sale_payments.amount) via trigger
  remaining_amount NUMERIC(12,2),           -- sale_price - discount - total_paid via trigger
  payment_method TEXT CHECK (payment_method IN (
    'cash', 'bank_transfer', 'financing', 'leasing', 'mixed'
  )),

  -- Checklist pre-livrare (booleans — DB-enforced)
  pdi_done BOOLEAN NOT NULL DEFAULT false,
  detailing_done BOOLEAN NOT NULL DEFAULT false,
  rca_issued BOOLEAN NOT NULL DEFAULT false,
  invoice_issued BOOLEAN NOT NULL DEFAULT false,
  plates_done BOOLEAN NOT NULL DEFAULT false,
  handover_signed BOOLEAN NOT NULL DEFAULT false,

  -- Lifecycle timestamps (pt KPI & SLA)
  contract_signed_at TIMESTAMPTZ,
  first_payment_at TIMESTAMPTZ,
  fully_paid_at TIMESTAMPTZ,
  prep_started_at TIMESTAMPTZ,
  prep_completed_at TIMESTAMPTZ,
  docs_started_at TIMESTAMPTZ,
  docs_completed_at TIMESTAMPTZ,
  estimated_delivery_date DATE,
  actual_delivery_date DATE,
  cancelled_at TIMESTAMPTZ,
  cancellation_reason TEXT,

  -- Trade-in
  trade_in_car_id UUID REFERENCES cars(id) ON DELETE SET NULL,
  trade_in_value NUMERIC(12,2),

  -- Tip vânzare & marketing
  sale_type TEXT DEFAULT 'retail' CHECK (sale_type IN (
    'retail', 'fleet', 'trade_in', 'buy_back', 'demo', 'internal'
  )),
  lead_source TEXT,  -- copiat din pipeline la creare
  referred_by_customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,

  -- Livrare
  delivery_type TEXT DEFAULT 'dealership' CHECK (delivery_type IN (
    'dealership', 'home_delivery', 'transport'
  )),
  delivery_address TEXT,
  delivery_notes TEXT,

  -- Multi-branch
  branch_id UUID,  -- FK când avem tabela branches

  -- General
  notes TEXT,
  version INTEGER NOT NULL DEFAULT 1,  -- optimistic locking

  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),

  -- Constraints
  CONSTRAINT unique_active_pipeline_deal
    UNIQUE (pipeline_deal_id),  -- 1 sale per deal
  CONSTRAINT unique_active_car_sale
    EXCLUDE USING btree (car_id WITH =) WHERE (status NOT IN ('delivered', 'cancelled'))
);

-- Indexes
CREATE INDEX idx_sales_dealership ON sales(dealership_id);
CREATE INDEX idx_sales_agent ON sales(agent_id, status, estimated_delivery_date);
CREATE INDEX idx_sales_customer ON sales(customer_id);
CREATE INDEX idx_sales_car ON sales(car_id);
CREATE INDEX idx_sales_status ON sales(dealership_id, status);
CREATE INDEX idx_sales_delivery ON sales(dealership_id, actual_delivery_date DESC);
CREATE INDEX idx_sales_created ON sales(dealership_id, created_at DESC);
```

### 3.2. Tabela `sale_payments`

```sql
CREATE TABLE sale_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES dealerships(id),
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,

  amount NUMERIC(12,2) NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN (
    'cash', 'bank_transfer', 'financing', 'leasing', 'card'
  )),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,

  -- Tip: plată normală sau refund
  type TEXT NOT NULL DEFAULT 'payment' CHECK (type IN ('payment', 'refund')),

  -- Documente asociate
  receipt_number TEXT,
  invoice_number TEXT,
  notes TEXT,

  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_sale_payments_sale ON sale_payments(sale_id, created_at);
CREATE INDEX idx_sale_payments_dealership ON sale_payments(dealership_id);
```

### 3.3. Tabela `sale_extras` (opțional — Faza 6)

```sql
CREATE TABLE sale_extras (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES dealerships(id),

  name TEXT NOT NULL,           -- "Anvelope iarnă", "Folie PPF", "CASCO", "Garanție extinsă"
  price NUMERIC(12,2) NOT NULL, -- preț vândut clientului
  cost NUMERIC(12,2),           -- cost real (pt calcul marjă)

  created_at TIMESTAMPTZ DEFAULT now()
);
```

### 3.4. Modificări pe tabele existente

```sql
-- tasks: adăugăm FK către sales
ALTER TABLE tasks ADD COLUMN related_sale_id UUID REFERENCES sales(id) ON DELETE SET NULL;
CREATE INDEX idx_tasks_sale ON tasks(related_sale_id);

-- cars: noul status flow
-- Statusurile existente + noi:
-- 'available' → 'reserved' (pipeline negociere) → 'sold_pending' (sale creată) → 'delivered' (sale livrată)
-- Dacă sale cancelled → revine la 'available'
```

---

## 4. Triggers & RPC Functions

### 4.1. Trigger: Pipeline → Sale (auto-creare)

```sql
-- Când deal.stage devine 'castigat', creează automat sale
CREATE OR REPLACE FUNCTION fn_pipeline_won_to_sale()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.stage = 'castigat' AND (OLD.stage IS NULL OR OLD.stage != 'castigat') THEN
    INSERT INTO sales (
      dealership_id, pipeline_deal_id, car_id, customer_id, agent_id,
      sale_price, lead_source, contract_signed_at
    ) VALUES (
      NEW.dealership_id, NEW.id, NEW.car_id, NEW.customer_id, NEW.assigned_to,
      COALESCE(NEW.expected_price, 0), NEW.source, now()
    )
    ON CONFLICT (pipeline_deal_id) DO NOTHING;  -- idempotent
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 4.2. Trigger: Sync car status

```sql
-- Când sale se creează/schimbă status → sync cars.status
CREATE OR REPLACE FUNCTION fn_sync_car_status_on_sale()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.car_id IS NOT NULL THEN
    UPDATE cars SET status = 'sold_pending' WHERE id = NEW.car_id;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.status = 'delivered' AND NEW.car_id IS NOT NULL THEN
      UPDATE cars SET status = 'sold', sold_at = now(), sold_to = NEW.customer_id
      WHERE id = NEW.car_id;
    ELSIF NEW.status = 'cancelled' AND NEW.car_id IS NOT NULL THEN
      UPDATE cars SET status = 'available', sold_at = NULL, sold_to = NULL
      WHERE id = NEW.car_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 4.3. Trigger: Rollup payments → sales

```sql
-- Când se adaugă/modifică/șterge payment → recalculează total_paid & remaining
CREATE OR REPLACE FUNCTION fn_rollup_sale_payments()
RETURNS TRIGGER AS $$
DECLARE
  v_sale_id UUID;
  v_total NUMERIC;
BEGIN
  v_sale_id := COALESCE(NEW.sale_id, OLD.sale_id);

  SELECT COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE -amount END), 0)
  INTO v_total
  FROM sale_payments WHERE sale_id = v_sale_id;

  UPDATE sales SET
    total_paid = v_total,
    remaining_amount = sale_price - COALESCE(discount_amount, 0) - v_total,
    first_payment_at = COALESCE(first_payment_at, CASE WHEN v_total > 0 THEN now() END),
    fully_paid_at = CASE WHEN v_total >= (sale_price - COALESCE(discount_amount, 0)) THEN now() ELSE NULL END,
    substatus = jsonb_set(
      substatus, '{financial}',
      CASE
        WHEN v_total <= 0 THEN '"unpaid"'
        WHEN v_total >= (sale_price - COALESCE(discount_amount, 0)) THEN '"fully_paid"'
        ELSE '"partial"'
      END::jsonb
    ),
    updated_at = now()
  WHERE id = v_sale_id;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 4.4. Trigger: Validare pre-livrare (DB-enforced)

```sql
-- NU permite status = 'delivered' dacă checklist incomplet
CREATE OR REPLACE FUNCTION fn_validate_delivery()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'delivered' AND (OLD.status IS NULL OR OLD.status != 'delivered') THEN
    IF NOT NEW.pdi_done THEN RAISE EXCEPTION 'PDI not completed'; END IF;
    IF NOT NEW.detailing_done THEN RAISE EXCEPTION 'Detailing not completed'; END IF;
    IF NOT NEW.rca_issued THEN RAISE EXCEPTION 'RCA not issued'; END IF;
    IF NOT NEW.invoice_issued THEN RAISE EXCEPTION 'Invoice not issued'; END IF;
    IF NOT NEW.handover_signed THEN RAISE EXCEPTION 'Handover not signed'; END IF;
    IF NEW.remaining_amount > 0 THEN RAISE EXCEPTION 'Payment not complete'; END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

---

## 5. RLS Policies

```sql
-- Agents: văd doar vânzările proprii
CREATE POLICY sales_agent_select ON sales FOR SELECT
  USING (agent_id = auth.uid() OR is_admin_or_manager(auth.uid()));

-- Agents: update doar pe ale lor, nu pot schimba agent_id
CREATE POLICY sales_agent_update ON sales FOR UPDATE
  USING (agent_id = auth.uid() OR is_admin_or_manager(auth.uid()));

-- Insert: doar prin trigger (pipeline won) sau admin
CREATE POLICY sales_insert ON sales FOR INSERT
  WITH CHECK (is_admin_or_manager(auth.uid()));

-- sale_payments: admin only (financiar = sensibil)
CREATE POLICY payments_admin ON sale_payments FOR ALL
  USING (is_admin_or_manager(auth.uid()));

-- Viitor multi-branch: adaugă branch_id filtering
```

---

## 6. Integrări cu module existente

| Modul | Integrare | Cum |
|-------|-----------|-----|
| **Pipeline** | Deal câștigat → auto sale | DB trigger `fn_pipeline_won_to_sale` |
| **Cars** | Status sync (available → sold_pending → delivered) | DB trigger `fn_sync_car_status_on_sale` |
| **Contracts** | FK `contract_id` pe sales | Link direct, acces din detail view |
| **Tasks** | Auto-task PDI la creare sale; FK `related_sale_id` | Trigger sau Edge Function |
| **Calendar** | `estimated_delivery_date` → eveniment calendar | Hook useCalendarEvents extins |
| **Activity Log** | Status changes loggate | `entity_type = 'sale'`, refolosim tabel existent |
| **Dashboard** | KPI-uri vânzări (livrate, în așteptare, valoare) | Queries pe `sales` + materialized view (faza 5) |
| **Reports** | Marjă/agent, timp livrare, vânzări/canal | Queries + posibil materialized views |
| **Documents** | Proces verbal predare-primire PDF | Edge Function sau pdfmake (deja în proiect) |

---

## 7. UI — Pagina `/sales`

### 7.1. List View (pagina principală)

**Layout:** Identic cu `/customers` — header, KPI cards, filtre, tabel desktop + card grid mobile.

**KPI Cards (4):**
1. Vânzări luna curentă (nr + valoare)
2. În așteptare livrare (status != delivered/cancelled)
3. Valoare neîncasată (SUM remaining_amount)
4. Timp mediu livrare (contract_signed → delivered)

**Filtre:**
- Search (client, mașină, VIN, nr. stoc)
- Status principal (multi-select)
- Status financiar (multi-select)
- Agent (select)
- Perioadă (date range)
- Metodă plată (select)

**Coloane tabel:**
| # | Coloană | Detalii |
|---|---------|---------|
| 1 | Client | Nume + telefon |
| 2 | Mașină | Make Model Year + Nr. Stoc |
| 3 | VIN | Cu copy button |
| 4 | Agent | Avatar + nume |
| 5 | Status | Badge colorat |
| 6 | Plată | Pill: Neachitat/Avans/Parțial/Integral |
| 7 | Sumă | sale_price formatat |
| 8 | Rest de plată | remaining_amount (roșu dacă > 0) |
| 9 | Data livrare | estimated sau actual |
| 10 | Acțiuni | View, Quick status change |

**Tab-uri:**
- Toate vânzările (admin/management)
- Vânzările mele (filtru automat agent_id = user)
- În așteptare (status != delivered/cancelled)

### 7.2. Detail View (`/sales/:id`)

**Secțiuni:**

1. **Header** — Client, mașină, preț, status principal + substatus badges, agent
2. **Progress bar** — Vizualizare checklist (6 pași, verde = done)
3. **Finanțe** — Preț, discount, total plătit, rest; tabel cu plățile individuale; buton "Adaugă plată"
4. **Pregătire mașină** — Toggle-uri PDI, detailing cu timestamps
5. **Documente** — Toggle-uri RCA, factură, numere; link către /contracts
6. **Livrare** — Data estimată, data reală, tip livrare, adresă, note; buton "Marchează livrat"
7. **Timeline** — Activity log filtrat pe entity_type='sale', entity_id=sale.id
8. **Trade-in** (opțional) — Mașina la schimb, valoare estimată

---

## 8. Faze de implementare

### Faza 1 — Fundament DB (migrații SQL)
- [ ] Creare tabel `sales` cu constraints, indexes
- [ ] Creare tabel `sale_payments` cu rollup trigger
- [ ] Trigger `pipeline_won_to_sale` (idempotent)
- [ ] Trigger `sync_car_status`
- [ ] Trigger `validate_delivery`
- [ ] RLS policies
- [ ] ALTER tasks — adaugă `related_sale_id`
- [ ] Actualizare `cars.status` CHECK (adaugă `sold_pending`)

### Faza 2 — UI Core
- [ ] Hook `useSales` (CRUD + queries)
- [ ] Hook `useSalePayments` (CRUD)
- [ ] Pagina `/sales` — list view cu filtre și tabel
- [ ] Pagina `/sales/:id` — detail view cu toate secțiunile
- [ ] Sidebar link "Vânzări" cu icon
- [ ] KPI cards pe list view

### Faza 3 — Finance & Validare
- [ ] UI plăți — tabel plăți + formular "Adaugă plată"
- [ ] Validare pre-livrare vizuală (checklist cu status)
- [ ] Buton "Marchează livrat" cu validare DB
- [ ] Refund handling

### Faza 4 — Cross-module
- [ ] Auto-task PDI la creare sale
- [ ] Calendar integration (delivery date → event)
- [ ] Activity log entries la status change
- [ ] Pipeline UI: indiciu vizual că deal-ul a generat sale

### Faza 5 — Analytics & Dashboard
- [ ] KPI-uri avansate (marjă/agent, timp mediu livrare, rata anulare)
- [ ] Dashboard widget "Vânzări recente" actualizat
- [ ] Reports integration
- [ ] Materialized views dacă performance o cere

### Faza 6 — Nice-to-have
- [ ] Trade-in tracking complet
- [ ] Sale extras (anvelope, CASCO, garanție)
- [ ] Referral tracking
- [ ] PDF Proces Verbal Predare-Primire
- [ ] Post-sale campaigns (export CSV → email tool)
- [ ] Multi-branch filtering
- [ ] SLA monitoring & alerts

---

## 9. Riscuri & mitigare

| Risc | Impact | Mitigare |
|------|--------|----------|
| Stări contradictorii status/checklist | Date corupte | Trigger DB validare + JSONB substatus derivat |
| Dubla vânzare aceeași mașină | Pierdere client | EXCLUDE constraint pe car_id |
| Duplicate sale per deal | Date incorecte | UNIQUE pe pipeline_deal_id + ON CONFLICT DO NOTHING |
| Concurrent updates (agent + admin) | Lost updates | Optimistic locking cu `version` column |
| Performance KPI queries | UI lent | Indexes + materialized views (faza 5) |
| Bypass validare pre-livrare | Livrare incompletă | Enforce în DB trigger, nu doar UI |

---

## 10. SLA-uri interne (configurabile ulterior)

| Metric | Target |
|--------|--------|
| Contract semnat → Livrare (mașini pe stoc) | 7 zile |
| Avans plătit → Plată integrală | 3 zile |
| Documente începute → Finalizate | 5 zile |
| Status "Gata de livrare" → Livrat efectiv | 2 zile |

---

*Document generat pe baza research-ului Perplexity, cu corecții și decizii luate după review triple (Gemini + DeepSeek R1 + Codex CLI). Schema și trigger-urile vor fi rafinate la momentul implementării efective a fiecărei faze.*
