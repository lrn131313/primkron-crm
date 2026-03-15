# Claude Handoff - Current Local Changes

Acest fisier descrie doar modificarile care exista acum local in proiect.
Nu include schimbari intermediate sau revert-uri.

## Regula de lucru

- S-a lucrat doar local.
- Nu s-a facut commit.
- Nu s-a facut push.
- Nu s-a facut deploy.

## Dashboard

### KPI-uri dashboard

Fisier:
- `D:\PROJECTS\CRM\dealership-companion\src\components\dashboard\StatsCards.tsx`

Ce este acum implementat:
- KPI-urile nu mai depind de un singur RPC fragil pentru tot dashboard-ul.
- Valorile sunt calculate direct din tabelele reale Supabase prin React Query.
- Ordinea KPI-urilor este:
  - `Masini Disponibile`
  - `Lead-uri Active`
  - `Task-uri Restante`
  - `Test Drive Azi`
  - `Vanzari Luna`
  - `Valoare Pipeline`
- `Lead-uri Active` duce la:
  - `/customers?leadStatus=nou,activ,de_recontactat`
- `Task-uri Restante` duce la:
  - `/tasks?scope=overdue`
- `Test Drive Azi` duce la:
  - `/test-drives?date=today`
- KPI-urile pentru vanzari/pipeline folosesc date reale din:
  - `contracts`
  - `sales_pipeline`
  - `test_drives`
  - `tasks`
  - `customers`
  - `cars`

### Dashboard layout

Fisier:
- `D:\PROJECTS\CRM\dealership-companion\src\pages\Dashboard.tsx`

Ce este acum implementat:
- A fost eliminata a doua sectiune de task-uri (`DashboardTasksWidget`).
- Dashboard-ul foloseste o singura zona de task-uri.

## Filtre si navigare

### Clienti

Fisier:
- `D:\PROJECTS\CRM\dealership-companion\src\pages\customers\CustomersIndex.tsx`

Ce este acum implementat:
- Pagina citeste query param-ul `leadStatus`.
- KPI-ul `Lead-uri Active` poate deschide lista de clienti deja filtrata.

### Task-uri

Fisier:
- `D:\PROJECTS\CRM\dealership-companion\src\pages\tasks\TasksIndex.tsx`

Ce este acum implementat:
- Pagina citeste query param-ul `scope=overdue`.
- Filtrul pentru restante este aplicat automat la intrare.
- Logica actuala include si task-uri vechi/legacy care pot avea status `overdue`.

### Test drive-uri

Fisier:
- `D:\PROJECTS\CRM\dealership-companion\src\pages\test-drives\TestDrivesIndex.tsx`

Ce este acum implementat:
- Pagina citeste query param-ul `date=today`.
- KPI-ul `Test Drive Azi` deschide lista deja filtrata pe ziua curenta.

## Fix-uri task status

Problema rezolvata:
- Unele task-uri aveau in DB status legacy `overdue`.
- UI-ul afisa uneori status gol sau comportament inconsistent pentru aceste task-uri.

Fisiere:
- `D:\PROJECTS\CRM\dealership-companion\src\hooks\useTasks.ts`
- `D:\PROJECTS\CRM\dealership-companion\src\components\tasks\TaskStatusBadge.tsx`
- `D:\PROJECTS\CRM\dealership-companion\src\components\tasks\TasksList.tsx`
- `D:\PROJECTS\CRM\dealership-companion\src\components\tasks\TasksKanban.tsx`
- `D:\PROJECTS\CRM\dealership-companion\src\components\tasks\TaskDetailsSheet.tsx`
- `D:\PROJECTS\CRM\dealership-companion\src\components\tasks\TaskFormDialog.tsx`
- `D:\PROJECTS\CRM\dealership-companion\src\pages\tasks\TaskDetailPage.tsx`
- `D:\PROJECTS\CRM\dealership-companion\src\pages\tasks\TaskFormPage.tsx`

Ce este acum implementat:
- Exista normalizare pentru statusul legacy `overdue`.
- In UI, task-urile legacy sunt tratate coerent in liste, badge-uri, kanban, detail si form.
- Filtrarea task-urilor include corect scenariul legacy.

## Tooling

### Biome

Fisiere:
- `D:\PROJECTS\CRM\dealership-companion\biome.json`
- `D:\PROJECTS\CRM\dealership-companion\package.json`
- `D:\PROJECTS\CRM\dealership-companion\package-lock.json`

Ce este acum implementat:
- Biome este instalat local in proiect.
- Scripturi disponibile:
  - `npm run biome:check`
  - `npm run biome:write`
- ESLint nu a fost scos.
- Biome este pregatit pentru folosire graduala, in paralel cu ESLint.

## Verificari facute

Verificat local:
- `npm run build` trece pe starea curenta.

## Observatie utila pentru testare automata

- Login-ul normal in Playwright este blocat de Turnstile/captcha.
- Pentru testare automata autentificata s-a confirmat ca merge folosirea unei sesiuni Supabase injectate in browser.
- Nu sunt salvate in proiect credentiale sau secrete noi pentru asta.
