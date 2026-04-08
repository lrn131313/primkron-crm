# Duplicate Customer Detection — Design Specification

## Overview

Detect potential duplicate customers when adding or editing a customer. Show a popup with matches and let the user choose: navigate to existing customer or continue with creation/edit.

## Trigger Points

1. **ADD customer** — after form validation passes, before Supabase insert
2. **EDIT customer** — after form validation passes, before Supabase update (exclude current customer from results)
3. **CustomerFormDialog** (quick-add from other modules) — same as ADD

## Matching Strategy

### Tier 1 — Exact Match (high confidence)
| Field | Type | Applies To |
|-------|------|-----------|
| `cnp` | exact (case-insensitive, trimmed) | individual |
| `cui` | exact (case-insensitive, trimmed) | business |
| `email` | exact (case-insensitive, trimmed) | both |
| `phone` | normalized exact (strip spaces, dashes, country prefix) | both |
| `representative_cnp` | exact (case-insensitive, trimmed) | business |

### Tier 2 — Fuzzy Match (medium confidence)
| Field | Method | Threshold | Applies To |
|-------|--------|-----------|-----------|
| `first_name` + `last_name` | pg_trgm `%` operator | similarity_threshold = 0.4 | individual |
| `company_name` | pg_trgm `%` operator | similarity_threshold = 0.5 | business |

### Matching Rules
- Tier 1 match on CNP/CUI → **strong duplicate** (show first, highlighted)
- Tier 1 match on email/phone → **probable duplicate**
- Tier 2 match (name similarity) alone → only show if combined with at least one Tier 1 match on a different field (prevents false positives from common names)
- On EDIT: exclude `customer.id` from results
- Scope: same `dealership_id`, same `customer_type`, `deleted_at IS NULL`
- **Cross-type matching disabled** — individual matches only against individual, business against business

### Phone Normalization
Strip: spaces, dashes, dots, parentheses. Remove leading `+40`, `0040`, or leading `0` to get a 9-digit core number. Compare core numbers.

**Note:** This assumes Romanian phone numbers. International numbers are stored as-is and matched by stripped digits only.

```sql
CREATE OR REPLACE FUNCTION normalize_phone(p text) RETURNS text AS $$
  SELECT CASE 
    WHEN p IS NULL OR trim(p) = '' THEN NULL
    ELSE (
      SELECT regexp_replace(
        regexp_replace(
          regexp_replace(p, '[^0-9]', '', 'g'),  -- strip non-digits
          '^(00)?40', ''                           -- strip country code (anchored to start)
        ),
        '^0', ''                                   -- strip leading 0
      )
    )
  END;
$$ LANGUAGE sql IMMUTABLE;
```

## Database Changes

### New RPC: `find_duplicate_customers`

