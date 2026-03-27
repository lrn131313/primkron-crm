# Zoho-Style "Date Client" Card Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single-column `InfoRow` list in the "Date Client" card with a 2-column `FieldGrid` component featuring copy-on-click, `tel:`/`mailto:` links, UPPERCASE section headers, and "—" for empty fields.

**Architecture:** Create a single reusable `FieldGrid` component that renders a titled section with a 2-column grid of label-value cells. Replace all `InfoRow` usage and the `PJRepresentantSection` component in `CustomerDetailsPage.tsx` with `FieldGrid` instances. Add `country` and `lead_source` fields to the Contact section.

**Tech Stack:** React 18, TailwindCSS, shadcn/ui, sonner (toast), lucide-react (ChevronDown icon)

**Spec:** `docs/superpowers/specs/2026-03-26-zoho-style-date-client-design.md`

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `src/components/customers/FieldGrid.tsx` | CREATE | Reusable 2-col grid section component |
| `src/pages/customers/CustomerDetailsPage.tsx` | MODIFY (lines ~911–1016, ~3221–3328) | Replace InfoRow/PJRepresentantSection with FieldGrid |

---

### Task 1: Create `FieldGrid` component

**Files:**
- Create: `src/components/customers/FieldGrid.tsx`

- [ ] **Step 1: Create the FieldGrid component**

Create `src/components/customers/FieldGrid.tsx` with the full implementation:

```tsx
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn, safeFormatDate } from '@/lib/utils';
import { toast } from 'sonner';

export interface FieldDef {
  label: string;
  value: string | null | undefined;
  type?: 'text' | 'phone' | 'email' | 'mono';
  copyable?: boolean;
}

interface FieldGridProps {
  title: string;
  fields: FieldDef[];
  collapsible?: boolean;
  defaultExpanded?: boolean;
  storageKey?: string;
}

export const FieldGrid = ({
  title,
  fields,
  collapsible = false,
  defaultExpanded = false,
  storageKey,
}: FieldGridProps) => {
  const [expanded, setExpanded] = useState(() => {
    if (!collapsible || !storageKey) return true;
    try {
      const saved = localStorage.getItem(storageKey);
      return saved !== null ? saved === 'true' : defaultExpanded;
    } catch {
      return defaultExpanded;
    }
  });

  const toggleExpanded = () => {
    const next = !expanded;
    setExpanded(next);
    if (storageKey) {
      try { localStorage.setItem(storageKey, String(next)); } catch { /* ignore */ }
    }
  };

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copiat`);
    } catch {
      toast.error('Nu s-a putut copia');
    }
  };

  // Split fields into always-visible (first 2 for collapsible) and collapsible rest
  const visibleFields = collapsible ? fields.slice(0, 2) : fields;
  const collapsibleFields = collapsible ? fields.slice(2) : [];

  return (
    <div className="mt-4 first:mt-0">
      {/* Section header */}
      <button
        type="button"
        onClick={collapsible ? toggleExpanded : undefined}
        className={cn(
          'flex items-center justify-between w-full pb-1.5 mb-0.5 border-b border-border/40',
          collapsible ? 'cursor-pointer' : 'cursor-default'
        )}
      >
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </span>
        {collapsible && (
          <ChevronDown
            className={cn(
              'h-3 w-3 text-muted-foreground transition-transform duration-200',
              expanded && 'rotate-180'
            )}
          />
        )}
      </button>

      {/* Grid */}
      <div className="grid grid-cols-2">
        {visibleFields.map((field) => (
          <FieldCell key={field.label} field={field} onCopy={handleCopy} />
        ))}
        {collapsible && expanded && collapsibleFields.map((field) => (
          <FieldCell key={field.label} field={field} onCopy={handleCopy} />
        ))}
      </div>
    </div>
  );
};

