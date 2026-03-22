# Database Schema — Primkron CRM (Dealership Companion)

> Auto-generated from 137 Supabase migrations. Last updated: 2026-03-16.

---

## ENUM Types

```sql
app_role: 'saas_admin' | 'owner' | 'agent' | 'mechanic'
subscription_plan_type: 'basic' | 'premium' | 'enterprise'
invoice_status: 'draft' | 'pending' | 'paid' | 'failed' | 'refunded' | 'void'
notification_type:
  'approval_required' | 'approval_granted' | 'approval_rejected'
  | 'subscription_expiring' | 'subscription_expired'
  | 'payment_failed' | 'payment_received'
  | 'new_dealer_signup'
  | 'task_assigned' | 'task_overdue'
  | 'system'
  | 'itp_expiring' | 'rca_expiring'
  | 'new_lead' | 'service_completed'
  | 'test_drive_scheduled'
```

---

## Tables Overview

| Table | Purpose | Row-level Security |
|-------|---------|-------------------|
| **Core — CRM** | | |
| `user_roles` | User ↔ role mapping | Per user + admin |
| `dealerships` | Tenant companies | Per dealership |
| `profiles` | User profiles | Authenticated (open SELECT) |
| `branches` | Multi-location support | Per dealership |
| `cars` | Vehicle inventory | Per dealership |
| `car_images` | Vehicle photos | Per dealership |
| `car_notes` | Notes on vehicles | Per dealership |
| `car_reservations` | Active car reservations | Per dealership (via car join) |
| `customers` | Client database | Per dealership |
| `customer_notes` | Notes on clients | Per dealership |
| **Sales Module** | | |
| `sales` | Post-contract sale tracking | Per dealership (agent sees own) |
| `sale_payments` | Payment tranches per sale | Per dealership (admin CRUD, agent read) |
| **Pipeline & Deals** | | |
| `sales_pipeline` | Active deals/leads | Per dealership |
| `deal_notes` | Notes on deals | Per dealership |
| **Contracts & Documents** | | |
| `contracts` | Contracts & documents | Per dealership |
| `contract_attachments` | Contract file uploads | Per dealership |
| **Test Drives** | | |
| `test_drives` | Standalone test drives | Per dealership |
| `test_drive_notes` | Notes on test drives | Per dealership |
| **Tasks** | | |
| `tasks` | Task management | Per dealership |
| `task_comments` | Task discussions | Per dealership |
| `task_attachments` | Task file uploads | Per dealership |
| `task_history` | Task change audit trail | Per dealership |
| `task_templates` | Reusable task templates | Per dealership |
| `task_dependencies` | Task prerequisite links | Per dealership |
| **Service** | | |
| `service_orders` | Service/repair orders | Per dealership |
| `service_items` | Labor line items | Via service_order |
| `service_parts` | Parts line items | Via service_order |
| `service_notes` | Service order notes | Per dealership |
| `service_photos` | Before/after photos | Per dealership |
| **Communication** | | |
| `communication_logs` | Customer interaction tracking | Per dealership |
| **Automation** | | |
| `automation_rules` | Task automation config | Per dealership (admin manage) |
| **Invoicing / e-Factura** | | |
| `invoices` | Sales invoices + ANAF e-Factura | Per dealership |
| `invoice_lines` | Invoice line items | Via invoice |
| `received_invoices` | SPV inbox — invoices received from suppliers | Per dealership |
| **Audit & System** | | |
| `activity_log` | Audit trail (immutable) | Per dealership (no UPDATE/DELETE) |
| `notifications` | User notifications | Per user |
| `admin_audit_log` | SaaS admin actions (immutable) | Admin only |
| `system_settings` | Platform configuration | Read: all; Write: admin |
| **Settings & Config** | | |
| `dealership_settings` | Logo, templates, signature, SPV/ANAF | Per dealership |
| `onboarding_progress` | Setup wizard progress | Per dealership |
| `document_series` | Auto-numbering config | Per dealership |
| **SaaS Billing** | | |
| `subscription_plans` | SaaS plan definitions | Public read |
| `subscriptions` | Active subscriptions | Per dealership |
| **Lookup / Cache** | | |
| `onrc_companies` | Romanian companies lookup (~2M) | Service role only |
| `cui_cache` | ANAF API cache | Service role only |

---

## Core Tables — Full Schema

### `dealerships`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| company_name | TEXT | NOT NULL | CHECK length > 0 |
| cui | TEXT | NOT NULL, UNIQUE | CHECK length > 0 |
| reg_commerce | TEXT | | |
| email | TEXT | NOT NULL | CHECK email format |
| phone | TEXT | | CHECK phone format |
| address | TEXT | | |
| city | TEXT | | |
| county | TEXT | | |
| country | TEXT | 'Romania' | |
| postal_code | TEXT | | |
| iban | TEXT | | |
| bank_name | TEXT | | |
| bank_branch | TEXT | | |
| vat_payer | BOOLEAN | false | |
| subscription_status | TEXT | 'trial' | CHECK IN ('trial','active','suspended','cancelled') |
| subscription_plan | TEXT | 'basic' | CHECK IN ('basic','premium','enterprise') |
| subscription_start_date | TIMESTAMPTZ | | |
| subscription_end_date | TIMESTAMPTZ | | |
| pending_settings_change | JSONB | | |
| settings_change_requested_at | TIMESTAMPTZ | | |
| settings_approval_status | approval_status | 'approved' | |
| created_at | TIMESTAMPTZ | NOW() | |
| updated_at | TIMESTAMPTZ | NOW() | |
| deleted_at | TIMESTAMPTZ | | soft delete |

**Triggers:** auto-update `updated_at`, auto-create `dealership_settings` + `onboarding_progress` + `document_series`, notify admins on new signup / settings change, cleanup storage on delete.

---

