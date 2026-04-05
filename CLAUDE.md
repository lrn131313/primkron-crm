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

<!-- gitnexus:start -->
# GitNexus — Code Intelligence

This project is indexed by GitNexus as **dealership-companion** (5704 symbols, 12555 relationships, 300 execution flows). Use the GitNexus MCP tools to understand code, assess impact, and navigate safely.

> If any GitNexus tool warns the index is stale, run `npx gitnexus analyze` in terminal first.

## Always Do

- **MUST run impact analysis before editing any symbol.** Before modifying a function, class, or method, run `gitnexus_impact({target: "symbolName", direction: "upstream"})` and report the blast radius (direct callers, affected processes, risk level) to the user.
- **MUST run `gitnexus_detect_changes()` before committing** to verify your changes only affect expected symbols and execution flows.
- **MUST warn the user** if impact analysis returns HIGH or CRITICAL risk before proceeding with edits.
- When exploring unfamiliar code, use `gitnexus_query({query: "concept"})` to find execution flows instead of grepping. It returns process-grouped results ranked by relevance.
- When you need full context on a specific symbol — callers, callees, which execution flows it participates in — use `gitnexus_context({name: "symbolName"})`.

## When Debugging

1. `gitnexus_query({query: "<error or symptom>"})` — find execution flows related to the issue
2. `gitnexus_context({name: "<suspect function>"})` — see all callers, callees, and process participation
3. `READ gitnexus://repo/dealership-companion/process/{processName}` — trace the full execution flow step by step
4. For regressions: `gitnexus_detect_changes({scope: "compare", base_ref: "main"})` — see what your branch changed

## When Refactoring

- **Renaming**: MUST use `gitnexus_rename({symbol_name: "old", new_name: "new", dry_run: true})` first. Review the preview — graph edits are safe, text_search edits need manual review. Then run with `dry_run: false`.
- **Extracting/Splitting**: MUST run `gitnexus_context({name: "target"})` to see all incoming/outgoing refs, then `gitnexus_impact({target: "target", direction: "upstream"})` to find all external callers before moving code.
- After any refactor: run `gitnexus_detect_changes({scope: "all"})` to verify only expected files changed.

## Never Do

- NEVER edit a function, class, or method without first running `gitnexus_impact` on it.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis.
- NEVER rename symbols with find-and-replace — use `gitnexus_rename` which understands the call graph.
- NEVER commit changes without running `gitnexus_detect_changes()` to check affected scope.

## Tools Quick Reference

| Tool | When to use | Command |
|------|-------------|---------|
| `query` | Find code by concept | `gitnexus_query({query: "auth validation"})` |
| `context` | 360-degree view of one symbol | `gitnexus_context({name: "validateUser"})` |
| `impact` | Blast radius before editing | `gitnexus_impact({target: "X", direction: "upstream"})` |
| `detect_changes` | Pre-commit scope check | `gitnexus_detect_changes({scope: "staged"})` |
| `rename` | Safe multi-file rename | `gitnexus_rename({symbol_name: "old", new_name: "new", dry_run: true})` |
| `cypher` | Custom graph queries | `gitnexus_cypher({query: "MATCH ..."})` |

## Impact Risk Levels

| Depth | Meaning | Action |
|-------|---------|--------|
| d=1 | WILL BREAK — direct callers/importers | MUST update these |
| d=2 | LIKELY AFFECTED — indirect deps | Should test |
| d=3 | MAY NEED TESTING — transitive | Test if critical path |

## Resources

| Resource | Use for |
|----------|---------|
| `gitnexus://repo/dealership-companion/context` | Codebase overview, check index freshness |
| `gitnexus://repo/dealership-companion/clusters` | All functional areas |
| `gitnexus://repo/dealership-companion/processes` | All execution flows |
| `gitnexus://repo/dealership-companion/process/{name}` | Step-by-step execution trace |

## Self-Check Before Finishing

Before completing any code modification task, verify:
1. `gitnexus_impact` was run for all modified symbols
2. No HIGH/CRITICAL risk warnings were ignored
3. `gitnexus_detect_changes()` confirms changes match expected scope
4. All d=1 (WILL BREAK) dependents were updated

## Keeping the Index Fresh

After committing code changes, the GitNexus index becomes stale. Re-run analyze to update it:

```bash
npx gitnexus analyze
```

If the index previously included embeddings, preserve them by adding `--embeddings`:

```bash
npx gitnexus analyze --embeddings
```

To check whether embeddings exist, inspect `.gitnexus/meta.json` — the `stats.embeddings` field shows the count (0 means no embeddings). **Running analyze without `--embeddings` will delete any previously generated embeddings.**

> Claude Code users: A PostToolUse hook handles this automatically after `git commit` and `git merge`.

## CLI

| Task | Read this skill file |
|------|---------------------|
| Understand architecture / "How does X work?" | `.claude/skills/gitnexus/gitnexus-exploring/SKILL.md` |
| Blast radius / "What breaks if I change X?" | `.claude/skills/gitnexus/gitnexus-impact-analysis/SKILL.md` |
| Trace bugs / "Why is X failing?" | `.claude/skills/gitnexus/gitnexus-debugging/SKILL.md` |
| Rename / extract / split / refactor | `.claude/skills/gitnexus/gitnexus-refactoring/SKILL.md` |
| Tools, resources, schema reference | `.claude/skills/gitnexus/gitnexus-guide/SKILL.md` |
| Index, status, clean, wiki CLI commands | `.claude/skills/gitnexus/gitnexus-cli/SKILL.md` |

<!-- gitnexus:end -->