const FieldCell = ({
  field,
  onCopy,
}: {
  field: FieldDef;
  onCopy: (label: string, value: string) => void;
}) => {
  const { label, value, type = 'text', copyable = false } = field;
  const isEmpty = value == null || value === '';
  const isActionable = !isEmpty && (type === 'phone' || type === 'email');
  const isClickable = !isEmpty && (copyable || isActionable);

  const handleClick = () => {
    if (isEmpty) return;
    if (copyable) {
      onCopy(label, value!);
    }
    // phone/email actions are handled by <a> tag, not onClick
  };

  const renderValue = () => {
    if (isEmpty) {
      return <span className="text-muted-foreground/50">—</span>;
    }

    const valueClasses = cn(
      'text-sm font-medium truncate',
      type === 'mono' && 'font-mono text-xs',
      (type === 'phone' || type === 'email') && 'text-primary'
    );

    if (type === 'phone') {
      return (
        <a href={`tel:${value}`} className={valueClasses} title={value!}>
          {value}
        </a>
      );
    }

    if (type === 'email') {
      return (
        <a href={`mailto:${value}`} className={valueClasses} title={value!}>
          {value}
        </a>
      );
    }

    return (
      <span className={valueClasses} title={value!}>
        {value}
      </span>
    );
  };

  return (
    <div
      className={cn(
        'flex items-center py-2.5 px-2 rounded-md transition-colors',
        !isEmpty && 'hover:bg-muted/50',
        isClickable && 'cursor-pointer'
      )}
      onClick={handleClick}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={isClickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(); } } : undefined}
    >
      <span className="text-sm text-muted-foreground w-[100px] shrink-0">{label}</span>
      {renderValue()}
    </div>
  );
};
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors related to FieldGrid

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/FieldGrid.tsx
git commit -m "feat: add FieldGrid component for Zoho-style 2-column detail layout"
```

---

### Task 1.5: Add card-level collapse toggle

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx` (CardHeader of Date Client card)

The Date Client card should have a "Hide Details" / "Show Details" toggle (like Zoho) that collapses/expands all FieldGrid sections inside the card.

- [ ] **Step 1: Add collapse state to the Date Client card**

Inside `CustomerDetailsPage.tsx`, find the Date Client card's `<CardHeader>`. Add a `useState` with `localStorage` persistence for the toggle:

```tsx
const detailsStorageKey = `crm:details_expanded:${customer.id}`;
const [detailsExpanded, setDetailsExpanded] = useState(() => {
  try {
    const saved = localStorage.getItem(detailsStorageKey);
    return saved !== null ? saved === 'true' : true;
  } catch {
    return true;
  }
});
const toggleDetails = () => {
  const next = !detailsExpanded;
  setDetailsExpanded(next);
  try { localStorage.setItem(detailsStorageKey, String(next)); } catch { /* ignore */ }
};
```

Note: this state must be placed INSIDE the component body where `customer` is already available (after the loading/error guards), not at the top level.

- [ ] **Step 2: Update CardHeader to include toggle button**

Replace the Date Client card's `<CardHeader>`:

```tsx
<CardHeader className="py-3 px-4 border-b border-border/40">
  <div className="flex items-center justify-between">
    <CardTitle className="text-sm font-semibold">Date Client</CardTitle>
    <button
      type="button"
      onClick={toggleDetails}
      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
    >
      {detailsExpanded ? 'Ascunde Detalii' : 'Arată Detalii'}
      <ChevronDown className={cn('h-3 w-3 transition-transform duration-200', detailsExpanded && 'rotate-180')} />
    </button>
  </div>
</CardHeader>
```

- [ ] **Step 3: Wrap card content in conditional**

Wrap the `<div className="px-4 pt-1 pb-4">` that contains all FieldGrid sections with:

```tsx
{detailsExpanded && (
  <div className="px-4 pt-1 pb-4">
    {/* ...all FieldGrid sections... */}
  </div>
)}
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 5: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "feat: add Hide/Show Details toggle on Date Client card (Zoho-style)"
```

---

