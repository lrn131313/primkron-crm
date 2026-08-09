# CRM Primkron — Project Instructions

## Stack
React 18 · Vite (SWC) · TypeScript · TailwindCSS · shadcn/ui (Radix) · TanStack Query v5 · React Router v6 · React Hook Form + Zod · Supabase · Sentry · Biome · Vitest · Playwright · Husky + lint-staged

## Dev server
Port **8080** — `http://localhost:8080`

## Done criteria
- `npm run typecheck` → zero errors (non-negotiable). Runs `tsc -b --noEmit`, walking `tsconfig.app.json` + `tsconfig.node.json`. Plain `npx tsc --noEmit` reads root `tsconfig.json` (`"files": []`) and silently returns 0 — do NOT use it.
- `npx vitest run` → all tests green, quote the summary line
- `npx playwright test` → green when routes/flows touched
- Browser verify on `http://localhost:8080` (Brave DevTools MCP) — zero console errors required

## Post-implementation sanity checks
Checks that `tsc` and AI reviewers miss:
1. **File paths** — every `import` resolves to a real file; migration files exist
2. **Supabase schema match** — `.from('table').select('column')` uses columns that exist; storage uploads match bucket `allowed_mime_types`; RLS applied for the role
3. **Cross-file contracts** — hook returns ↔ consumer expects. Watch for nullable vs required, joined/computed columns, optimistic-cache shape
4. **Config coherence** — `.env` / `.env.local` / Vercel env vars align; `vite.config.ts` / `tsconfig.json` / `biome.jsonc` don't conflict
5. **Runtime reachability** — Supabase edge functions deployed, RLS applied, env vars set on target platform

## Rules
- **🟥 Datele existente NU sunt criteriu de design** (regulă de proiect, 4 aug 2026). Ce e în bază acum a fost adăugat haotic, înainte ca regulile să existe. Nu proiecta în jurul lui și nu-l invoca drept contraargument: „dar avem 15 mașini fără preț de achiziție" nu e un motiv să nu faci câmpul obligatoriu. Concret, pentru **orice** funcție din **orice** modul:
  - Regula se impune pentru **intrările NOI** și se pune în **BAZĂ**, nu doar în formular. Măsurat: `price_ron` e obligatoriu în schema Zod, dar 15 din 54 de mașini disponibile n-au valoare — au intrat prin seed/import/API, pe lângă formular. O regulă care trăiește doar în interfață e o sugestie pentru cine intră pe ușa din față.
  - Rândurile vechi rămân neatinse, dar se **arată ca incomplete** („date lipsă", nu „—" și nu zero).
  - **Fără migrări care ghicesc** valori lipsă, fără cursuri istorice reconstituite, fără arheologie de date.
- **UI text**: Romanian
- **Cum explici (obligatoriu)**: scrie ca pentru un copil de 10 ani deștept. Nu simplifica adevărul — simplifică *vorbele*. Concret:
  - **Spune ÎNTÂI ce se vede**, apoi cauza. „Pe hârtia clientului scria «Lorem ipsum»" înainte de „`collectEmptyChips` intră doar pe nodurile `contractVariable`".
  - **Folosește o comparație** pentru orice noțiune tehnică. Un *chip* = o căsuță pe un formular care se completează singură. Un *comutator de lansare* = întrerupătorul de lumină pe care îl stingi până repari becul. Un *control negativ* = strici înadins ceva ca să vezi dacă alarma chiar sună.
  - **Numele din cod se traduc**: după fiecare `nume_de_variabilă` sau `fișier.ts`, pune imediat în paranteză ce înseamnă pe românește.
  - **De ce contează, nu doar ce s-a întâmplat.** Închide cu urmarea pentru dealer sau pentru client, nu cu detaliul de implementare.
  - Fără jargon nepregătit: „Schematron", „resolver", „idempotent" se explică o dată, la prima folosire, sau se înlocuiesc.
- **Commit + push**: only on explicit user request, never proactive
- **SQL migrations**: Claude writes AND runs them directly. **Primary path: Supabase MCP server** (`mcp__supabase__apply_migration` / `execute_sql` / `list_migrations` / `get_advisors` / `get_logs` / `deploy_edge_function`) — scoped to ref `rlimecnytanppzmgbtlp` via project `.mcp.json` (OAuth, no PAT). Fallback when MCP is down: Management API curl (`POST /v1/projects/{ref}/database/query`, see MEMORY.md). Old `supabase db push` still SASL-fails (DB_PASSWORD stale)
- **🔒 Funcțiile noi din `public` pornesc ÎNCHISE pentru `anon`** (de la 6 aug 2026). Un event trigger — `trg_functiile_noi_pornesc_inchise` — ia dreptul PUBLIC+anon la fiecare `CREATE FUNCTION`. `authenticated` și `service_role` îl primesc din regulile implicite Supabase, deci **migrările nu trebuie să adauge niciun GRANT**. Excepții în lista albă din funcția santinelă: `get_shared_car`, `get_shared_comparison`. Dacă o funcție nouă chiar trebuie să meargă fără cont, se adaugă acolo — nu cu `GRANT … TO anon`, care ar fi luat înapoi la următoarea recreare. ⚠️ `ALTER DEFAULT PRIVILEGES … REVOKE … FROM PUBLIC` **nu** rezolvă asta (implicitul Postgres se notează prin absență) — probat.
- **`apply_migration` îşi pune ORA lui, nu numărul din numele fişierului** (măsurat 9 aug 2026: fişier `20260809141820_…` → înscriere `20260809141847`). Numărul NU se poate alege dinainte: scrie fişierul, aplică, apoi **redenumeşte-l** cu versiunea întoarsă de bază. Altfel rămâne o pereche fantomă (aşa au apărut 35). Verificare: `python3 scripts/verifica-registrul-migrarilor.py` (cod 0 = curat; spune şi sub ce număr e fişierul).
- **RPC de întreţinere = doar `service_role`.** Santinela închide doar `anon`; `authenticated` primeşte EXECUTE implicit. Pentru funcţii care expun intern (ex. `registrul_migrarilor()`) adaugă explicit `revoke all … from authenticated`. Proba se face cu cheia publică REALĂ (`VITE_SUPABASE_PUBLISHABLE_KEY`) → aşteaptă `42501`; un `401 "No API key found"` înseamnă variabilă goală, adică probă falsă.
- **Linter/formatter**: Biome only (never ESLint)
- **Tests**: Vitest (`npx vitest run`)
- **Secrets**: all credentials in `.env.local` (gitignored), never in markdown files

