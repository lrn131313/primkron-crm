# Task Dialog — 14px Font Uniformity

## Problem
The "Sarcină Nouă" dialog has inconsistent font sizes. Some elements use `text-xs` (12px), others use `text-sm` (14px). Everything should be uniformly **14px (`text-sm`)**.

## Root Cause
The `compact` prop was incorrectly applying `text-xs` on labels and inputs. The intent of compact mode should be **smaller height (h-8/32px)** but **same font size (14px/text-sm)**.

## Current State (compact mode)

| Element | Current font | Should be |
|---------|-------------|-----------|
| Labels (FormLabel) | `text-xs` (12px) | `text-sm` (14px) — FormLabel default |
| Title input | `text-xs` (12px) | `text-sm` (14px) — Input default |
| Description textarea | `text-xs` (12px) | `text-sm` (14px) — Textarea default |
| Status/Priority/Tip selects | `text-xs` (12px) | `text-sm` (14px) |
| DateTimePicker trigger | `text-xs` (12px) | `text-sm` (14px) |
| Agent combobox button | `text-xs` (12px) | `text-sm` (14px) |
| Agent dropdown items | `text-sm` (14px) | `text-sm` (14px) ✓ |
| Legături text | `text-xs` (12px) | `text-sm` (14px) |
| Client combobox button | `text-xs` (12px) | `text-sm` (14px) |
| Mașină combobox button | `text-xs` (12px) | `text-sm` (14px) |
| Dialog footer buttons | `size="sm"` (14px) | `size="sm"` (14px) ✓ |

## Fix Strategy
Remove all `text-xs` overrides from compact mode. Compact should only control:
- **Height**: `h-8` (32px) on inputs, selects, buttons — keeps the dialog dense
- **Layout**: 3-column grid for Status/Priority/Tip, 2-column for Date/Agent and Client/Mașină
- **Spacing**: `space-y-3` and `gap-3` (not `gap-4`)
- **Description**: 2 rows instead of 3, `min-h-[56px]`

Font size stays at the default 14px (`text-sm`) everywhere.

## Files to Modify
1. `src/components/tasks/TaskFormFields.tsx` — remove `text-xs` from all compact conditionals, keep only `h-8`
2. `src/components/ui/date-time-picker.tsx` — className prop passes `h-8` only (no text-xs)
3. `src/components/tasks/TaskFormDialog.tsx` — verify footer buttons and title are 14px

## Verification
After fix, open the dialog and inspect every element — all text should be 14px (text-sm), all interactive elements should be 32px height (h-8).