### `profiles`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | | PK, FK → auth.users(id) CASCADE |
| dealership_id | UUID | | FK → dealerships(id) CASCADE; NULL for saas_admin |
| email | TEXT | NOT NULL, UNIQUE | |
| full_name | TEXT | NOT NULL | auto-synced from first/last |
| first_name | TEXT | | |
| last_name | TEXT | | |
| phone | TEXT | | |
| avatar_url | TEXT | | |
| position | TEXT | | |
| is_active | BOOLEAN | true | |
| last_login | TIMESTAMPTZ | | |
| default_branch_id | UUID | | FK → branches(id); agent's default branch |
| created_by | UUID | | FK → profiles(id) SET NULL |
| created_at | TIMESTAMPTZ | NOW() | |
| updated_at | TIMESTAMPTZ | NOW() | |

**RLS:** SELECT open to all authenticated (prevents recursion). INSERT/UPDATE/DELETE restricted to self or owner/admin.

---

### `branches`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships(id) |
| name | TEXT | NOT NULL | |
| code | TEXT | | |
| address | TEXT | | |
| city | TEXT | | |
| county | TEXT | | |
| phone | TEXT | | |
| email | TEXT | | |
| is_active | BOOLEAN | true | |
| created_at | TIMESTAMPTZ | NOW() | |
| updated_at | TIMESTAMPTZ | NOW() | |

**Indexes:** idx_branches_dealership (dealership_id)
**RLS:** SELECT = dealership members. INSERT/UPDATE/DELETE = admin/owner only (`can_manage_users()`).
**Triggers:** auto-update `updated_at`.

---

### `cars`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
| branch_id | UUID | | FK → branches(id), nullable |
| vin | TEXT | NOT NULL | UNIQUE per dealership (WHERE deleted_at IS NULL) |
| stock_number | TEXT | NOT NULL | UNIQUE per dealership (WHERE deleted_at IS NULL) |
| year | INTEGER | NOT NULL | |
| make | TEXT | NOT NULL | |
| model | TEXT | NOT NULL | |
| trim | TEXT | | |
| body_type | TEXT | | |
| engine | TEXT | | |
| horsepower | INTEGER | | |
| fuel_type | TEXT | | |
| transmission | TEXT | | |
| drivetrain | TEXT | | |
| fuel_economy | TEXT | | |
| vehicle_condition | TEXT | NOT NULL | CHECK IN ('new','used') |
| mileage | INTEGER | | |
| color_exterior | TEXT | | |
| color_interior | TEXT | | |
| country_of_origin | TEXT | | |
| registered_in_romania | BOOLEAN | false | |
| purchaser | TEXT | | |
| supplier | TEXT | | |
| invoice_number | TEXT | | |
| invoice_date | DATE | | |
| price_eur | DECIMAL(10,2) | | |
| exchange_rate | DECIMAL(6,4) | | |
| price_ron | DECIMAL(10,2) | | auto-calc trigger |
| vat_deductible | BOOLEAN | false | |
| tva_la_marja | BOOLEAN | false | |
| **Cost columns:** | | | |
| cost_transport | DECIMAL(10,2) | 0 | |
| cost_detailing | DECIMAL(10,2) | 0 | |
| cost_tires | DECIMAL(10,2) | 0 | |
| cost_maintenance | DECIMAL(10,2) | 0 | |
| cost_reconditioning | DECIMAL(10,2) | 0 | |
| cost_other | DECIMAL(10,2) | 0 | |
| cost_buyer_commission | DECIMAL(10,2) | 0 | |
| cost_ad_platform | DECIMAL(10,2) | 0 | |
| cost_tv | DECIMAL(10,2) | 0 | |
| cost_rar | DECIMAL(10,2) | 0 | |
| cost_temp_plates | DECIMAL(10,2) | 0 | |
| cost_rca | DECIMAL(10,2) | 0 | |
| cost_warranty | DECIMAL(10,2) | 0 | |
| cost_sale_commission | DECIMAL(10,2) | 0 | |
| cost_other_2 | DECIMAL(10,2) | 0 | |
| cost_other_3 | DECIMAL(10,2) | 0 | |
| cost_other_label | TEXT | | |
| cost_other_2_label | TEXT | | |
| cost_other_3_label | TEXT | | |
| total_cost | DECIMAL(10,2) | GENERATED STORED | sum of price_ron + all costs |
| msrp | DECIMAL(10,2) | | |
| list_price | DECIMAL(10,2) | 0 | |
| features | TEXT[] | | |
| status | TEXT | 'available' | CHECK IN ('available','reserved','sold','in_transit','sold_pending') |
| location_spot | TEXT | | |
| primary_image_url | TEXT | | |
| added_by | UUID | | FK → profiles(id) |
| sold_at | TIMESTAMPTZ | | |
| sold_to | UUID | | FK → customers(id) |
| deleted_at | TIMESTAMPTZ | | soft delete |
| **Technical columns:** | | | |
| engine_serial | TEXT | | |
| engine_capacity_cc | INTEGER | | |
| emission_standard | TEXT | | |
| co2_emissions | INTEGER | | |
| civ_series | TEXT | | |
| registration_number | TEXT | | |
| num_keys | INTEGER | 2 | |
| fabrication_date | TEXT | | |
| seats | SMALLINT | | |
| doors | SMALLINT | | |
| generation | TEXT | | |
| first_registration_date | DATE | | |
| right_hand_drive | BOOLEAN | false | |
| color_type | TEXT | | |
| first_owner | BOOLEAN | false | |
| no_accident | BOOLEAN | false | |
| service_book | BOOLEAN | false | |
| vintage_car | BOOLEAN | false | |
| tuning | BOOLEAN | false | |
| warranty_date | DATE | | |
| warranty_km | INTEGER | | |
| negotiable | BOOLEAN | false | |
| leasing_takeover | BOOLEAN | false | |
| certificat_autenticitate_seria | TEXT | | |
| certificat_autenticitate_numar | TEXT | | |
| notes | TEXT | | |
| **ITP/RCA:** | | | |
| itp_expiry_date | DATE | | |
| itp_certificate_number | TEXT | | |
| rca_expiry_date | DATE | | |
| rca_insurer | TEXT | | |
| rca_policy_number | TEXT | | |
| **Inspection:** | | | |
| inspection_passed | BOOLEAN | | |
| inspection_date | DATE | | |
| inspection_notes | TEXT | | |
| accident_details | TEXT | | |
| flood_damaged | BOOLEAN | false | |
| frame_damage | BOOLEAN | false | |
| financing_available | BOOLEAN | false | |
| trade_in_value | NUMERIC(10,2) | | |
| market_value_estimated | NUMERIC(10,2) | | |
| featured | BOOLEAN | false | |
| featured_until | DATE | | |
| created_at | TIMESTAMPTZ | NOW() | |
| updated_at | TIMESTAMPTZ | NOW() | |

