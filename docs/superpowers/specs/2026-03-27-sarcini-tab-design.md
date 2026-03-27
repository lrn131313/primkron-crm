# Sarcini Tab — Customer Detail Page

## Overview
Redesign the Sarcini (Tasks) tab on the customer detail page to match the visual style of the Notes and Info tabs — gradient card wrapper, inline quick-add, grouped feed, hover actions.

## Architecture

### Component: `TasksTab.tsx`
Extract from inline CustomerDetailsPage (~250 lines) into `src/components/customers/TasksTab.tsx`.

**Props:**
```tsx
interface TasksTabProps {
  customerId: string;
  enabled: boolean; // lazy loading — only fetch when tab is active
}
```

### Data Source
- Reuse existing `useTasks({ customerId, status: ['pending', 'completed', 'cancelled'] })`
- Filter/group client-side: overdue → today → upcoming → completed

## Layout

### Gradient Card Wrapper
```
rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5
```

### Header
- Icon: `ClipboardList` (lucide) + "Sarcini" title + active count badge (circle, primary bg)
- Right: "Sarcină completă" button (opens existing TaskFormDialog with `related_customer_id` pre-filled)

### Inline Quick-Add
Collapsed state (single-line, like Notes):
```
+ Adaugă sarcină rapidă...
```
Expanded state (on click):
- Title input (text, required)
- Row: priority select (Scăzut/Mediu/Urgent) + due date picker + assignee select
- Buttons: Anulează (ghost xs) + Salvează (primary xs)
- Default: priority=medium, due=today, assignee=current user

### Active Tasks Feed
Grouped by temporal proximity with colored section headers:

**Întârziate (n)** — red text, red left border on cards
- Tasks where `due_date < today` and status !== completed/cancelled

**Astăzi (n)** — blue text, blue left border
- Tasks where `due_date === today`

**Programate (n)** — gray text, no left border accent
- Tasks where `due_date > today` or `due_date === null`

### Task Row (Two-line + hover actions)
```
┌─────────────────────────────────────────────────────┐
│ ○  Sună clientul pentru ofertă GLC      [Urgent]  ✏🗑│
│    Întârziat cu 2 zile · Follow-up · DSADA Owner    │
└─────────────────────────────────────────────────────┘
```

**Line 1:**
- Circular checkbox (click = complete, optimistic UI)
- Task title (text-sm font-medium, truncated)
- Priority badge (colored: red=Urgent, amber=Mediu, green=Scăzut)
- Hover actions: edit (Pencil) + delete (Trash2) — `sm:opacity-0 sm:group-hover:opacity-100`

**Line 2 (indented under title):**
- Due date relative (red if overdue, blue if today, gray otherwise)
- Separator `·`
- Task type (Follow-up, Document, Inspecție, etc.)
- Separator `·`
- Agent name

**Card styling:**
- `bg-background rounded-md border border-border/60 p-3 hover:border-border hover:shadow-sm transition-all`
- Overdue: `border-l-3 border-l-destructive`
- Today: `border-l-3 border-l-primary`
- Spacing between cards: `space-y-3`

**Click on card:** Opens TaskViewDialog with full details.

### Completed Section
Collapsed by default:
```
▶ Finalizate (4)
```
Expanded (click to toggle):
- Cards: dimmed (opacity-60), bg-muted/30, strikethrough title
- Checkbox filled green with checkmark
- Only show relative completion date (acum 2 zile)
- No hover actions (or just "Redeschide" on hover)

### Empty State
When no tasks:
```
Nicio sarcină pentru acest client.
Adaugă prima sarcină folosind câmpul de mai sus.
```

## Interactions

### Complete Task
- Click checkbox → optimistic update → strike through + move to Completed
- Toast: "Sarcină finalizată" with Undo action

### Delete Task
- Click trash → AlertDialog confirmation (like Notes)
- "Sigur doriți să ștergeți această sarcină?"

### Edit Task
- Click pencil → opens TaskFormDialog in edit mode

### View Task Details
- Click anywhere on card (except checkbox/actions) → opens TaskViewDialog

### Quick-Add Submit
- Enter key or click Salvează
- Creates task with `related_customer_id`, selected priority/due/assignee
- Clears input, new task appears in correct group
- For complex tasks (description, recurrence, linked car): use "Sarcină completă" button

## Priority Colors
| Priority | Badge bg | Badge text | Border-left |
|----------|----------|------------|-------------|
| Urgent (high) | bg-red-50 | text-red-600 | border-l-red-500 |
| Mediu (medium) | bg-amber-50 | text-amber-600 | — |
| Scăzut (low) | bg-green-50 | text-green-600 | — |

Note: border-left accent only on overdue (red) and today (blue), not based on priority.

## Due Date Display
| Condition | Text | Color |
|-----------|------|-------|
| Overdue by N days | "Întârziat cu N zile" | text-destructive font-medium |
| Overdue by 1 day | "Ieri" | text-destructive font-medium |
| Due today | "Astăzi" | text-primary font-medium |
| Due tomorrow | "Mâine" | text-muted-foreground |
| Due within 7 days | Day name (Luni, Marți...) | text-muted-foreground |
| Due later | "dd MMM" (28 Mar) | text-muted-foreground |
| No due date | "Fără termen" | text-muted-foreground italic |

Uses existing `formatRelativeDate` from utils.ts (extend if needed for task-specific labels).

## Design Tokens (from DESIGN-SYSTEM.md)
- Vertical spacing: `space-y-5` (20px) between major sections
- Card spacing: `space-y-3` (12px) between task cards
- Card padding: `p-3` internal
- Gradient wrapper: `p-5`
- Button sizes: `xs` (32px) for all buttons
- Border radius: `rounded-md` (6px) on cards, `rounded-xl` on wrapper
- Hover: `hover:border-border hover:shadow-sm transition-all`

## Bugs to Fix (from Codex review)
1. Edit task drops extra assignees — save all, not just `assigned_to[0]`
2. Multi-assignee creation non-atomic — handle partial failures
3. Bulk actions inconsistent — use `Promise.allSettled` for both
4. `selectedTaskIds` not pruned after inline mutations

## Files to Create/Modify
- **CREATE**: `src/components/customers/TasksTab.tsx` (~250 lines)
- **MODIFY**: `src/pages/customers/CustomerDetailsPage.tsx` — replace inline Sarcini content with `<TasksTab>`
- **MODIFY**: `src/lib/utils.ts` — extend `formatRelativeDate` for task-specific labels if needed
