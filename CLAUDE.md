# CRM Primkron — Claude Code Project Instructions

## HARD CONSTRAINTS (cannot proceed without these)

1. **NO editing any function/component without running `gitnexus_impact` first.** If you skip this, you WILL break dependencies silently. This is not optional — it is a gate. Stop, run impact, report blast radius, then proceed.
2. **NO committing without running `gitnexus_detect_changes` first.** If you skip this, unintended scope changes ship. This is a gate.
3. **NO batching multiple changes.** Vertical development: one change → `tsc` → browser verify → STOP. Never scatter untested pieces. Never combine "while I'm here" changes. If you catch yourself editing a second file before verifying the first — stop.
4. **NO renaming with find-and-replace.** Use `gitnexus_rename` which understands the call graph. Find-and-replace caused the import path disaster on 2026-04-05 (32 files broken).
5. **GitNexus is the PRIMARY code intelligence tool — use it BEFORE grep/manual search.** Match the task to the right GitNexus tool:
   - **"What calls X? What depends on X?"** → `gitnexus_impact` (blast radius)
   - **"How does feature Y work? Show me the flow"** → `gitnexus_query` (execution flows by concept)
   - **"Show me everything about function Z"** → `gitnexus_context` (360° view: callers, callees, processes)
   - **"What did my changes affect?"** → `gitnexus_detect_changes` (pre-commit scope check)
   - **"Rename symbol safely across codebase"** → `gitnexus_rename` (graph-aware rename)
   - **"Find all files related to concept X"** → `gitnexus_query` (NOT grep — returns grouped execution flows)
   - **"Custom graph query"** → `gitnexus_cypher` (raw Neo4j-style queries)
   
   Only fall back to grep/Read for: CSS classes, string literals, exact text matches, or when GitNexus index is stale.

## Tech Stack
React 18 · Vite · Supabase · TailwindCSS · shadcn/ui · TypeScript · Biome

## Code Search Tools
- **ast-grep** (global): JSX structure searches (`ast-grep -p 'useState($A)' -l tsx`). Use for components, props, hooks — zero false positives.
- **Grep**: text content (CSS classes, strings, imports).
- **LSP**: `goToDefinition`, `findReferences` for tracing TypeScript code paths.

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

<!-- gitnexus:start -->
## GitNexus — Code Intelligence

Indexed as **dealership-companion**. Impact risk: d=1 WILL BREAK (must update), d=2 likely affected (should test), d=3 may need testing.

**Pre-edit gate**: `gitnexus_impact` → if HIGH/CRITICAL → STOP and warn user before proceeding.
**Pre-commit gate**: `gitnexus_detect_changes({scope: "all"})` → verify only expected symbols changed.
**Self-check before finishing**: 1) impact was run for all modified symbols, 2) no HIGH/CRITICAL ignored, 3) detect_changes confirms scope, 4) all d=1 dependents updated.

If index is stale: `npx gitnexus analyze` (add `--embeddings` if `.gitnexus/meta.json` shows embeddings > 0). PostToolUse hook auto-reindexes after commits. For detailed workflows: read `.claude/skills/gitnexus/` skill files.
<!-- gitnexus:end -->