**Status lifecycle:** `available` → `reserved` (manual) / `sold_pending` (sale created) → `sold` (sale delivered) → `available` (sale cancelled)

**Triggers:** auto-update `updated_at`, activity logging, price_ron calc, sold_at timestamp, car limit check, VIN validation, price validation, car status sync from sales.

---

### `customers`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
| branch_id | UUID | | FK → branches(id), nullable |
| customer_type | TEXT | NOT NULL | CHECK IN ('individual','business') |
| first_name | TEXT | | |
| last_name | TEXT | | |
| company_name | TEXT | | required if business |
| phone | TEXT | NOT NULL | |
| email | TEXT | NOT NULL | |
| city | TEXT | NOT NULL | |
| county | TEXT | | |
| country | TEXT | 'Romania' | |
| street | TEXT | | |
| street_number | TEXT | | |
| building | TEXT | | |
| staircase | TEXT | | |
| floor | TEXT | | |
| apartment | TEXT | | |
| postal_code | TEXT | | |
| cnp_cui | TEXT | | validated by trigger |
| iban | TEXT | | |
| bank | TEXT | | |
| id_series | TEXT | | |
| id_number | TEXT | | |
| vat_payer | BOOLEAN | false | |
| reg_commerce | TEXT | | |
| representative_name | TEXT | | |
| representative_position | TEXT | | |
| lead_source | TEXT | | CHECK IN ('Showroom','Online','Referral','Facebook','Instagram','OLX','Autovit','Mobile.de','Walk-in','Phone','Email','Altele') |
| customer_category | TEXT | | CHECK IN ('retail','commercial','fleet') |
| lead_status | TEXT | 'nou' | CHECK IN ('nou','activ','client','inactiv','de_recontactat','refuzat') |
| notes | TEXT | | legacy |
| last_contact_date | TIMESTAMPTZ | | |
| last_contacted_by | UUID | | FK → profiles(id) |
| added_by | UUID | | FK → profiles(id) |
| gdpr_consent | BOOLEAN | NOT NULL, false | |
| gdpr_consent_date | TIMESTAMPTZ | | |
| driving_license_number | TEXT | | |
| birth_date | DATE | | |
| created_at | TIMESTAMPTZ | NOW() | |
| updated_at | TIMESTAMPTZ | NOW() | |
| deleted_at | TIMESTAMPTZ | | soft delete |

**Triggers:** auto-update `updated_at`, activity logging, last_contact update, CNP/CUI validation, business customer validation.

---

### `sales`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
| pipeline_deal_id | UUID | | FK → sales_pipeline(id) SET NULL; UNIQUE (1 sale per deal) |
| car_id | UUID | | FK → cars(id) RESTRICT |
| customer_id | UUID | NOT NULL | FK → customers(id) RESTRICT |
| contract_id | UUID | | FK → contracts(id) SET NULL |
| agent_id | UUID | NOT NULL | FK → profiles(id) (named: fk_sale_agent) |
| branch_id | UUID | | FK → branches(id), nullable |
| status | TEXT | 'waiting_payment' | NOT NULL, CHECK IN ('waiting_payment','preparation','documents','ready','delivered','cancelled') |
| substatus | JSONB | '{"financial":"unpaid","preparation":"not_started","documents":"not_started"}' | NOT NULL, parallel substatus |
| sale_price | NUMERIC(12,2) | NOT NULL | CHECK ≥ 0 |
| discount_amount | NUMERIC(12,2) | 0 | NOT NULL, CHECK ≥ 0 |
| total_paid | NUMERIC(12,2) | 0 | NOT NULL, trigger-maintained |
| remaining_amount | NUMERIC(12,2) | | trigger-maintained: sale_price - discount - total_paid |
| payment_method | TEXT | | CHECK IN ('cash','bank_transfer','financing','leasing','card','mixed') |
| **Checklist (delivery prerequisites):** | | | |
| pdi_done | BOOLEAN | false | NOT NULL, Pre-Delivery Inspection |
| detailing_done | BOOLEAN | false | NOT NULL |
| rca_issued | BOOLEAN | false | NOT NULL |
| invoice_issued | BOOLEAN | false | NOT NULL |
| plates_done | BOOLEAN | false | NOT NULL |
| handover_signed | BOOLEAN | false | NOT NULL |
| **Financing (leasing/IFN bypass):** | | | |
| is_financially_secured | BOOLEAN | false | NOT NULL; admin-only (trigger-protected) |
| financing_details | JSONB | | bank name, contract nr, approval date, type etc. |
| **Lifecycle timestamps:** | | | |
| contract_signed_at | TIMESTAMPTZ | | |
| first_payment_at | TIMESTAMPTZ | | trigger-set on first payment |
| fully_paid_at | TIMESTAMPTZ | | trigger-set when fully paid |
| prep_started_at | TIMESTAMPTZ | | |
| prep_completed_at | TIMESTAMPTZ | | |
| docs_started_at | TIMESTAMPTZ | | |
| docs_completed_at | TIMESTAMPTZ | | |
| estimated_delivery_date | DATE | | |
| actual_delivery_date | DATE | | auto-set to CURRENT_DATE on delivery |
| cancelled_at | TIMESTAMPTZ | | |
| cancellation_reason | TEXT | | |
| **Trade-in:** | | | |
| trade_in_car_id | UUID | | FK → cars(id) SET NULL; CHECK != car_id |
| trade_in_value | NUMERIC(12,2) | | CHECK ≥ 0 |
| **Metadata:** | | | |
| sale_type | TEXT | 'retail' | CHECK IN ('retail','fleet','trade_in','buy_back','demo','internal') |
| lead_source | TEXT | | |
| referred_by_customer_id | UUID | | FK → customers(id) SET NULL |
| delivery_type | TEXT | 'dealership' | CHECK IN ('dealership','home_delivery','transport') |
| delivery_address | TEXT | | |
| delivery_notes | TEXT | | |
| notes | TEXT | | |
| version | INTEGER | 1 | NOT NULL, optimistic locking |
| **e-Transport (migration 20260316140000):** | | | |
| etransport_uit | TEXT | | UIT code from ANAF |
| etransport_status | TEXT | 'not_required' | CHECK IN ('not_required','draft','sent','confirmed','error') |
| etransport_upload_id | TEXT | | ANAF upload index |
| etransport_error | TEXT | | ANAF error message |
| etransport_sent_at | TIMESTAMPTZ | | When declaration was sent |
| etransport_data | JSONB | | Transport declaration details (route, vehicle, weight, codes) |
| created_at | TIMESTAMPTZ | now() | NOT NULL |
| updated_at | TIMESTAMPTZ | now() | NOT NULL |

