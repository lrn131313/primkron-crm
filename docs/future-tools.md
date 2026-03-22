# Future Tools & Integrations

Referințe pentru tool-uri de integrat când proiectul crește.

---

## Meilisearch — Căutare Instant
- **Repo**: https://github.com/meilisearch/meilisearch
- **Ce face**: Motor de căutare full-text ultra-rapid (~2ms response). Typo tolerance ("bwm" → "bmw"), filtre pe atribute (preț, an, km), ranking inteligent, highlighting.
- **Când să-l adaugi**: Când inventarul depășește ~5-10k mașini și căutarea SQL `ilike` devine lentă sau imprecisă.
- **Cum se integrează**:
  - Self-hosted (Docker) sau Meilisearch Cloud
  - SDK JS: `meilisearch` npm package
  - Sync din Supabase: webhook pe INSERT/UPDATE/DELETE → push în Meilisearch index
  - Înlocuiește GlobalSearch cu query-uri Meilisearch
- **Alternativă mai grea**: Elasticsearch (https://github.com/elastic/elasticsearch) — pentru volume masive, dar overkill sub 100k records.

---

## Metabase — BI & Dashboard Self-Service
- **Repo**: https://github.com/metabase/metabase
- **Ce face**: Tool de Business Intelligence unde userii își construiesc singuri rapoarte și grafice fără cod. Drag & drop pe tabele, filtre interactive, export PDF/CSV, dashboard-uri partajabile.
- **Când să-l adaugi**: Când dealerii cer rapoarte custom pe care nu le ai în ReportsIndex (ex: "vânzări pe luna/agent/marcă cu filtru pe perioadă"), sau când vrei să oferi analytics ca feature premium.
- **Cum se integrează**:
  - Self-hosted (Docker) conectat direct la Supabase PostgreSQL
  - Embedded dashboards: iframe în app-ul React (Metabase embedding API)
  - Read-only connection la DB (fără risc de scriere)
- **Cost**: Gratuit self-hosted, $85/mo pentru embedding commercial.

---

## n8n — Workflow Automation
- **Repo**: https://github.com/n8n-io/n8n
- **Ce face**: Platformă de automatizare vizuală (alternativă open-source la Zapier). Conectezi trigger-uri la acțiuni fără cod.
- **Când să-l adaugi**: Când construiești modulul de follow-up automat, email sequences, SMS notifications, sau integrări cu sisteme externe.
- **Exemple de fluxuri**:
  - Lead nou → așteptare 24h → email follow-up automat
  - ITP expirat → SMS la dealer + task automat
  - Contract semnat → email confirmare + generare PDF
  - Webhook de la site → creare lead în CRM
- **Cum se integrează**:
  - Self-hosted (Docker) sau n8n Cloud
  - Webhook triggers din Supabase (Database Webhooks)
  - REST API calls către Supabase
- **Colecție fluxuri**: https://github.com/nusquama/n8nworkflows.xyz

---

## 🇷🇴 Specific România

### ANAF / e-Factura / SPV
- **MfpAnaf/ClientSPV**: Client oficial ANAF pentru Spațiul Privat Virtual (e-Factura, e-Transport)
  - **Când**: Obligatoriu când implementăm facturare electronică (e-Factura devine obligatorie)
  - **Prioritate**: MARE — necesită integrare cu modulul de contracte/facturi

### Curs Valutar BNR
- **sebastiancostiug/curs-valutar-bnr-rest-api**: REST API pentru curs BNR
  - **Când**: Când adăugăm prețuri în EUR pe lângă RON (import mașini, clienți străini)
  - **Cum**: Cron job zilnic → cache curs EUR/RON în Supabase

### Validare CUI/CIF
- **openapi-ro/openapi.ro-clients**: Validare CUI, date firmă de la ANAF
  - **Status**: DEJA AVEM parțial (CUI lookup în onboarding cu fallback ANAF → ONRC → lista-firme)
  - **Când**: Upgrade la validare mai robustă sau când adăugăm clienți PJ

---

## 📊 CRM Inspirație & Analytics

### Twenty CRM
- **Repo**: https://github.com/twentyhq/twenty
- **Ce face**: CRM open-source modern (React, TypeScript, GraphQL)
- **Util pentru**: Inspirație arhitecturală, componente UI, patterns de pipeline/deals
- **NU copiăm codul** — doar studiem pattern-uri

### Plausible Analytics
- **Repo**: https://github.com/plausible/analytics
- **Ce face**: Self-hosted analytics, privacy-friendly (alternativă la Google Analytics)
- **Când**: Când vrem tracking de unde vin lead-urile (site, referral, campanii)
- **Cum**: Script pe site-ul dealerului → dashboard în CRM

### NocoDB
- **Repo**: https://github.com/nocodb/nocodb
- **Ce face**: Airtable open-source, transformă orice DB în spreadsheet
- **Când**: Dacă dealerii vor view-uri custom de tip spreadsheet pe date

---

## 📧 Comunicare & Notificări

### Novu — Notification Infrastructure
- **Repo**: https://github.com/novuhq/novu
- **Ce face**: Centralizează email, SMS, push, in-app notifications
- **Când**: Când depășim notificările simple in-app și vrem email + SMS + push coordonate
- **Prioritate**: MEDIE — acum avem doar in-app notifications

### Chatwoot — Customer Engagement
- **Repo**: https://github.com/chatwoot/chatwoot
- **Ce face**: WhatsApp, Facebook Messenger, live chat — toate într-un inbox
- **Când**: Când dealerii vor comunicare cu clienții din CRM (WhatsApp business, chat pe site)
- **Prioritate**: MARE pe termen lung — comunicarea e key în auto

---

## 📄 Documente & PDF-uri

### Generare PDF (Contracte, Facturi, Oferte)
- **react-pdf**: https://github.com/diegomura/react-pdf — Generare PDF din React components
- **pdfme**: https://github.com/pdfme/pdfme — Template-based PDF generation
- **Când**: Când implementăm export contracte, facturi, oferte de preț
- **Prioritate**: MARE — modulul de contracte deja există, lipsește export PDF

### Generare DOCX
- **docx-templates**: https://github.com/guigrpa/docx-templates — Word din template
- **Când**: Dacă dealerii preferă Word editabil în loc de PDF

---

## 🚗 Auto-Specific

### VIN Decoder
- **Multiple repos**: npm `vin-decoder`, `@shaggytools/nhtsa-api-wrapper`
- **Când**: La adăugare mașină — decode VIN → auto-fill marcă, model, an, motor
- **Prioritate**: MARE — reduce erori de input și accelerează adăugarea mașinilor

### Car Makes & Models Database
- **car-makes-models**: Database completă mărci + modele
- **Când**: Pentru autocomplete la adăugare mașină (în loc de text liber)
- **Status**: Parțial — avem deja câmpuri make/model, dar fără autocomplete validat

---

## 📅 Scheduling

### Cal.com — Programări Online
- **Repo**: https://github.com/calcom/cal.com
- **Ce face**: Scheduling open-source (ca Calendly)
- **Când**: Când vrem booking online pentru test drive-uri și programări service
- **Cum**: Embed widget pe site-ul dealerului → event în CRM calendar
- **Prioritate**: MEDIE — depinde de site-ul dealerului

---

## 🔐 Auth & Authorization (Avansate)

### Permit.io / Cerbos — Fine-grained Authorization
- **Când**: Dacă ajungem la roluri complexe (owner, manager, sales, service, accountant) cu permisiuni per-action
- **Acum**: Supabase RLS + `user_roles` cu 3 roluri e suficient

---

## NU recomandăm (acum)

| Tool | De ce nu | Când ar fi relevant |
|------|----------|-------------------|
| **Casbin** (RBAC) | Avem deja `user_roles` + RLS. 3 roluri = simplu | Dacă ajungem la 10+ roluri cu permisiuni granulare |
| **Keycloak** (Auth) | Supabase Auth face totul (JWT, MFA, SSO) | Dacă avem SSO enterprise cu Active Directory |
| **Elasticsearch** | Overkill pentru volum mic | Dacă Meilisearch nu mai face față (100k+ records) |
| **Erxes** (CRM) | Construim CRM-ul nostru custom | Doar ca inspirație, nu integrare |

---

## Ordine de Prioritate Recomandată

1. **PDF Generation** (react-pdf/pdfme) — contracte + facturi export
2. **VIN Decoder** — auto-fill la adăugare mașină
3. **e-Factura / ANAF SPV** — obligatoriu legal
4. **Novu / Chatwoot** — comunicare cu clienții
5. **Curs BNR** — conversie EUR/RON
6. **Plausible** — tracking lead sources
7. **Cal.com** — booking online
8. **Meilisearch** — când inventarul crește
