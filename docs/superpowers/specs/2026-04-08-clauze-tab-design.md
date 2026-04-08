# Clauze Tab — Design Spec (IMPLEMENTED)

## Goal

Add a "Clauze" (clauses) tab to the contract detail page (`DocumentDetailPage`). Allows dealership users to manage custom/additional contract clauses per contract — supplementary terms beyond the hardcoded PDF template (Cap. I–XI in `cvcs.html`).

## Scope

- Per-contract clause CRUD (add, edit, delete, reorder)
- No dealership-level clause library (future V2)
- No PDF integration yet (clauses are stored but not rendered in PDF — future)

## Data Model

### New table: `contract_clauses`

```sql
CREATE TABLE contract_clauses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

**Indexes:** `contract_id + sort_order`, `dealership_id`

**RLS:** Per dealership (same pattern as `contract_notes`). SELECT/INSERT/UPDATE/DELETE for dealership members. No UPDATE/DELETE on other dealerships' rows.

**Trigger:** Auto-update `updated_at`.

## Architecture

Clone the `ContractNotes` pattern exactly:

| Layer | Notes pattern | Clauses equivalent |
|-------|--------------|-------------------|
| Hook | `useContractNotes.ts` | `useContractClauses.ts` |
| Component | `ContractNotesTab.tsx` | `ContractClausesTab.tsx` |
| Query key | `queryKeys.contractNotes()` | `queryKeys.contractClauses()` |

### Hook: `useContractClauses`

- Query: fetch all clauses for a contract, ordered by `sort_order` ASC
- Mutations: `addClause(title, body)`, `updateClause(id, title, body)`, `deleteClause(id)`, `reorderClauses(orderedIds)`
- Optimistic updates for add/delete
- Activity logging via `logActivity()`

### Component: `ContractClausesTab`

- Card with gradient header (matching other tabs)
- "Adaugă clauză" button top-right
- Each clause: title (bold), body (text), author + timestamp, edit/delete actions
- Inline edit mode (title input + body textarea)
- Delete confirmation dialog
- Drag-to-reorder via sort_order (simple up/down arrows, not drag library — YAGNI)
- Empty state: shield icon + "Nu există clauze suplimentare."

### Integration in `DocumentDetailPage`

- Add `'clauze'` to `VALID_TABS`
- Add sidebar item: `{ id: 'clauze', label: 'Clauze', Icon: FileText }` (or `Scale` icon)
- Add tab content panel with `<ContractClausesTab>`
- Count badge on sidebar showing clause count

## Files to Create

1. `supabase/migrations/20260408120000_contract_clauses.sql`
2. `src/hooks/useContractClauses.ts`
3. `src/components/documents/ContractClausesTab.tsx`

## Files to Edit

1. `src/pages/contracts/DocumentDetailPage.tsx` — add tab
2. `src/lib/queryKeys.ts` — add `contractClauses` key
3. `src/integrations/supabase/types.ts` — regenerate or manually add type

## UI Text (Romanian)

- Tab label: "Clauze"
- Add button: "Adaugă clauză"
- Title placeholder: "Titlul clauzei"
- Body placeholder: "Textul clauzei..."
- Delete dialog: "Sigur vrei să ștergi această clauză?"
- Empty state: "Nu există clauze suplimentare pentru acest contract."
- Toast success: "Clauza a fost adăugată/actualizată/ștearsă."

## Testing

- `tsc --noEmit` clean
- Browser: add, edit, delete, reorder clauses on a contract
- Verify RLS: clauses only visible within dealership
- Console: zero errors