### Task 2: Replace PF sections in CustomerDetailsPage

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx` (lines ~911–972)

- [ ] **Step 1: Add FieldGrid import**

At the top of `CustomerDetailsPage.tsx`, add import:

```tsx
import { FieldGrid, type FieldDef } from '@/components/customers/FieldGrid';
```

- [ ] **Step 2: Replace PF Date Client card content**

Replace the entire card content (from `{/* Secțiunea Contact */}` through the PF branch ending at line ~972) with FieldGrid sections. The card wrapper (`<Card>`, `<CardHeader>`, `<CardTitle>`) stays unchanged.

Replace lines ~916–972 (the PF branch inside the card, after CardHeader) with:

```tsx
                  <div className="px-4 pt-1 pb-4">
                    {customer.customer_type === 'individual' ? (
                      <>
                        {/* PF: Contact */}
                        <FieldGrid
                          title="Contact"
                          fields={[
                            { label: 'Oraș', value: customer.city, copyable: true },
                            { label: 'Județ', value: customer.county, copyable: true },
                            {
                              label: 'Stradă',
                              value: customer.street
                                ? `${customer.street}${customer.street_number ? ` nr. ${customer.street_number}` : ''}`
                                : null,
                              copyable: true,
                            },
                            {
                              label: 'Bloc',
                              value: customer.building != null
                                ? `${customer.building}${customer.staircase ? `, Sc. ${customer.staircase}` : ''}${customer.floor ? `, Et. ${customer.floor}` : ''}${customer.apartment ? `, Ap. ${customer.apartment}` : ''}`
                                : null,
                            },
                            { label: 'Cod Poștal', value: customer.postal_code },
                            { label: 'Țară', value: customer.country },
                            { label: 'Telefon', value: customer.phone, type: 'phone' },
                            { label: 'Email', value: customer.email, type: 'email' },
                            { label: 'Sursa Lead', value: customer.lead_source },
                          ]}
                        />

                        {/* PF: Identificare */}
                        <FieldGrid
                          title="Identificare"
                          fields={[
                            { label: 'CNP', value: customer.cnp, type: 'mono', copyable: true },
                            {
                              label: 'CI',
                              value: customer.id_series && customer.id_number
                                ? `${customer.id_series} ${customer.id_number}`
                                : null,
                            },
                            { label: 'Emis de', value: customer.id_issued_by },
                            { label: 'Data emiterii', value: safeFormatDate(customer.id_issue_date, 'dd MMM yyyy') },
                            { label: 'Data expirării', value: safeFormatDate(customer.id_expiry_date, 'dd MMM yyyy') },
                            { label: 'Nr. Permis', value: customer.driving_license_number },
                            { label: 'Data Naștere', value: safeFormatDate(customer.birth_date, 'dd MMM yyyy') },
                          ]}
                        />

                        {/* PF: Date Bancare */}
                        <FieldGrid
                          title="Date Bancare"
                          fields={[
                            { label: 'Bancă', value: customer.bank },
                            { label: 'IBAN', value: customer.iban, type: 'mono', copyable: true },
                          ]}
                        />
                      </>
```

Note: the PJ branch (lines ~973–1015) is handled in Task 3. Keep the closing `</div>` and `</Card>` intact.

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 4: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "feat: replace PF InfoRow sections with FieldGrid 2-column layout"
```

---

### Task 3: Replace PJ sections in CustomerDetailsPage

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx` (lines ~973–1015)

- [ ] **Step 1: Replace PJ branch with FieldGrid sections**

Replace the PJ branch (from `{/* ── PJ Structured Sections ── */}` through the closing of the ternary before `</Card>`) with:

```tsx
                    ) : (
                      <>
                        {/* PJ: Contact */}
                        <FieldGrid
                          title="Contact"
                          fields={[
                            { label: 'Oraș', value: customer.city, copyable: true },
                            { label: 'Județ', value: customer.county, copyable: true },
                            {
                              label: 'Stradă',
                              value: customer.street
                                ? `${customer.street}${customer.street_number ? ` nr. ${customer.street_number}` : ''}`
                                : null,
                              copyable: true,
                            },
                            {
                              label: 'Bloc',
                              value: customer.building != null
                                ? `${customer.building}${customer.staircase ? `, Sc. ${customer.staircase}` : ''}${customer.floor ? `, Et. ${customer.floor}` : ''}${customer.apartment ? `, Ap. ${customer.apartment}` : ''}`
                                : null,
                            },
                            { label: 'Cod Poștal', value: customer.postal_code },
                            { label: 'Țară', value: customer.country },
                            { label: 'Telefon', value: customer.phone, type: 'phone' },
                            { label: 'Email', value: customer.email, type: 'email' },
                            { label: 'Sursa Lead', value: customer.lead_source },
                          ]}
                        />

                        {/* PJ: Date Firmă */}
                        <FieldGrid
                          title="Date Firmă"
                          fields={[
                            { label: 'CUI', value: customer.cui, type: 'mono', copyable: true },
                            { label: 'Formă Juridică', value: customer.legal_form },
                            { label: 'Plătitor TVA', value: customer.vat_payer != null ? (customer.vat_payer ? 'Da' : 'Nu') : null },
                            { label: 'Reg. Comerț', value: customer.reg_commerce, type: 'mono', copyable: true },
                          ]}
                        />

                        {/* PJ: Reprezentant Legal (collapsible) */}
                        <FieldGrid
                          title="Reprezentant Legal"
                          collapsible
                          storageKey={`crm:rep_expanded:${customer.id}`}
                          fields={[
                            {
                              label: 'Nume',
                              value: customer.representative_first_name
                                ? `${customer.representative_first_name} ${customer.representative_last_name || ''}`.trim()
                                : null,
                            },
                            { label: 'Funcție', value: customer.representative_position },
                            { label: 'CNP', value: customer.representative_cnp, type: 'mono', copyable: true },
                            {
                              label: 'Data Naștere',
                              value: safeFormatDate(
                                (customer as Record<string, unknown>).representative_birth_date as string | null,
                                'dd MMM yyyy'
                              ),
                            },
                            {
                              label: 'CI',
                              value: customer.representative_id_series && customer.representative_id_number
                                ? `${customer.representative_id_series} ${customer.representative_id_number}`
                                : null,
                            },
                            { label: 'Emis de', value: customer.representative_id_issued_by },
                            {
                              label: 'Data emiterii',
                              value: safeFormatDate(customer.representative_id_issue_date, 'dd MMM yyyy'),
                            },
                            {
                              label: 'Data expirării',
                              value: safeFormatDate(customer.representative_id_expiry_date, 'dd MMM yyyy'),
                            },
                            {
                              label: 'Nr. Permis',
                              value: (customer as Record<string, unknown>).representative_driving_license as string | null,
                            },
                          ]}
                        />

                        {/* PJ: Persoana de Contact */}
                        <FieldGrid
                          title="Persoană de Contact"
                          fields={[
                            {
                              label: 'Nume',
                              value: customer.first_name
                                ? `${customer.first_name} ${customer.last_name || ''}`.trim()
                                : null,
                            },
                            {
                              label: 'Telefon',
                              value: (customer as Record<string, unknown>).contact_phone as string | undefined,
                              type: 'phone',
                            },
                            {
                              label: 'Email',
                              value: (customer as Record<string, unknown>).contact_email as string | undefined,
                              type: 'email',
                            },
                          ]}
                        />

                        {/* PJ: Date Bancare */}
                        <FieldGrid
                          title="Date Bancare"
                          fields={[
                            { label: 'Bancă', value: customer.bank },
                            { label: 'IBAN', value: customer.iban, type: 'mono', copyable: true },
                          ]}
                        />
                      </>
                    )}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "feat: replace PJ InfoRow sections with FieldGrid 2-column layout"
