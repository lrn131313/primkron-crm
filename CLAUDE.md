# CRM Primkron — Claude Code Project Instructions

## Tech Stack
React 18 · Vite · Supabase · TailwindCSS · shadcn/ui · TypeScript · Biome

## Code Search Tools

### ast-grep (AST-aware search)
Installed globally. Use for **structural** code searches instead of regex grep when you need precision.

```bash
# Find all useState calls
ast-grep -p 'useState($A)' -l tsx

# Find all Badge components
ast-grep -p '<Badge $$$>$$$</Badge>' -l tsx

# Find all Button with specific variant
ast-grep -p '<Button variant="ghost" $$$>' -l tsx

# Find all useQuery without enabled
ast-grep -p 'useQuery({ $$$queryKey$$$, queryFn$$$})' -l tsx

# Find all onClick on div (accessibility issue)
ast-grep -p '<div onClick={$A} $$$>' -l tsx
```

**When to use ast-grep vs Grep:**
- `ast-grep`: JSX structure (components, props, hooks) — zero false positives
- `Grep`: text content (CSS classes, strings, comments, imports)

### LSP Navigation
Prefer LSP (`goToDefinition`, `findReferences`, `hover`) over manual searching when tracing TypeScript code paths.

## Design System
Read `DESIGN-SYSTEM.md` before any UI work and follow it as the source of truth for patterns, tokens, and conventions.

## Structural Uniformity (MANDATORY)

**Gold standard: Customers module.** Every new page/module MUST clone and adapt from Customers — never build from scratch or improvise layout.

### List pages (`/entity`)
Clone from `CustomersIndex.tsx`: header (title + description) → KPI cards → filters → table. Spacing: vertical `space-y-5` (20px), horizontal `gap-3` (12px).

### Form pages (ADD + EDIT)
Use the **3-layer architecture** (documented in memory `reference_form_page_design_pattern.md`):
1. **Logic Hook** (`useXxxForm.ts`) — schema, useForm, submit, validation, tab navigation
2. **Form Content** (`XxxFormContent.tsx`) — tabs, cards, fields. Zero layout awareness.
3. **Shell** (`XxxFormShell.tsx`) — breadcrumb, stepper, action buttons, `max-w-3xl mx-auto pt-6 pb-6`

**ADD and EDIT pages MUST use the same Shell and Content components.** Layout differences are forbidden — only data and minor props differ (breadcrumb text, locked type, no notes on edit). This guarantees pixel-perfect identity between ADD and EDIT.

**NEVER patch layout inside a shared component with `mode === 'x' ? ... : ...` conditionals.** If ADD and EDIT look different, the architecture is wrong — extract shared layout into a wrapper.

### Detail pages (`/entity/:id`)
Clone from `CustomerDetailsPage.tsx`: L-frame layout, sticky header, tab navigation.

### Spacing (global default)
- **Vertical**: `space-y-5` (20px) — between all major elements
- **Horizontal**: `gap-3` (12px) — between cards in grids

### Applies to: Test Drive, Inventory, Sales, Tasks, Documents, and ALL future modules.

## Rules
- Border radius: `rounded-md` (6px) everywhere
- UI text: Romanian
- Commit only from main terminal, not from IDE sub-terminals
- SQL migrations: write files only, don't execute
- Linter/formatter: Biome only — ESLint is removed
- Tests: Vitest (`npx vitest run`), not Jest

## Dev Server
- **Port: 8080** (not 5173) — use `http://localhost:8080`

## Browser Verification (PAUSED — reactivate when requested)
<!-- DISABLED
`tsc --noEmit` passing is NOT sufficient — Vite/esbuild catches JSX structure errors only at runtime.
After editing any page or component, always verify in browser devtools before considering the task done:
1. Navigate to the affected route
2. Check console → zero errors (React Router future flag warnings are allowed)
3. Take a screenshot to confirm the UI renders correctly
-->

## Interactive Element Testing (PAUSED — reactivate when requested)
<!-- DISABLED
After any component or page change, test ALL interactive elements on the affected route using Playwright:
- Buttons, Dropdowns, Tabs, Checkboxes/Switches, Forms, Links, Modals, Search inputs
Focus: backend/RLS errors in console (Supabase 403s, policy denials) > visual correctness.
-->