**Constraints:**
- `etransport_uit_required` — CHECK: UIT must exist when status='confirmed'

**Unique constraints:**
- `uq_sales_id_dealership` (id, dealership_id) — composite for payment FK
- `unique_pipeline_deal` (pipeline_deal_id) — one sale per deal
- `idx_sales_unique_active_car` — partial unique on car_id WHERE status NOT IN ('delivered','cancelled')

**Indexes:** agent+status, customer, car, dealership+status, dealership+delivery_date, dealership+created_at, branch_id

**Triggers:**
1. `trg_sales_updated_at` — auto-update updated_at
2. `trg_sale_init_remaining` — BEFORE INSERT: set remaining_amount = sale_price - discount
3. `trg_pipeline_won_to_sale` — AFTER UPDATE on sales_pipeline: auto-create sale + PDI task when deal won
4. `trg_sync_car_on_sale_insert/update` — sync car.status (available ↔ sold_pending ↔ sold)
5. `trg_validate_delivery` — BEFORE UPDATE/INSERT: enforce 6-item checklist + payment (bypassed by is_financially_secured)
6. `trg_restrict_financial_secured` — BEFORE UPDATE: only admin/owner can set is_financially_secured

**RLS:**
- SELECT: agent (own sales) + admin/owner (all in dealership)
- INSERT: admin/owner only (+ trigger SECURITY DEFINER for pipeline auto-creation)
- UPDATE: agent (own, cannot change agent_id) + admin/owner (any)
- DELETE: admin/owner only

---

### `sale_payments`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | composite FK with sale_id |
| sale_id | UUID | NOT NULL | FK (sale_id, dealership_id) → sales(id, dealership_id) CASCADE |
| amount | NUMERIC(12,2) | NOT NULL | CHECK > 0 |
| payment_method | TEXT | NOT NULL | CHECK IN ('cash','bank_transfer','financing','leasing','card') |
| payment_date | DATE | CURRENT_DATE | NOT NULL |
| type | TEXT | 'payment' | NOT NULL, CHECK IN ('payment','refund') |
| receipt_number | TEXT | | |
| invoice_number | TEXT | | |
| notes | TEXT | | |
| created_by | UUID | NOT NULL | FK → profiles(id) |
| created_at | TIMESTAMPTZ | now() | NOT NULL |
| updated_at | TIMESTAMPTZ | now() | NOT NULL |

**Indexes:** (sale_id, created_at), (dealership_id)

**Triggers:**
1. `trg_sale_payments_updated_at` — auto-update updated_at
2. `trg_prevent_payment_sale_change` — immutable sale_id (cannot reassign payment)
3. `trg_rollup_sale_payments` — AFTER INSERT/UPDATE/DELETE: recalc total_paid, remaining_amount, substatus.financial, first_payment_at, fully_paid_at; row-level lock on parent sale (FOR UPDATE); allows underpayment on delivered+financially_secured sales

**RLS:**
- SELECT: admin/owner + agents (for their own sales via subquery)
- INSERT/UPDATE/DELETE: admin/owner only

---

### `sales_pipeline`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
| branch_id | UUID | | FK → branches(id), nullable |
| deal_name | TEXT | NOT NULL | |
| customer_id | UUID | NOT NULL | FK → customers CASCADE |
| car_id | UUID | | FK → cars SET NULL |
| stage | TEXT | 'nou' | CHECK IN ('nou','contactat','interesat','oferta_trimisa','negociere','castigat','pierdut') |
| expected_price | DECIMAL(10,2) | | |
| probability_percentage | INTEGER | | CHECK 0-100 |
| assigned_to | UUID | NOT NULL | FK → profiles(id) |
| expected_close_date | DATE | | |
| closed_date | DATE | | |
| notes | TEXT | | |
| loss_reason | TEXT | | |
| source | TEXT | | CHECK IN ('website','showroom','referral','social_media','phone','other') |
| priority | TEXT | 'medium' | CHECK IN ('low','medium','high') |
| follow_up_date | DATE | | |
| stage_changed_at | TIMESTAMPTZ | NOW() | |
| created_at | TIMESTAMPTZ | NOW() | |
| updated_at | TIMESTAMPTZ | NOW() | |

**Stage probabilities:** nou=10%, contactat=25%, interesat=40%, oferta_trimisa=60%, negociere=80%, castigat=100%, pierdut=0%

**Triggers:** auto-update `updated_at`, probability validation, new lead notification, auto-create sale + PDI task when stage → 'castigat'.

---

