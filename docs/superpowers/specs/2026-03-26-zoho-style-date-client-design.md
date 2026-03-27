# Zoho-Style "Date Client" Card Redesign

## Summary

Redesign the "Date Client" card on `CustomerDetailsPage` from single-column `InfoRow` list to a Zoho-inspired 2-column inline grid with hover rows, copy-on-click, and structured sections.

## Design Decisions (Validated)

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Empty fields | Show all with "—" (grey) | CRM standard, stable layout, reminder to complete |
| Copy interaction | Click value → toast "Copiat" | Uses existing `sonner`, non-invasive, value stays visible |
| Phone/Email click | `tel:` / `mailto:` (action, not copy) | Most natural UX for contact fields |
| Grid layout | Inline grid 2-col with hover rows (Style C) | Clean, airy, hover feedback per cell |
| Section headers | UPPERCASE + underline separator | Clear structure, CRM enterprise standard |
| Collapsible | Reprezentant Legal only (localStorage persist) | Already implemented, keep behavior |

## Component: `FieldGrid`

Reusable component replacing `InfoRow`. Renders a 2-column grid of label-value pairs.

### Props

```tsx
interface FieldGridProps {
  title: string;                    // Section heading (rendered UPPERCASE)
  fields: FieldDef[];               // Array of field definitions
  collapsible?: boolean;            // Only for Reprezentant Legal
  storageKey?: string;              // localStorage key for collapse state
}

interface FieldDef {
  label: string;                    // e.g. "Oraș"
  value: string | null | undefined; // Display value
  type?: 'text' | 'phone' | 'email' | 'mono'; // Default: 'text'
  copyable?: boolean;               // Click → copy + toast (default: false)
}
```

All fields are always shown — empty fields display "—".

### Behavior

- **Layout**: `grid grid-cols-2` — each cell is `flex` with label (fixed width ~100px) + value
- **Empty values**: Render "—" in `text-muted-foreground/50` — NOT clickable (no hover, no cursor)
- **Filled values with copyable/action**: `hover:bg-muted/50` + `cursor-pointer` on the cell
- **Filled values without copyable/action**: `hover:bg-muted/50` (visual consistency) but no cursor pointer
- **Copy**: Click on value → `navigator.clipboard.writeText(value)` → `toast.success(\`${label} copiat\`)`
- **Phone**: `<a href="tel:${value}">` — blue text, click = initiate call
- **Email**: `<a href="mailto:${value}">` — blue text, click = open email client
- **Mono**: `font-mono text-xs` for CNP, CUI, IBAN, Reg. Comerț
- **Section header**: `text-[11px] font-semibold uppercase tracking-wider text-muted-foreground` + `border-b border-border/40`
- **Collapsible**: ChevronDown icon, toggle body, persist to `localStorage`

## Sections by Customer Type

### PF (Persoana Fizica)

**CONTACT**
| Oraș | Județ |
| Stradă (+ nr.) | Bloc (+ sc./et./ap.) |
| Cod Poștal | Țară |
| Telefon (blue, tel:) | Email (blue, mailto:) |
| Sursa Lead | |

**IDENTIFICARE**
| CNP (mono, copyable) | CI (series + number) |
| Emis de | Data emiterii |
| Data expirării | Nr. Permis |
| Data Naștere | |

**DATE BANCARE**
| Bancă | IBAN (mono, copyable) |

### PJ (Persoana Juridica)

**CONTACT**
| Oraș | Județ |
| Stradă (+ nr.) | Bloc (+ sc./et./ap.) |
| Cod Poștal | Țară |
| Telefon (blue, tel:) | Email (blue, mailto:) |
| Sursa Lead | |

**DATE FIRMĂ**
| CUI (mono, copyable) | Formă Juridică |
| Plătitor TVA | Reg. Comerț (mono, copyable) |

**REPREZENTANT LEGAL** *(collapsible, localStorage)*
| Nume | Funcție |
| CNP (mono, copyable) | Data Naștere |
| CI | Emis de |
| Data emiterii | Data expirării |
| Nr. Permis | |

**PERSOANĂ DE CONTACT**
| Nume | Telefon (blue, tel:) |
| Email (blue, mailto:) | |

**DATE BANCARE**
| Bancă | IBAN (mono, copyable) |

## Visual Specs

- **Label width**: ~100px fixed (`flex-shrink-0`)
- **Label style**: `text-sm text-muted-foreground`
- **Value style**: `text-sm font-medium`
- **Value mono**: `font-mono text-xs font-medium`
- **Empty value**: `text-muted-foreground/50` ("—")
- **Hover**: `hover:bg-muted/50 rounded-md` (only on filled+actionable cells)
- **Section gap**: `mt-4` between sections
- **Cell padding**: `py-2.5 px-2` (≈9px 8px)
- **Card header**: Keep existing `CardHeader` with "Date Client" title

## Card-Level Collapse Toggle

Like Zoho's "Hide Details" / "Show Details", the entire Date Client card content can be collapsed:

- **Toggle text**: "Ascunde Detalii" (expanded) / "Arată Detalii" (collapsed)
- **Toggle position**: Inside CardHeader, right-aligned, with chevron icon
- **Collapsed state**: Only CardHeader visible, all FieldGrid sections hidden
- **Persist**: `localStorage` key `crm:details_expanded:{customerId}`
- **Default**: expanded (true)

## What Changes

1. **Delete**: `InfoRow` component (bottom of `CustomerDetailsPage.tsx`)
2. **Create**: `src/components/customers/FieldGrid.tsx` — new reusable component
3. **Refactor**: `CustomerDetailsPage.tsx` — replace all `InfoRow` calls with `<FieldGrid>` sections
4. **Keep**: `PJRepresentantSection` logic refactored into `FieldGrid` with `collapsible` prop
5. **Keep**: Existing card structure (CardHeader + CardContent)
6. **Keep**: Sidebar layout (Status + GDPR + Context Vânzare unchanged)

## What Does NOT Change

- Header (name, badges, buttons)
- Sidebar (Status & GDPR, Context Vânzare)
- Other tabs (Comunicare, Contracte, Test Drive, etc.)
- Quick Note card
- KPI cards
- Overall L-frame layout