```sql
CREATE OR REPLACE FUNCTION find_duplicate_customers(
  p_dealership_id UUID,
  p_customer_type TEXT,          -- 'individual' or 'business'
  p_first_name TEXT DEFAULT NULL,
  p_last_name TEXT DEFAULT NULL,
  p_company_name TEXT DEFAULT NULL,
  p_email TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL,
  p_cnp TEXT DEFAULT NULL,
  p_cui TEXT DEFAULT NULL,
  p_representative_cnp TEXT DEFAULT NULL,
  p_exclude_id UUID DEFAULT NULL -- for EDIT mode
) RETURNS TABLE (
  id UUID,
  customer_type TEXT,
  first_name TEXT,
  last_name TEXT,
  company_name TEXT,
  email TEXT,
  phone TEXT,
  cnp TEXT,
  cui TEXT,
  match_reasons TEXT[],          -- e.g. ['cnp', 'phone', 'name_similar']
  match_score NUMERIC            -- cumulative weight, higher = stronger match
) AS $$
DECLARE
  v_phone_normalized TEXT;
  v_user_dealership_id UUID;
BEGIN
  -- SECURITY: Validate caller owns the dealership
  SELECT dealership_id INTO v_user_dealership_id
  FROM profiles WHERE id = auth.uid();
  
  IF v_user_dealership_id IS DISTINCT FROM p_dealership_id THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  -- Validate customer_type
  IF p_customer_type NOT IN ('individual', 'business') THEN
    RAISE EXCEPTION 'Invalid customer_type: %', p_customer_type;
  END IF;

  v_phone_normalized := normalize_phone(p_phone);
  
  RETURN QUERY
  WITH candidates AS (
    SELECT c.id, c.customer_type, c.first_name, c.last_name, c.company_name,
           c.email, c.phone, c.cnp, c.cui,
           -- Exact matches
           (p_cnp IS NOT NULL AND p_cnp != '' AND c.cnp IS NOT NULL 
            AND lower(trim(c.cnp)) = lower(trim(p_cnp))) AS cnp_match,
           (p_cui IS NOT NULL AND p_cui != '' AND c.cui IS NOT NULL 
            AND lower(trim(c.cui)) = lower(trim(p_cui))) AS cui_match,
           (p_email IS NOT NULL AND p_email != '' AND c.email IS NOT NULL 
            AND lower(trim(c.email)) = lower(trim(p_email))) AS email_match,
           (v_phone_normalized IS NOT NULL AND v_phone_normalized != '' 
            AND c.phone_normalized IS NOT NULL
            AND c.phone_normalized = v_phone_normalized) AS phone_match,
           (p_representative_cnp IS NOT NULL AND p_representative_cnp != '' 
            AND c.representative_cnp IS NOT NULL
            AND lower(trim(c.representative_cnp)) = lower(trim(p_representative_cnp))) AS rep_cnp_match,
           -- Fuzzy matches (use similarity() for scoring, % operator used in pre-filter)
           (CASE WHEN p_customer_type = 'individual'
                 AND p_first_name IS NOT NULL AND p_last_name IS NOT NULL 
                 AND c.first_name IS NOT NULL AND c.last_name IS NOT NULL
                 THEN (similarity(lower(c.first_name), lower(p_first_name)) 
                       + similarity(lower(c.last_name), lower(p_last_name))) / 2.0
                 ELSE 0 END) AS name_sim,
           (CASE WHEN p_customer_type = 'business'
                 AND p_company_name IS NOT NULL AND c.company_name IS NOT NULL
                 THEN similarity(lower(c.company_name), lower(p_company_name))
                 ELSE 0 END) AS company_sim
    FROM customers c
    WHERE c.dealership_id = p_dealership_id
      AND c.customer_type = p_customer_type
      AND c.deleted_at IS NULL
      AND (p_exclude_id IS NULL OR c.id != p_exclude_id)
      -- Pre-filter: must match at least one criterion to avoid full table scan
      AND (
        (p_cnp IS NOT NULL AND p_cnp != '' AND c.cnp IS NOT NULL 
         AND lower(trim(c.cnp)) = lower(trim(p_cnp)))
        OR (p_cui IS NOT NULL AND p_cui != '' AND c.cui IS NOT NULL 
            AND lower(trim(c.cui)) = lower(trim(p_cui)))
        OR (p_email IS NOT NULL AND p_email != '' AND c.email IS NOT NULL 
            AND lower(trim(c.email)) = lower(trim(p_email)))
        OR (v_phone_normalized IS NOT NULL AND v_phone_normalized != '' 
            AND c.phone_normalized IS NOT NULL
            AND c.phone_normalized = v_phone_normalized)
        OR (p_representative_cnp IS NOT NULL AND p_representative_cnp != '' 
            AND c.representative_cnp IS NOT NULL
            AND lower(trim(c.representative_cnp)) = lower(trim(p_representative_cnp)))
        OR (p_customer_type = 'individual' 
            AND p_first_name IS NOT NULL AND p_last_name IS NOT NULL 
            AND c.first_name IS NOT NULL AND c.last_name IS NOT NULL
            AND c.first_name % p_first_name AND c.last_name % p_last_name)
        OR (p_customer_type = 'business' 
            AND p_company_name IS NOT NULL AND c.company_name IS NOT NULL
            AND c.company_name % p_company_name)
      )
  )
  SELECT 
    cd.id, cd.customer_type, cd.first_name, cd.last_name, cd.company_name,
    cd.email, cd.phone, cd.cnp, cd.cui,
    -- Build match_reasons array
    ARRAY_REMOVE(ARRAY[
      CASE WHEN cd.cnp_match THEN 'cnp' END,
      CASE WHEN cd.cui_match THEN 'cui' END,
      CASE WHEN cd.email_match THEN 'email' END,
      CASE WHEN cd.phone_match THEN 'phone' END,
      CASE WHEN cd.rep_cnp_match THEN 'representative_cnp' END,
      CASE WHEN cd.name_sim >= 0.4 THEN 'name_similar' END,
      CASE WHEN cd.company_sim >= 0.5 THEN 'company_similar' END
    ], NULL)::TEXT[] AS match_reasons,
    -- Cumulative score: exact matches worth more than fuzzy
    (
      (CASE WHEN cd.cnp_match THEN 1.0 ELSE 0 END) +
      (CASE WHEN cd.cui_match THEN 1.0 ELSE 0 END) +
      (CASE WHEN cd.email_match THEN 0.7 ELSE 0 END) +
      (CASE WHEN cd.phone_match THEN 0.7 ELSE 0 END) +
      (CASE WHEN cd.rep_cnp_match THEN 0.8 ELSE 0 END) +
      (CASE WHEN cd.name_sim >= 0.4 THEN cd.name_sim * 0.3 ELSE 0 END) +
      (CASE WHEN cd.company_sim >= 0.5 THEN cd.company_sim * 0.3 ELSE 0 END)
    ) AS match_score
  FROM candidates cd
  -- Filter: name-only matches without any exact match are too noisy
  WHERE cd.cnp_match OR cd.cui_match OR cd.email_match OR cd.phone_match OR cd.rep_cnp_match
     OR (cd.name_sim >= 0.4 AND (cd.email_match OR cd.phone_match))
     OR (cd.company_sim >= 0.5 AND (cd.cui_match OR cd.email_match OR cd.phone_match))
  ORDER BY match_score DESC
  LIMIT 5;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Grant access
GRANT EXECUTE ON FUNCTION find_duplicate_customers TO authenticated;
```