### `contracts`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
| customer_id | UUID | NOT NULL | FK → customers RESTRICT |
| car_id | UUID | nullable | FK → cars SET NULL |
| contract_number | TEXT | NOT NULL | auto-generated, UNIQUE per dealership |
| sale_price | DECIMAL(10,2) | NOT NULL | |
| down_payment | DECIMAL(10,2) | | |
| payment_method | TEXT | | CHECK IN ('cash','bank_transfer','financing','leasing') |
| contract_data | JSONB | | |
| status | TEXT | 'draft' | CHECK IN ('draft','generated','signed','cancelled','no_show') |
| signed_date | DATE | | |
| pdf_url | TEXT | | |
| docx_url | TEXT | | |
| created_by | UUID | | FK → profiles(id) |
| document_type | TEXT | 'cvcs' | NOT NULL |
| document_number | TEXT | | |
| notes | TEXT | | |
| contract_type | TEXT | 'vanzare_cumparare' | CHECK IN ('vanzare_cumparare','oferta','pvr') |
| delivery_term_days | INTEGER | 1 | |
| discount | DECIMAL(10,2) | 0 | |
| offer_benefits | TEXT[] | | |
| test_drive_date | TIMESTAMPTZ | | legacy |
| test_drive_route | TEXT | | legacy |
| test_drive_duration | INTEGER | | legacy (minutes) |
| test_drive_km_start | INTEGER | | legacy |
| test_drive_km_end | INTEGER | | legacy |
| test_drive_interested | BOOLEAN | | legacy |
| test_drive_checklist | JSONB | | legacy |
| customer_feedback | TEXT | | legacy |
| assigned_agent_id | UUID | | FK → profiles SET NULL |
| cost_at_signing | NUMERIC | | immutable snapshot |
| list_price_at_signing | NUMERIC | | immutable snapshot |
| created_at | TIMESTAMPTZ | NOW() | |
| updated_at | TIMESTAMPTZ | NOW() | |

**Triggers:** auto-update `updated_at`, activity logging, auto-generate contract_number, snapshot car costs (immutable).

---

### `test_drives`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
| branch_id | UUID | | FK → branches(id), nullable |
| customer_id | UUID | NOT NULL | FK → customers RESTRICT |
| car_id | UUID | | FK → cars SET NULL |
| assigned_agent_id | UUID | | FK → profiles SET NULL (ON DELETE SET NULL) |
| test_drive_date | TIMESTAMPTZ | | |
| test_drive_route | TEXT | | |
| test_drive_duration | INTEGER | | minutes |
| test_drive_km_start | INTEGER | | |
| test_drive_km_end | INTEGER | | |
| test_drive_interested | BOOLEAN | | |
| test_drive_checklist | JSONB | default checklist | |
| customer_feedback | TEXT | | |
| status | TEXT | 'scheduled' | NOT NULL, CHECK IN ('scheduled','in_progress','completed','cancelled','no_show') |
| notes | TEXT | | |
| contract_id | UUID | | FK → contracts SET NULL (back-ref to legacy) |
| created_by | UUID | | FK → auth.users SET NULL |
| created_at | TIMESTAMPTZ | now() | |
| updated_at | TIMESTAMPTZ | now() | |

**Indexes:** dealership, customer, car, status, date, assigned_agent, contract

**RLS:** CRUD for dealership members. INSERT requires `created_by = auth.uid() OR created_by IS NULL`.

---

### `tasks`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
| branch_id | UUID | | FK → branches(id), nullable |
| title | TEXT | NOT NULL | |
| description | TEXT | | |
| task_type | TEXT | 'other' | CHECK IN ('contact','documentation','delivery','other') |
| priority | TEXT | 'medium' | CHECK IN ('low','medium','high') |
| status | TEXT | 'pending' | CHECK IN ('pending','completed','overdue','cancelled') |
| created_by | UUID | NOT NULL | FK → profiles(id) |
| assigned_to | UUID | NOT NULL | FK → profiles(id) |
| related_customer_id | UUID | | FK → customers SET NULL |
| related_car_id | UUID | | FK → cars SET NULL |
| related_sale_id | UUID | | FK → sales(id) SET NULL |
| due_date | TIMESTAMPTZ | | |
| completed_at | TIMESTAMPTZ | | |
| recurrence_type | TEXT | 'none' | CHECK IN ('none','daily','weekly','monthly') |
| recurrence_interval | INTEGER | 1 | |
| recurrence_end_date | TIMESTAMPTZ | | |
| parent_task_id | UUID | | FK → tasks SET NULL |
| is_recurring_instance | BOOLEAN | false | |
| created_at | TIMESTAMPTZ | NOW() | |
| updated_at | TIMESTAMPTZ | NOW() | |

**Related tables:** task_comments, task_attachments, task_history, task_templates, task_dependencies

**Triggers:** auto-update `updated_at`, task history logging (Romanian labels), notification on assign/reassign, auto-create next recurring instance.

---

### `service_orders`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
| branch_id | UUID | | FK → branches(id), nullable |
| order_number | TEXT | NOT NULL | auto-gen SR-YYYY-NNNN, UNIQUE per dealership |
| customer_id | UUID | nullable | FK → customers RESTRICT |
| car_id | UUID | NOT NULL | FK → cars RESTRICT |
| mechanic_id | UUID | | FK → profiles SET NULL |
| created_by | UUID | NOT NULL | FK → profiles RESTRICT |
| mechanic_text | TEXT | | free-text fallback |
| status | TEXT | 'scheduled' | CHECK IN ('scheduled','in_service','completed','cancelled') |
| priority | TEXT | 'normal' | CHECK IN ('low','normal','high') |
| reception_date | TIMESTAMPTZ | now() | NOT NULL |
| estimated_completion | TIMESTAMPTZ | | |
| completed_at | TIMESTAMPTZ | | |
| km_at_reception | INTEGER | | |
| labor_total | NUMERIC(12,2) | 0 | auto-calculated |
| parts_total | NUMERIC(12,2) | 0 | auto-calculated |
| total_amount | NUMERIC(12,2) | 0 | auto-calculated |
| client_request | TEXT | | |
| warranty_until | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | now() | |
| updated_at | TIMESTAMPTZ | now() | |

**Related tables:** service_items, service_parts, service_notes, service_photos

**Triggers:** auto-gen order_number, auto-update `updated_at`, recalculate totals on items/parts change, notify on completion.

---

