# Database Schema — Primkron CRM (Dealership Companion)

> Auto-generated from 95 Supabase migrations. Last updated: 2026-03-15.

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
| `user_roles` | User ↔ role mapping | Per user + admin |
| `dealerships` | Tenant companies | Per dealership |
| `profiles` | User profiles | Authenticated (open SELECT) |
| `cars` | Vehicle inventory | Per dealership |
| `car_images` | Vehicle photos | Per dealership |
| `car_notes` | Notes on vehicles | Per dealership |
| `car_reservations` | Active car reservations | Per dealership |
| `customers` | Client database | Per dealership |
| `customer_notes` | Notes on clients | Per dealership |
| `sales_pipeline` | Active deals/leads | Per dealership |
| `deal_notes` | Notes on deals | Per dealership |
| `contracts` | Contracts & documents | Per dealership |
| `contract_attachments` | Contract file uploads | Per dealership |
| `test_drives` | Standalone test drives | Per dealership |
| `test_drive_notes` | Notes on test drives | Per dealership |
| `tasks` | Task management | Per dealership |
| `task_comments` | Task discussions | Per dealership |
| `task_attachments` | Task file uploads | Per dealership |
| `task_history` | Task change audit trail | Per dealership |
| `task_templates` | Reusable task templates | Per dealership |
| `task_dependencies` | Task prerequisite links | Per dealership |
| `service_orders` | Service/repair orders | Per dealership |
| `service_items` | Labor line items | Via service_order |
| `service_parts` | Parts line items | Via service_order |
| `service_notes` | Service order notes | Per dealership |
| `service_photos` | Before/after photos | Per dealership |
| `activity_log` | Audit trail (immutable) | Per dealership (no UPDATE/DELETE) |
| `notifications` | User notifications | Per user |
| `dealership_settings` | Logo, templates, signature | Per dealership |
| `onboarding_progress` | Setup wizard progress | Per dealership |
| `subscription_plans` | SaaS plan definitions | Public read |
| `subscriptions` | Active subscriptions | Per dealership |
| `invoices` | SaaS billing invoices | Per dealership + admin |
| `document_series` | Auto-numbering config | Per dealership |
| `onrc_companies` | Romanian companies lookup (~2M) | Service role only |
| `cui_cache` | ANAF API cache | Service role only |
| `admin_audit_log` | SaaS admin actions (immutable) | Admin only |
| `system_settings` | Platform configuration | Read: all; Write: admin |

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
| created_by | UUID | | FK → profiles(id) SET NULL |
| created_at | TIMESTAMPTZ | NOW() | |
| updated_at | TIMESTAMPTZ | NOW() | |

**RLS:** SELECT open to all authenticated (prevents recursion). INSERT/UPDATE/DELETE restricted to self or owner/admin.

---

### `cars`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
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
| status | TEXT | 'available' | CHECK IN ('available','reserved','sold','in_transit') |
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

**Triggers:** auto-update `updated_at`, activity logging, price_ron calc, sold_at timestamp, car limit check, VIN validation, price validation.

---

### `customers`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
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

### `sales_pipeline`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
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

**Triggers:** auto-update `updated_at`, probability validation, new lead notification.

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
| customer_id | UUID | NOT NULL | FK → customers RESTRICT |
| car_id | UUID | | FK → cars SET NULL |
| assigned_agent_id | UUID | | FK → profiles SET NULL |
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

---

### `tasks`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | NOT NULL | FK → dealerships CASCADE |
| title | TEXT | NOT NULL | |
| description | TEXT | | |
| task_type | TEXT | 'other' | CHECK IN ('contact','documentation','delivery','other') |
| priority | TEXT | 'medium' | CHECK IN ('low','medium','high') |
| status | TEXT | 'pending' | CHECK IN ('pending','completed','overdue','cancelled') |
| created_by | UUID | NOT NULL | FK → profiles(id) |
| assigned_to | UUID | NOT NULL | FK → profiles(id) |
| related_customer_id | UUID | | FK → customers SET NULL |
| related_car_id | UUID | | FK → cars SET NULL |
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

### `activity_log`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | UUID | gen_random_uuid() | PK |
| dealership_id | UUID | | FK → dealerships CASCADE |
| user_id | UUID | | FK → profiles SET NULL |
| user_name | TEXT | | |
| action_type | TEXT | NOT NULL | e.g. 'cars_created', 'contracts_updated' |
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

## SaaS Tables

### `subscription_plans`
Plans: basic (149 RON, 50 cars, 2 agents), premium (299 RON, 200 cars, 5 agents), enterprise (599 RON, unlimited).

### `subscriptions`
One active subscription per dealership (unique partial index). Statuses: trial, active, suspended, cancelled, expired. Stripe integration fields.

### `invoices`
SaaS billing invoices with auto-generated INV-YYYY-NNNNNN numbers. VAT 19%.

### `document_series`
Auto-numbering for: antecontract, contract, factura, chitanta, proces_verbal. 5 default series per dealership.

---

## RPC Functions

| Function | Purpose |
|----------|---------|
| `create_owner_dealership` | Atomic signup: dealership + profile + role + subscription |
| `merge_contract_template` | JSONB merge for contract templates |
| `get_dealership_stats` | Dashboard KPIs |
| `get_monthly_sales` | 12-month sales trend |
| `get_top_brands_sold` | Top 10 brands by contracts signed |
| `get_service_stats` | Service order KPIs |
| `get_test_drive_kpis` | Test drive KPIs |
| `search_test_drives` | Server-side filtered search |
| `get_overdue_tasks` | Overdue tasks with agent name |
| `get_stale_inventory` | Cars in stock > N days |
| `notify_overdue_tasks` | Cron: create overdue notifications |
| `check_itp_rca_expiring` | Cron: ITP/RCA expiry notifications |
| `has_role` / `is_saas_admin` / `get_user_role` | Role checking helpers |
| `get_user_dealership_id` / `get_my_dealership_id` | Dealership ID helpers |
| `is_dealership_owner` / `can_manage_users` | Permission helpers |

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

---

## Architecture Notes

1. **Multi-tenancy:** All tables use `dealership_id`. RLS isolates data per dealership.
2. **Profiles RLS:** Open SELECT (authenticated) to prevent recursion. Isolation at other table level.
3. **Test drives:** Migrated from `contracts` to standalone `test_drives` table (2026-03-15).
4. **Pipeline stages (RO):** nou → contactat → interesat → oferta_trimisa → negociere → castigat / pierdut
5. **Customer statuses:** nou → activ → client → inactiv / de_recontactat / refuzat
6. **Soft deletes:** Only on `cars`, `customers`, `dealerships` (via `deleted_at`).
7. **Immutable snapshots:** `contracts.cost_at_signing` + `list_price_at_signing` — set once, protected by trigger.
8. **Missing tables:** `dealership_features` and `feature_definitions` — referenced in RLS but never created.
