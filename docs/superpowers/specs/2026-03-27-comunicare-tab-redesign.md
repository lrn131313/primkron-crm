# Comunicare Tab Redesign

**Date:** 2026-03-27
**Status:** Approved
**Scope:** Customer detail page — Communication tab

## Summary

Redesign the Comunicare tab on the customer detail page to match the design patterns of sibling tabs (Note, Sarcini), fix critical React bugs, add missing CRM fields (edit, call duration, interaction date), deduplicate dialog code, and implement optimistic updates.

## Current Problems

1. **Card wrapper inconsistency** — Comunicare uses `<Card>` but Note/Sarcini don't
2. **autoOpen logic in render** — causes React state-update-during-render warnings
3. **Duplicated dialog** — same form exists inline + as `LogCommunicationDialog`
4. **No delete confirmation** — instant delete without AlertDialog
5. **No edit capability** — must delete and recreate to fix a typo
6. **Wrong timestamp displayed** — shows `created_at` (when logged) instead of `started_at` (when interaction happened)
7. **Call duration not exposed** — DB has `duration_seconds` but form/UI don't use it
8. **Button sizing** — h-7 text-xs (28px/12px) instead of h-8 text-sm (32px/14px)
9. **Badge sizing** — status badge text-[10px], too small

## Design Decisions

### Layout
- Remove `<Card>` wrapper — use bare `div` with `space-y-4`, same as NotesTab
- Log entries: card style with `border-border/60`, hover edit/delete actions (same as NoteCard)
- Channel filter pills: h-8 text-sm (matching design system)
- Empty state: centered icon + text (matching Note/Sarcini pattern)

### Dialog (Add + Edit — single component)
`LogCommunicationDialog` becomes the single reusable dialog for both add and edit.

**Fields:**
| Field | Type | Required | Notes |
|-------|------|----------|-------|
| Canal | Select (6 options) | Yes | Telefon, SMS, Email, WhatsApp, În persoană, Altele |
| Direcție | Select (2 options) | Yes | Primit, Trimis |
| Subiect | Input text | No | Max 200 chars |
| Detalii / Rezumat | Textarea | No | Max 2000 chars |
| Status | Select (6 options) | Yes | Finalizat, Programat, Eșuat, Fără răspuns, Ocupat, Anulat |
| Durată (min) | Input number | No | **Only visible when canal = Telefon**. Stored as `duration_seconds` (×60) |
| Data interacțiunii | DateTimePicker | Yes | Default: now. Maps to `started_at` column |

**Dialog sizing:** `sm:max-w-md`, all inputs h-8, all text text-sm (14px), buttons h-8.

**Title:** "Log Comunicare" (add) / "Editează Comunicare" (edit)

### Log Entry Card
```
┌─────────────────────────────────────────────────┐
│ 📞 Telefon · Trimis    [Finalizat]    ✏️ 🗑️   │
│ Subiect comunicare                    (hover)   │
│ Rezumatul conversației...                       │
│ ─────────────────────────────────────────────── │
│ Ion Popescu          12 Mar 2026, 14:30  5 min  │
└─────────────────────────────────────────────────┘
```
- Channel icon + direction arrow (left)
- Channel label · Direction label + Status badge (center)
- Hover actions: edit (Pencil) + delete (Trash2) — right, `opacity-0 group-hover:opacity-100`
- Subject (if present): text-sm font-medium
- Body preview: text-sm text-muted-foreground, line-clamp-2
- Footer separator + agent name (left) + `started_at` date (center-right) + duration if present (right)
- Card: `border border-border/60 hover:border-border hover:shadow-sm rounded-md px-3 py-3`

### Delete Confirmation
AlertDialog identical to NotesTab:
- Title: "Ștergi comunicarea?"
- Description: "Această acțiune nu poate fi anulată."
- Buttons: Anulează / Șterge (destructive)

### Edit Flow
- Click pencil icon → opens `LogCommunicationDialog` with pre-filled data
- New mutation `updateLog` in `useCommunicationLogs` hook
- Updates: channel, direction, subject, body_preview, status, duration_seconds, started_at

### Optimistic Updates
TanStack Query optimistic updates on:
- **addLog**: Insert at top of list immediately, rollback on error
- **deleteLog**: Remove from list immediately, rollback on error
- **updateLog**: Replace in list immediately, rollback on error

Pattern:
```ts
onMutate: async (newLog) => {
  await queryClient.cancelQueries({ queryKey });
  const previous = queryClient.getQueryData(queryKey);
  queryClient.setQueryData(queryKey, (old) => /* optimistic state */);
  return { previous };
},
onError: (_err, _vars, context) => {
  queryClient.setQueryData(queryKey, context?.previous);
},
onSettled: () => {
  queryClient.invalidateQueries({ queryKey });
},
```

### autoOpen Fix
Move from render body to `useEffect`:
```tsx
useEffect(() => {
  if (autoOpen && !isDialogOpen) {
    handleOpenDialog();
    onAutoOpenHandled?.();
  }
}, [autoOpen]);
```

## Files to Modify

| File | Change |
|------|--------|
| `src/components/customers/CustomerCommunicationTab.tsx` | Full rewrite — remove Card, deduplicate dialog, add edit/delete confirm, new entry layout |
| `src/hooks/useCommunicationLogs.ts` | Add `updateLog` mutation, optimistic updates on all 3 mutations |
| `src/pages/customers/CustomerDetailsPage.tsx` | Match TabsContent className to sibling tabs (add `px-4 pb-4 mt-0`) |

## No DB Changes Required
All needed columns already exist: `started_at`, `duration_seconds`, `updated_at`, `subject`, `body_preview`, `status`, `channel`, `direction`.

## Out of Scope
- Follow-up task creation from dialog (kept separate per user decision)
- Outcome dropdown (text libre in Detalii)
- Attachments, sentiment, cost tracking
- Channel-specific statuses
- Quick templates