### `communication_logs`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships(id) |
| customer_id | UUID | NOT NULL | FK → customers(id) CASCADE |
| sale_id | UUID | | FK → sales(id) SET NULL |
| task_id | UUID | | FK → tasks(id) SET NULL |
| agent_id | UUID | NOT NULL | FK → profiles(id) |
| branch_id | UUID | | FK → branches(id), nullable |
| direction | TEXT | NOT NULL | CHECK IN ('inbound','outbound') |
| channel | TEXT | NOT NULL | CHECK IN ('phone','sms','email','whatsapp','in_person','other') |
| subject | TEXT | | |
| body_preview | TEXT | | |
| status | TEXT | 'completed' | CHECK IN ('completed','scheduled','failed','no_answer','busy','cancelled') |
| started_at | TIMESTAMPTZ | NOW() | NOT NULL |
| duration_seconds | INT | | |
| is_manual | BOOLEAN | true | NOT NULL |
| created_at | TIMESTAMPTZ | NOW() | NOT NULL |
| updated_at | TIMESTAMPTZ | NOW() | NOT NULL |

**Indexes:** (customer_id, created_at DESC), sale_id (partial), dealership_id, branch_id

**RLS:** SELECT/INSERT/UPDATE = dealership members. DELETE = admin/owner only (`can_manage_users()`).

**Triggers:** auto-update `updated_at`.

---

### `automation_rules`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships(id) |
| name | TEXT | NOT NULL | |
| is_active | BOOLEAN | true | NOT NULL |
| trigger_type | TEXT | NOT NULL | CHECK IN ('sale_created','sale_status_changed','test_drive_missed','payment_overdue','customer_birthday','itp_expiring','rca_expiring','lease_expiring') |
| conditions | JSONB | | flexible conditions |
| task_title_template | TEXT | NOT NULL | supports {{customer_name}}, {{car_label}} etc. |
| task_description_template | TEXT | | |
| due_in_days | INT | 1 | NOT NULL |
| priority | TEXT | 'normal' | CHECK IN ('low','normal','high','urgent') |
| assign_to_agent | BOOLEAN | true | NOT NULL |
| created_by | UUID | | FK → profiles(id) |
| **Cron tracking (migration 20260316160000):** | | | |
| last_run_at | TIMESTAMPTZ | | Last time this rule was evaluated |
| last_run_tasks_created | INT | 0 | Tasks created in last run |
| last_run_error | TEXT | | Error from last run (if any) |
| created_at | TIMESTAMPTZ | NOW() | NOT NULL |
| updated_at | TIMESTAMPTZ | NOW() | NOT NULL |

**Indexes:** (dealership_id, is_active)

**RLS:** SELECT = dealership members. INSERT/UPDATE/DELETE = admin/owner only (`can_manage_users()`).

**Default rules seeded per dealership:** (1) Follow-up test drive missed, (2) ITP expiring (-30d), (3) RCA expiring (-14d), (4) Payment overdue (+3d)

---

### `invoices` (e-Factura)

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships(id) |
| sale_id | UUID | | FK → sales(id) SET NULL |
| customer_id | UUID | | FK → customers(id) |
| branch_id | UUID | | FK → branches(id) |
| invoice_number | TEXT | NOT NULL | |
| invoice_type | TEXT | 'standard' | CHECK IN ('standard','advance','storno','proforma') |
| issue_date | DATE | CURRENT_DATE | NOT NULL |
| due_date | DATE | | |
| currency | TEXT | 'RON' | NOT NULL |
| **Supplier snapshot:** | | | |
| supplier_name | TEXT | NOT NULL | |
| supplier_cui | TEXT | NOT NULL | |
| supplier_reg_com | TEXT | | |
| supplier_address | TEXT | | |
| supplier_city | TEXT | | |
| supplier_county | TEXT | | |
| supplier_iban | TEXT | | |
| supplier_bank | TEXT | | |
| supplier_phone | TEXT | | |
| supplier_email | TEXT | | |
| **Customer snapshot:** | | | |
| customer_name | TEXT | NOT NULL | |
| customer_cui | TEXT | | |
| customer_cnp | TEXT | | |
| customer_address | TEXT | | |
| customer_city | TEXT | | |
| customer_county | TEXT | | |
| customer_phone | TEXT | | |
| customer_email | TEXT | | |
| **Totals:** | | | |
| total_without_vat | NUMERIC | 0 | NOT NULL |
| vat_total | NUMERIC | 0 | NOT NULL |
| total_with_vat | NUMERIC | 0 | NOT NULL |
| **Payment:** | | | |
| payment_method | TEXT | | |
| payment_terms | TEXT | | |
| **ANAF e-Factura:** | | | |
| anaf_status | TEXT | 'draft' | CHECK IN ('draft','xml_generated','sent','accepted','rejected','error') |
| anaf_upload_time | TIMESTAMPTZ | | |
| anaf_index_incarcare | TEXT | | unique upload ID from ANAF |
| anaf_error_message | TEXT | | |
| xml_storage_path | TEXT | | path in efactura-xml bucket |
| **Metadata:** | | | |
| notes | TEXT | | |
| created_by | UUID | | FK → profiles(id) |
| created_at | TIMESTAMPTZ | NOW() | NOT NULL |
| updated_at | TIMESTAMPTZ | NOW() | NOT NULL |

**Indexes:** (dealership_id, issue_date DESC), sale_id (partial), customer_id

**RLS:** SELECT/INSERT/UPDATE = dealership members. DELETE = admin/owner only.

**Triggers:** auto-update `updated_at`.

---

### `invoice_lines`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| invoice_id | UUID | NOT NULL | FK → invoices(id) CASCADE |
| line_no | INT | NOT NULL | sequential |
| description | TEXT | NOT NULL | vehicle model, service, etc. |
| quantity | NUMERIC | 1 | NOT NULL |
| unit_code | TEXT | 'BUC' | NOT NULL (UOM) |
| unit_price | NUMERIC | NOT NULL | |
| discount_amount | NUMERIC | 0 | |
| line_total | NUMERIC | NOT NULL | qty × unit_price - discount |
| vat_rate | NUMERIC | 19 | NOT NULL (% — typically 19% in RO) |
| vat_amount | NUMERIC | 0 | NOT NULL |
| vin | TEXT | | VIN if line is a vehicle |
| created_at | TIMESTAMPTZ | NOW() | NOT NULL |

**Indexes:** (invoice_id)

**RLS:** SELECT/INSERT/UPDATE/DELETE via EXISTS subquery on parent invoice's dealership.

---

### `received_invoices`