## Supabase
Ref `rlimecnytanppzmgbtlp` · [Dashboard](https://supabase.com/dashboard/project/rlimecnytanppzmgbtlp) · credentials + edge functions list in `.env.local` / MEMORY.md

## Design System
`DESIGN-SYSTEM.md` is the single source of truth for tokens, spacing, patterns. Gold standard: Customers module. Read before any UI work.

## Project-specific patterns
- **Customer form**: 3-layer (schema → context → content). Entry: `src/features/customer-form/context/CustomerFormContext.tsx`. Read before touching form logic.
- **Customer mutations**: unified via `src/hooks/useCustomerMutations.ts` — handles both flat `Customer[]` and `InfiniteData<PageShape>` optimistic cache shapes with per-row rollback. Don't duplicate mutation logic in consumers.
- **Detail pages**: `useDetailPageTabs` + `DetailPageHeader` + sidebar config. Canonical: `CustomerDetailsPage` → see `useCustomerDetailPageHeader` + `useCustomerDetailsStats`.
- **⚠️ React Query cache dual-shape gotcha**: optimistic updates must handle both `Customer[]` (list views) and `InfiniteData<PageShape>` (infinite scroll) in the same mutation — spare consumers by using `useCustomerMutations`.

## Consultare externă — permisă oricând, fără să ceri voie
Ai voie (și e încurajat) să te consulți din proprie inițiativă ori de câte ori o întrebare te-ar bloca altfel:
- **Codex 5.6** — `codex exec --skip-git-repo-check --sandbox read-only -c model_reasoning_effort=high - < prompt.md`. ⚠️ Promptul se dă pe **stdin**; forma cu prompt pozițional se blochează așteptând stdin (verificat 4 aug 2026). Bun la critică adversarială: arhitectură, ordine de migrare, capcane de agregare. Cere-i explicit să spună **unde greșești**.
- **Perplexity** (`perplexity_ask` / `perplexity_research`) și **WebSearch** — pentru orice fapt legal, fiscal sau de bibliotecă. Legislația fiscală RO **nu se citează din memorie**, se verifică la sursă (Cod fiscal art. 282/290, norme metodologice, ghiduri ANAF).
- **Sub-agenți proprii** (Agent / Workflow) — cercetare paralelă pe module independente.

Regula din spate: **întreabă unealta, nu omul**, când răspunsul e verificabil. Rezervă întrebările pentru ce doar el știe — preferințe de produs, realitatea din curtea dealerului, decizii care schimbă bani reali.

## Code search tooling (priority order)
1. **GitNexus** (primary) — see `@.claude/gitnexus-rules.md` below
2. **ast-grep** — JSX/TSX structure (`ast-grep -p 'useState($A)' -l tsx`), zero false positives
3. **Grep** — only CSS classes, string literals, exact matches, config files
4. **LSP** — `goToDefinition`, `findReferences` for tracing types through imports

## Slash commands (manual)
- **`/review-all`** — 5 parallel reviewers (DeepSeek, Codex, Perplexity, Qwen, Grok) for semantic/risky changes. You're the decision-maker; evaluate reasoning, not votes. (Gemini + Gemma4 retired 2026-07-03.)
- **`/simplify`** — review changed code for reuse/quality/efficiency; fix issues found.

## Operational
- **GitNexus analyze**: always run with `--skip-agents-md --embeddings` (enforced by PreToolUse hook in `.claude/settings.json`). Without these flags the command rewrites CLAUDE.md and wipes embeddings.

## Seeding scripts
- **`scripts/seed-car-images.py`** — bulk-fetches Wikimedia Commons car photos (via Wikipedia REST summary API, no key needed) for any car in `public.cars` missing `primary_image_url`. Uploads to `car_images` bucket + sets the column. **Use for QA/demo data only** (CC-licensed, not for production listings — manufacturer press kits are preferred there). Usage: `source .env.local && python3 scripts/seed-car-images.py --dealership <uuid> [--stock-prefix SEED- --limit N --dry-run]`. Extend the `WIKI_MAP` dict in the file to override stock_number → Wikipedia article for tricky cars; auto-fallback uses `Make_Model`. Respects Wikimedia robot policy (3s rate-limit, descriptive User-Agent, prefers 800px thumbnails over multi-MB originals).

@.claude/gitnexus-rules.md