```

---

### Task 4: Remove dead code (InfoRow + PJRepresentantSection)

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx` (lines ~3221–3328)

- [ ] **Step 1: Delete PJRepresentantSection component**

Delete the entire `PJRepresentantSection` component (lines ~3221–3281). It is no longer used — the FieldGrid with `collapsible` replaces it.

- [ ] **Step 2: Delete InfoRow component**

Delete the entire `InfoRow` component (lines ~3283–3328). All usages have been replaced by FieldGrid.

- [ ] **Step 3: Remove unused imports**

Remove imports that were only used by InfoRow/PJRepresentantSection and are no longer needed anywhere else in the file. Check each one:
- `Copy` from lucide-react — scan for other usages before removing
- `Check` from lucide-react — scan for other usages before removing
- `ChevronDown` from lucide-react — still used by FieldGrid? No — it's imported inside FieldGrid.tsx. Check if used elsewhere in CustomerDetailsPage.tsx before removing.

Run `npx tsc --noEmit` after each removal to verify.

- [ ] **Step 4: Verify TypeScript compiles clean**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 5: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "refactor: remove InfoRow and PJRepresentantSection (replaced by FieldGrid)"
```

---

### Task 5: Visual verification in browser

- [ ] **Step 1: Start dev server and open a PF customer detail page**

Run: `npm run dev` (port 8080)
Navigate to a PF customer at `http://localhost:8080/customers/<pf-id>#info`

Verify:
- 2-column grid layout is visible
- UPPERCASE section headers with underline separator
- Empty fields show "—" in grey (not hidden)
- Filled values show with `font-medium`
- Hover on filled cells shows `bg-muted/50`
- "—" cells have no hover effect and no cursor pointer
- Click on copyable value → toast "Copiat"
- Click on phone → initiates tel: link
- Click on email → initiates mailto: link
- CNP/IBAN show in monospace font
- `Țară` and `Sursa Lead` fields are visible
- Date Bancare section shows even if empty (with "—" values)

- [ ] **Step 2: Open a PJ customer detail page**

Navigate to a PJ customer at `http://localhost:8080/customers/<pj-id>#info`

Verify:
- Contact section identical to PF
- Date Firmă section with CUI, Formă Juridică, Plătitor TVA, Reg. Comerț
- Reprezentant Legal section is collapsible — first 2 fields always visible
- Collapse/expand persists on page refresh (localStorage)
- Persoana de Contact section with name, phone, email
- Date Bancare section

- [ ] **Step 3: Check dark mode**

Toggle dark mode and verify:
- "—" is visible but muted
- Hover backgrounds work correctly
- Blue links are readable
- Section header borders are visible

- [ ] **Step 4: Check console for errors**

Open browser DevTools → Console. Verify zero React warnings/errors.

- [ ] **Step 5: Commit if any fixes were needed**

```bash
git add -A
git commit -m "fix: visual adjustments from browser verification"
```