*(Migration 20260316150000 — SPV inbox sync)*

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
| anaf_message_id | TEXT | NOT NULL | 'id' field from ANAF listaMesajeFactura |
| anaf_upload_index | TEXT | | 'id_solicitare' — original upload index |
| message_type | TEXT | 'FACTURA PRIMITA' | CHECK IN ('FACTURA PRIMITA','FACTURA TRIMISA','ERORI FACTURA','MESAJ CUMPARATOR PRIMIT','MESAJ CUMPARATOR TRANSMIS') |
| message_details | TEXT | | 'detalii' field from ANAF |
| sender_cui | TEXT | | 'cif_emitent' from ANAF |
| receiver_cui | TEXT | | 'cif_beneficiar' from ANAF |
| invoice_number | TEXT | | Extracted from downloaded XML |
| invoice_date | DATE | | Extracted from downloaded XML |
| supplier_name | TEXT | | Extracted from downloaded XML |
| total_without_vat | NUMERIC | | |
| vat_total | NUMERIC | | |
| total_with_vat | NUMERIC | | |
| currency | TEXT | 'RON' | |
| status | TEXT | 'new' | CHECK IN ('new','downloaded','processed','ignored','error') |
| xml_storage_path | TEXT | | Path in efactura-xml bucket |
| anaf_created_at | TIMESTAMPTZ | | 'data_creare' from ANAF |
| downloaded_at | TIMESTAMPTZ | | |
| processed_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NOW() | NOT NULL |
| updated_at | TIMESTAMPTZ | NOW() | NOT NULL |

**Unique:** (dealership_id, anaf_message_id) — prevents duplicate imports

**Indexes:** dealership+anaf_created_at DESC, dealership+status, sender_cui

**RLS:** Same pattern as invoices — per dealership, DELETE requires can_manage_users()

---

### `activity_log`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | | FK → dealerships CASCADE |
| user_id | UUID | | FK → profiles SET NULL |
| user_name | TEXT | | |
| action_type | TEXT | NOT NULL | e.g. 'cars_created', 'contracts_updated', 'sales_status_changed' |
| entity_type | TEXT | | |
| entity_id | UUID | | |
| description | TEXT | | |
| metadata | JSONB | | |
| customer_id | UUID | | FK → customers SET NULL |
| car_id | UUID | | FK → cars SET NULL |
| created_at | TIMESTAMPTZ | NOW() | |

**Immutable** — no UPDATE/DELETE allowed via RLS.

---

### `notifications`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| user_id | UUID | | FK → auth.users CASCADE |
| dealership_id | UUID | | FK → dealerships CASCADE |
| type | notification_type | NOT NULL | |
| title | TEXT | NOT NULL | |
| message | TEXT | NOT NULL | |
| action_url | TEXT | | |
| action_label | TEXT | | |
| related_entity_type | TEXT | | |
| related_entity_id | UUID | | |
| is_read | BOOLEAN | false | |
| read_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NOW() | |

---

### `dealership_settings`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL, UNIQUE | FK → dealerships CASCADE |
| logo_url | TEXT | | |
| contract_template | JSONB | | |
| signature_url | TEXT | | |
| **SPV / e-Factura token:** | | | |
| spv_token | TEXT | | OAuth2 access token |
| spv_token_saved_at | TIMESTAMPTZ | | when saved |
| spv_token_expires_at | TIMESTAMPTZ | | expiry (90 days) |
| spv_test_mode | BOOLEAN | true | use ANAF test vs production endpoint |
| **ANAF OAuth2:** | | | |
| anaf_client_id | TEXT | | ANAF SPV app client_id |
| anaf_client_secret | TEXT | | ANAF SPV app client_secret |
| anaf_refresh_token | TEXT | | OAuth2 refresh_token |
| anaf_token_type | TEXT | 'manual' | CHECK IN ('manual','oauth2') |
| **SPV Inbox Sync (migration 20260316150000):** | | | |
| spv_last_synced_at | TIMESTAMPTZ | | Last successful SPV inbox sync |
| spv_last_sync_count | INT | 0 | Messages synced in last run |
| **Cron / Automation (migration 20260316160000):** | | | |
| automations_cron_enabled | BOOLEAN | false | Whether pg_cron job is active |
| automations_last_run_at | TIMESTAMPTZ | | Last automation run (cron or manual) |
| automations_last_run_result | JSONB | | { tasks_created, errors } |
| created_at | TIMESTAMPTZ | NOW() | |
| updated_at | TIMESTAMPTZ | NOW() | |

---

### `car_reservations`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| car_id | UUID | NOT NULL | FK → cars(id) CASCADE |
| customer_id | UUID | nullable | FK → customers(id) CASCADE; nullable for general reservations |
| reserved_by | UUID | | FK → auth.users(id) SET NULL |
| reserved_at | TIMESTAMPTZ | now() | NOT NULL |
| released_at | TIMESTAMPTZ | | |
| release_reason | TEXT | | CHECK IN ('sold','cancelled','replaced') |
| created_at | TIMESTAMPTZ | now() | NOT NULL |

**Indexes:** customer_id, car_id, unique active car (WHERE released_at IS NULL)

**RLS:** All 4 policies via `car_id → cars.dealership_id` join (not customer join).

---

## SaaS Tables

### `subscription_plans`
Plans: basic (149 RON, 50 cars, 2 agents), premium (299 RON, 200 cars, 5 agents), enterprise (599 RON, unlimited).

### `subscriptions`
One active subscription per dealership (unique partial index). Statuses: trial, active, suspended, cancelled, expired. Stripe integration fields.

### `admin_audit_log`
SaaS admin action audit trail. admin_id nullable (FK → profiles SET NULL). **Immutable** — UPDATE/DELETE denied by RLS.

### `document_series`
Auto-numbering for: antecontract, contract, factura, chitanta, proces_verbal. 5 default series per dealership.

---

## RPC Functions

