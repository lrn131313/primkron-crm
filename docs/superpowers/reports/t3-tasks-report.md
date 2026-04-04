# T3: Tasks Detail Page — Report

## Summary

Rewrote `TaskDetailPage.tsx` from old right-sidebar+tabs layout to L-frame architecture using shared `detail-pages` components. Added `in_progress` status, `task_notes` system, and 5-tab sidebar navigation.

## Shared Components Used

| Component | From | Purpose |
|-----------|------|---------|
| `DetailPageLayout` | `@/components/detail-pages` | L-frame skeleton: header + sidebar + KPIs + tabs |
| `DetailPageHeader` | `@/components/detail-pages` | Sticky header: back arrow, identity, status dropdown, actions |
| `useDetailPageTabs` | `@/components/detail-pages` | Hash-based tab navigation (`#info`, `#comments`, etc.) |
| `kpiColors` | `@/components/detail-pages` | Shared KPI color presets (blue, rose, emerald, amber, etc.) |
| `KPICardConfig`, `SidebarSection`, `StatusOption`, `HeaderAction` | `@/components/detail-pages` | Type interfaces |

## Files Modified

| File | Lines | Change |
|------|-------|--------|
| `src/pages/tasks/TaskDetailPage.tsx` | 700 | Full rewrite to L-frame with shared components |
| `src/hooks/useTasks.ts` | +2 | Added `in_progress` to `TASK_STATUSES`, updated `normalizeTaskStatus` |
| `src/components/tasks/TaskStatusBadge.tsx` | +2 | Added `blue` color class for `in_progress` |
| `src/lib/queryKeys.ts` | +1 | Added `taskNotes` query key |
| `src/integrations/supabase/types.ts` | +30 | Added `task_notes` table types |

## Files Created

| File | Lines | Purpose |
|------|-------|---------|
| `src/hooks/useTaskNotes.ts` | 192 | CRUD hook with optimistic updates + activity logging |
| `src/components/tasks/TaskNotesTab.tsx` | 249 | Notes tab UI (cloned from CarNotesTab pattern) |
| `supabase/migrations/20260405100000_create_task_notes.sql` | 82 | task_notes table + RLS + trigger |

## Total: ~1141 lines new/rewritten

## Architecture

- **Header**: `DetailPageHeader` — back to `/tasks`, priority badge, title, overdue badge, status dropdown (4 statuses), "Finalizează" primary action, Acțiuni dropdown (Editează/Reatribuie/Șterge)
- **Sidebar**: 1 section "General" — Info, Comentarii, Atașamente, Note, Activitate (with badge counts)
- **KPIs**: Zile rămase, Prioritate, Status, Nr. comentarii (config-driven via `kpiConfigs`)
- **Tabs**: Info (details+assignment+linked entities), Comentarii, Atașamente, Note, Activitate
- **Overdue**: Computed (`useMemo` from `due_date < today`), NOT a settable status. Shown as destructive badge + alert banner.
- **Permissions**: `computeTaskPermissions` controls edit/complete/delete/RPC visibility

## Migrations

| Migration | Status | Notes |
|-----------|--------|-------|
| `20260405100000_create_task_notes.sql` | **NOT PUSHED** | Supabase CLI not linked. File ready, needs `supabase link` + `supabase db push`. |

No migration needed for `in_progress` — DB enum already had it since initial migration.

## Deferred

- **Migration push**: `task_notes` table not yet in production DB. Notes tab gracefully handles 404 (shows empty state).
- **Reatribuie action**: Currently routes to edit page. Future: dedicated reassignment dialog.

## Verification

- `tsc --noEmit`: zero errors
- Browser (Playwright): L-frame renders correctly, all 5 tabs work, sidebar navigation works, KPIs display correctly
- Console: zero errors from task code (only pre-existing CORS BNR + expected task_notes 404)
