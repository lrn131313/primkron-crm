# Admin Panel — Instrucțiuni pentru Main Terminal

## 1. Rute noi în App.tsx

Adaugă aceste importuri și rute alături de cele existente pentru admin:

```tsx
// Importuri noi
import AdminAuditLog from '@/pages/admin/AdminAuditLog';
import AdminSettings from '@/pages/admin/AdminSettings';
import AdminReports from '@/pages/admin/AdminReports';
import AdminDealerDetail from '@/pages/admin/AdminDealerDetail';

// Rute noi (în interiorul layout-ului AdminLayout)
<Route path="/admin/audit" element={<AdminAuditLog />} />
<Route path="/admin/settings" element={<AdminSettings />} />
<Route path="/admin/reports" element={<AdminReports />} />
<Route path="/admin/dealers/:id" element={<AdminDealerDetail />} />
```

## 2. Nav items noi în AdminLayout.tsx

Adaugă 3 nav items + importuri icoane:

```tsx
// Import icoane noi (adaugă la importurile din lucide-react existente)
import { BarChart3, Settings2, ScrollText } from 'lucide-react';

// Adaugă în array-ul de nav items, după "Funcționalități":
{ label: 'Rapoarte', href: '/admin/reports', icon: BarChart3 },
{ label: 'Setări', href: '/admin/settings', icon: Settings2 },
{ label: 'Audit Log', href: '/admin/audit', icon: ScrollText },
```

## 3. Migrații SQL de aplicat

Două migrații noi, în ordine:

```bash
# 1. Admin audit log
supabase db push --include-migrations 20260313200000_create_admin_audit_log.sql

# 2. System settings
supabase db push --include-migrations 20260313210000_create_system_settings.sql

# SAU push all:
supabase db push
```

### Ce fac migrațiile:
- **admin_audit_log** — tabel append-only pentru jurnal acțiuni admin (RLS: doar saas_admin read/insert, admin_id = auth.uid())
- **system_settings** — key-value config cu 6 setări default (trial days, max users, max cars, platform name, support email, maintenance mode). Read pentru toți autentificații, write doar saas_admin. Trigger moddatetime pe updated_at.

## 4. Regenerare types

După aplicarea migrațiilor:

```bash
supabase gen types typescript --project-id YOUR_PROJECT_REF > src/integrations/supabase/types.ts
```

## 5. Fișiere noi create (referință)

### Pagini:
- `src/pages/admin/AdminAuditLog.tsx` — jurnal acțiuni admin cu filtre, search, paginare
- `src/pages/admin/AdminSettings.tsx` — editor setări sistem (inline save pe blur)
- `src/pages/admin/AdminReports.tsx` — rapoarte cross-dealership (7 KPI, chart, tabel performanță)
- `src/pages/admin/AdminDealerDetail.tsx` — detaliu dealer (/admin/dealers/:id) cu 4 taburi

### Hook:
- `src/hooks/useAdminData.ts` — toate query-urile și mutațiile admin (10 queries, 8 mutations)

### Migrații (aplică în ordine):
- `supabase/migrations/20260313200000_create_admin_audit_log.sql`
- `supabase/migrations/20260313210000_create_system_settings.sql`
- `supabase/migrations/20260313220000_skip_dealership_for_saas_admin.sql`

## 6. Dependențe

Nicio dependență nouă. Totul folosește ce e deja instalat:
- recharts (pentru chart-ul din AdminReports)
- @tanstack/react-query
- shadcn/ui components
- date-fns + locale ro

## 7. Bugfix: saas_admin login crea dealership

**Problema:** La login ca saas_admin, RPC-ul `create_owner_dealership` era apelat și crea un dealership inutil pe numele adminului.

**Fix aplicat (2 locuri):**
- **Migrație `20260313220000`** — RPC-ul verifică acum dacă userul are rol `saas_admin` în `user_roles` și returnează `NULL` fără a crea nimic
- **`src/pages/Index.tsx`** — când RPC returnează `null`, face `refreshProfile()` (reîncarcă rolul) în loc de force sign-out. La următorul ciclu, guard-ul `role === 'saas_admin'` prinde și redirecționează la `/dashboard`

## Status

Toate fișierele compilează clean (tsc --noEmit zero erori).
Toate review-urile Gemini procesate, fix-urile aplicate.
