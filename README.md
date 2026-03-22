# Primkron CRM

CRM complet pentru dealership-uri auto. Gestionare inventar, clienti, pipeline vanzari, test drive-uri, service auto, contracte si rapoarte.

## Stack

- **Frontend:** React + TypeScript + Vite + Tailwind CSS + shadcn/ui
- **Backend:** Supabase (PostgreSQL + Auth + Storage + Edge Functions)
- **Data fetching:** TanStack Query
- **Deploy:** Vercel (app.primkron.ro)

## Setup local

```bash
npm install
cp .env.example .env.local
# Editeaza .env.local cu cheile Supabase
npm run dev
```

## Teste

```bash
npx playwright test          # E2E
k6 run tests/load/smoke.js   # Load
bash tests/security/zap-baseline.sh  # Security
node tests/monkey/run-monkey.js      # Monkey
```