### Security
- `SECURITY DEFINER SET search_path = public` — runs with owner permissions, pinned search path
- Validates `p_dealership_id` matches `auth.uid()` dealership at function start
- Validates `p_customer_type` is a known value
- Grant `EXECUTE` to `authenticated` role only

### Stored normalized phone column
```sql
-- Add stored generated column for indexed phone lookups
ALTER TABLE customers ADD COLUMN IF NOT EXISTS phone_normalized TEXT 
  GENERATED ALWAYS AS (normalize_phone(phone)) STORED;

CREATE INDEX IF NOT EXISTS idx_customers_phone_normalized 
  ON customers (dealership_id, phone_normalized) 
  WHERE phone_normalized IS NOT NULL AND deleted_at IS NULL;
```

### Indexes (already exist)
- `idx_customers_unique_cnp_per_dealership` (unique partial)
- `idx_customers_unique_cui_per_dealership` (unique partial)
- `idx_customers_phone_trgm` (GIN)
- `idx_customers_email_trgm` (GIN)
- `idx_customers_first_name_trgm` (GIN)
- `idx_customers_last_name_trgm` (GIN)
- `idx_customers_company_name_trgm` (GIN)

### New indexes needed
```sql
-- Normalized phone for exact matching
CREATE INDEX IF NOT EXISTS idx_customers_phone_normalized 
  ON customers (dealership_id, phone_normalized) 
  WHERE phone_normalized IS NOT NULL AND deleted_at IS NULL;

-- Representative CNP for business duplicate detection
CREATE INDEX IF NOT EXISTS idx_customers_representative_cnp
  ON customers (dealership_id, representative_cnp)
  WHERE representative_cnp IS NOT NULL AND representative_cnp != '' AND deleted_at IS NULL;
```

## Frontend Changes

### 1. Hook: `useCustomerForm.ts`

**Replace** the existing CNP/CUI check block (lines 681-716) with:

```typescript
// Call RPC to find duplicates
const { data: duplicates, error: dupError } = await supabase.rpc(
  'find_duplicate_customers' as string,
  {
    p_dealership_id: profile.dealership_id,
    p_customer_type: data.customer_type,
    p_first_name: data.first_name || null,
    p_last_name: data.last_name || null,
    p_company_name: data.company_name || null,
    p_email: data.email || null,
    p_phone: data.phone || null,
    p_cnp: data.cnp || null,
    p_cui: data.cui || null,
    p_representative_cnp: data.representative_cnp || null,
    p_exclude_id: customer?.id || null,
  }
);

// If RPC fails, warn but don't block (advisory feature)
if (dupError) {
  console.error('Duplicate check failed:', dupError);
  toast.error('Verificarea duplicatelor a eșuat. Continuăm cu salvarea.');
}

if (duplicates && duplicates.length > 0) {
  setDuplicateMatches(duplicates);
  setShowDuplicateConfirm(true);
  const userChoice = await new Promise<'continue' | 'cancel' | string>((resolve) => {
    duplicateResolveRef.current = resolve;
  });
  if (userChoice === 'cancel') return;
  if (userChoice !== 'continue') {
    // userChoice is a customer ID — delegate to parent context
    onNavigateToDuplicate?.(userChoice);
    return;
  }
}
```

### 2. New state in hook
```typescript
const [duplicateMatches, setDuplicateMatches] = useState<DuplicateMatch[]>([]);
```

### 3. Type definition
```typescript
interface DuplicateMatch {
  id: string;
  customer_type: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  cnp: string | null;
  cui: string | null;
  match_reasons: string[];
  match_score: number;
}
```

### 4. Navigation callback (context-aware)

The hook accepts an `onNavigateToDuplicate` callback so each context decides how to navigate:

- **CustomerFormShell** (full page): `navigate(\`/clienti/${id}\`)`
- **CustomerFormDialog** (modal): `window.open(\`/clienti/${id}\`, '_blank')`

```typescript
// In useCustomerForm options:
interface UseCustomerFormOptions {
  // ... existing options
  onNavigateToDuplicate?: (customerId: string) => void;
}
```

### 5. Dialog dismiss safety

Ensure the dialog's `onOpenChange` resolves the promise on implicit dismiss (Escape, backdrop click):

```typescript
<AlertDialog 
  open={showDuplicateConfirm} 
  onOpenChange={(open) => {
    if (!open) {
      duplicateResolveRef.current?.('cancel');
      setShowDuplicateConfirm(false);
    }
  }}
>
```

### 6. Shared component: `DuplicateCustomerDialog.tsx`

**Location:** `src/components/customers/DuplicateCustomerDialog.tsx`

**Props:**
```typescript
interface DuplicateCustomerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  matches: DuplicateMatch[];
  onCancel: () => void;
  onContinue: () => void;
  onSelectExisting: (customerId: string) => void;
}
```

**Design:**
```
┌──────────────────────────────────────────┐
│  Posibile duplicate gasite               │
│                                          │
│  Am gasit clienti similari in baza de    │
│  date. Verifica inainte de a continua.   │
│                                          │
│  ┌──────────────────────────────────────┐│
│  │ Ion Popescu              [MARE]      ││
│  │ 0722 123 456 · ion@test.com         ││
│  │ CNP: 1234567890123                   ││
│  │ Potrivire: CNP identic, Telefon     ││
│  │                    [Vezi client ->]  ││
│  └──────────────────────────────────────┘│
│  ┌──────────────────────────────────────┐│
│  │ Ion Popescu-Ionescu      [POSIBIL]   ││
│  │ 0733 456 789 · ion2@test.com        ││
│  │ Potrivire: Nume similar             ││
│  │                    [Vezi client ->]  ││
│  └──────────────────────────────────────┘│
│                                          │
│  [Anuleaza]            [Creeaza oricum]  │
└──────────────────────────────────────────┘
```

**Uses:** `AlertDialog` from shadcn/ui (max-w-lg per feedback rules). Each match is a non-interactive `<div>` with a "Vezi client" `<a>` link inside (no nested interactive elements).

**Match reason labels (Romanian):**
| Reason | Label |
|--------|-------|
| `cnp` | CNP identic |
| `cui` | CUI identic |
| `email` | Email identic |
| `phone` | Telefon identic |
| `representative_cnp` | CNP reprezentant identic |
| `name_similar` | Nume similar |
| `company_similar` | Denumire firma similara |

**Match confidence indicator:**
- Score >= 0.8 → destructive badge "Probabilitate mare"
- Score >= 0.5 → warning badge "Posibil duplicat"
- Score < 0.5 → secondary badge "Asemanare"

## Edge Cases

1. **Empty optional fields**: If phone/email/cnp/cui are empty, skip that check (handled by `IS NOT NULL AND != ''` conditions)
2. **Same customer on EDIT**: Excluded via `p_exclude_id`
3. **Soft-deleted customers**: Excluded via `deleted_at IS NULL`
4. **Large dealerships (500+ customers)**: Pre-filter + `customer_type` filter + dealership_id limits scan. Expression index on `phone_normalized` handles exact phone match efficiently.
5. **Phone format variations**: `normalize_phone()` handles `+40`, `0040`, leading `0`, spaces, dashes. Stored `phone_normalized` column ensures index usage.
6. **Diacritics in names**: `similarity()` with `lower()` handles most cases. `unaccent()` extension is a future enhancement.
7. **CustomerFormDialog (quick-add)**: "Vezi client" opens in new tab (`window.open`) since dialog is modal in another context.
8. **RPC failure**: Logged + toast warning, form continues (advisory, not blocking).
9. **Dialog dismiss (Escape/backdrop)**: Promise resolves 'cancel', form returns to editable state.
10. **NULL handling**: All column comparisons include explicit `IS NOT NULL` checks.

## Performance

- RPC is called once per form submit (not on every keystroke)
- `customer_type` filter halves the search space
- Pre-filter WHERE clause with `%` operator uses GIN trigram indexes
- Stored `phone_normalized` column with B-tree index for exact phone matching
- LIMIT 5 caps results
- Expected latency: <50ms for dealerships with <10,000 customers

## Not in Scope

- Real-time/debounced checking as user types (future enhancement)
- Automatic merging of duplicate customers
- Bulk duplicate detection scan
- Cross-dealership duplicate detection
- `unaccent()` for diacritic-insensitive name matching (future)
