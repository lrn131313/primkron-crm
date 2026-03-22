# CRM Primkron — Claude Code Project Instructions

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

### ENABLE_LSP_TOOL
Enabled via env var. Provides `goToDefinition`, `findReferences`, `hover` for TypeScript navigation.
Requires `typescript-language-server` (installed globally).

## Design System
Read `DESIGN-SYSTEM.md` before ANY UI work — it contains all patterns, tokens, and conventions.

## Rules
- Border radius: `rounded-md` (6px) everywhere
- UI text: Romanian
- No commits from section terminals — only MAIN terminal commits
- SQL migrations: write files only, don't execute
- Run `gemini-review.sh` after each completed component
