# Notes Section Redesign — Design Spec

**Date:** 2026-03-26
**Status:** Approved

## Goal

Redesign the Notes tab on Customer Details page for sales agent workflow: fast note-taking after calls, quick scanning of recent notes, clean chat-style feed with hover actions.

## Files Modified

- `src/pages/customers/CustomerDetailsPage.tsx` — Notes tab content (lines ~1718-1842)

No new files or components. All changes within existing Notes tab section.

## Design

### Layout (top to bottom)
1. **Compact input** — collapsed single-line, expands on focus
2. **Separator** — thin border between input and feed
3. **Notes feed** — chronological descending (newest first), chat-style

### Input Behavior

**Collapsed state:**
- Single line: `"Scrie o notă..."` placeholder
- Border `border-border/60`, rounded-md, `h-10` height
- Click/focus → expands

**Expanded state (on focus):**
- Textarea 3 rows, border-primary ring
- Footer row: character counter `0/2000` left, buttons right
- Buttons: "Anulează" (`variant="ghost" size="xs"`) + "Adaugă" (`variant="default" size="xs"`)
- "Adaugă" disabled when empty
- Ctrl+Enter submits
- Clicking outside or "Anulează" collapses back

**On submit:**
- Note appears first in feed
- Input collapses back to single-line
- Toast: "Notă adăugată"

### Note Card

Each note is a simple card with minimal chrome:

```
Autor Bold · acum 2h                    [hover: ✏️ 🗑️]
Text nota care poate fi pe mai multe
randuri si se afiseaza whitespace-pre-line...
```

**Structure:**
- Container: `rounded-md border border-border/40 p-3 group hover:border-border/80 transition-colors`
- **Header row**: `flex items-center justify-between`
  - Left: `text-sm` — `<span className="font-medium">{author}</span>` · `<span className="text-muted-foreground">{relative date}</span>`
  - If edited: `(editat)` after date in muted text
  - Right: hover actions (hidden by default, visible on `group-hover`)
- **Body**: `text-sm mt-1.5 whitespace-pre-line break-words`

**Hover actions (desktop):**
- `opacity-0 group-hover:opacity-100 transition-opacity`
- Two icon buttons: Pencil (`h-7 w-7 ghost`) + Trash2 (`h-7 w-7 ghost text-destructive`)
- Only visible for notes authored by current user

**Mobile:**
- Actions always visible (no hover on touch) — use `sm:opacity-0 sm:group-hover:opacity-100`

### Edit Inline

When user clicks Pencil:
- Note text becomes Textarea (3 rows, pre-filled)
- Header stays visible (author + date)
- Footer: "Anulează" (`ghost xs`) + "Salvează" (`default xs`)
- Escape or "Anulează" cancels
- On save: toast "Notă actualizată", badge "(editat)" appears

### Delete Confirmation

When user clicks Trash2:
- AlertDialog opens:
  - Title: "Ștergi nota?"
  - Description: "Această acțiune nu poate fi anulată."
  - Buttons: "Anulează" + "Șterge" (destructive)
- On confirm: toast "Notă ștearsă"

### Empty State

- Icon: MessageSquare (centered, `h-12 w-12 text-muted-foreground/40`)
- Text: "Nicio notă pentru acest client."
- No "Add first note" CTA (the input above is obvious enough)

### Date Formatting

Use relative dates for recent, absolute for older:
- < 1 min: "acum"
- < 60 min: "acum Xm"
- < 24h: "acum Xh"
- < 7 days: "luni, 14:30" (day name + time)
- Same year: "25 mar, 14:30"
- Different year: "25 mar 2025, 14:30"

### What's NOT Changing

- Database schema (customer_notes table) — stays as-is
- Hooks (addNote, updateNote, deleteNote mutations) — stays as-is
- Permissions (only author can edit/delete) — stays as-is
- Note counter badge in sidebar — stays as-is (circle badge)
- No attachments/photos on notes — text only
- No KPI cards on Notes tab