| Function | Purpose |
|----------|---------|
| **Auth & Permissions** | |
| `create_owner_dealership` | Atomic signup: dealership + profile + role + subscription |
| `has_role` / `is_saas_admin` / `get_user_role` | Role checking helpers |
| `get_user_dealership_id` / `get_my_dealership_id` | Dealership ID helpers (SECURITY DEFINER) |
| `is_dealership_owner` / `can_manage_users` | Permission helpers |
| `user_belongs_to_dealership` | Tenant membership check |
| **Dashboard & Analytics** | |
| `get_dealership_stats` | Dashboard KPIs (with tenant auth check) |
| `get_monthly_sales` | 12-month sales trend (with tenant auth check) |
| `get_top_brands_sold` | Top 10 brands by contracts signed (with tenant auth check) |
| `get_service_stats` | Service order KPIs |
| `get_test_drive_kpis` | Test drive KPIs (total, scheduled, completed, cancelled, no_show, in_progress) |
| **Search** | |
| `search_test_drives` | Server-side filtered search with pagination |
| **Utility** | |
| `merge_contract_template` | JSONB merge for contract templates |
| `get_overdue_tasks` | Overdue tasks with agent name |
| `get_stale_inventory` | Cars in stock > N days |
| **Cron / Scheduled** | |
| `notify_overdue_tasks` | Create overdue task notifications |
| `check_itp_rca_expiring` | ITP/RCA expiry notifications |
| **Sales triggers (SECURITY DEFINER)** | |
| `fn_pipeline_won_to_sale` | Auto-create sale + PDI task when pipeline deal won |
| `fn_sync_car_status_on_sale` | Sync car.status on sale insert/update |
| `fn_rollup_sale_payments` | Recalculate financial fields on payment change |
| `fn_validate_delivery` | Enforce delivery checklist + payment validation |
| `fn_init_sale_remaining` | Set remaining_amount on sale insert |
| `fn_prevent_payment_sale_change` | Immutable sale_id on payments |
| `fn_restrict_financial_secured` | Admin-only financing approval |

---

## Edge Functions

| Function | Purpose |
|----------|---------|
| `anaf-proxy` | ANAF SPV API proxy (upload, stareMesaj, descarcare, refresh_token) — bypasses CORS |
| `anaf-oauth-callback` | OAuth2 code exchange + token storage for ANAF |
| `run-automations` | Task automation engine — processes rules, creates tasks, deduplication |
| `lookup-cui` | CUI lookup via ANAF public API |
| `create-agent` | Create new agent user |
| `delete-agent` | Delete agent user |
| `cleanup-dealership-storage` | Clean up storage when dealership deleted |

---

## Storage Buckets

| Bucket | Public | Max Size | Types |
|--------|--------|----------|-------|
| `car_images` | YES | 10MB | JPEG/PNG/WebP/GIF |
| `dealership_assets` | NO | 5MB | JPEG/PNG/WebP/SVG |
| `dealership_signatures` | NO | — | Images |
| `contracts` | NO | 20MB | PDF |
| `task-attachments` | NO | 10MB | Images, PDF, Office, text |
| `test-drive-documents` | NO | 10MB | PDF, images |
| `service-photos` | NO | 5MB | JPEG/PNG/WebP |
| `efactura-xml` | NO | — | XML (UBL 2.1) |

**Storage RLS:** `task-attachments` and `efactura-xml` buckets use dealership-level folder isolation (path must start with dealership_id).

---

## Architecture Notes

1. **Multi-tenancy:** All tables use `dealership_id`. RLS isolates data per dealership.
2. **Multi-branch:** 8 core tables have optional `branch_id` FK → branches. Opt-in filtering (nullable).
3. **Profiles RLS:** Open SELECT (authenticated) to prevent recursion. Real isolation at other table level.
4. **Test drives:** Migrated from `contracts` to standalone `test_drives` table. Legacy contract_id back-reference kept.
5. **Sales lifecycle:** Pipeline (castigat) → auto-create sale + PDI task → checklist → delivery validation → car.status = sold.
6. **Financing bypass:** `is_financially_secured` (admin-only) allows delivery before full payment for leasing/IFN/bank financing.
7. **Payment integrity:** Trigger-maintained fields (total_paid, remaining_amount), row-level locking, price manipulation prevention.
8. **Pipeline stages (RO):** nou → contactat → interesat → oferta_trimisa → negociere → castigat / pierdut
9. **Customer statuses:** nou → activ → client → inactiv / de_recontactat / refuzat
10. **Car statuses:** available → reserved (manual) / sold_pending (sale) → sold (delivered) → available (cancelled)
11. **Soft deletes:** Only on `cars`, `customers`, `dealerships` (via `deleted_at`).
12. **Immutable snapshots:** `contracts.cost_at_signing` + `list_price_at_signing` — set once, protected by trigger.
13. **e-Factura:** UBL 2.1 XML (browser-generated), ANAF proxy via Edge Function, OAuth2 tokens in dealership_settings.
14. **Task automation:** 8 trigger types, template variables, Edge Function execution, deduplication. Scheduled daily via pg_cron at 07:00 UTC.
15. **e-Transport:** Declaration fields on `sales` table. Custom XML (NOT UBL). Same OAuth2/SPV as e-Factura. Required when delivery_type='transport' AND sale_price > 10,000 RON.
16. **SPV Inbox Sync:** `received_invoices` table. Daily sync at 08:00 UTC via pg_cron. Deduplication by UNIQUE(dealership_id, anaf_message_id).
17. **pg_cron + pg_net:** Two scheduled jobs (automations + SPV sync). Requires Vault secrets: `project_url` and `service_role_key`. See setup below.
18. **Missing tables:** `dealership_features` and `feature_definitions` — referenced in RLS but never created (RLS policies added as placeholder).

---

## Vault Setup (required for pg_cron)

After applying migration `20260316160000_setup_cron_automations.sql`, run in **Supabase SQL Editor**:

```sql
-- Store project URL
SELECT vault.create_secret(
  'https://rlimecnytanppzmgbtlp.supabase.co',
  'project_url'
);

-- Store service role key (from .env.local SUPABASE_SERVICE_ROLE_KEY)
SELECT vault.create_secret(
  '<YOUR_SERVICE_ROLE_KEY>',
  'service_role_key'
);
```

Then verify cron jobs are scheduled:
```sql
SELECT * FROM cron.job ORDER BY jobid;
```
