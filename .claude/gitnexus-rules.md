# GitNexus Rules

Project indexed as **dealership-companion** (6127 symbols, 296 execution flows). MCP tools are installed. Staleness warnings arrive via the PostToolUse hook after git commit/merge.

## Always do

- **Impact analysis before SEMANTIC changes.** Run `gitnexus_impact({target, direction: "upstream"})` before editing a function signature, interface/context shape, public export, or observable behavior. Report blast radius (direct callers, affected processes, risk) to the user.
- **`gitnexus_detect_changes()` before every commit** — cheap scope check, always on.
- **Use `gitnexus_query({query})` to navigate unfamiliar code**, not grep. Returns process-grouped, ranked execution flows.
- **Use `gitnexus_context({name})` for 360° view** on a symbol — callers, callees, flow participation.

## Mechanical vs semantic

**Mechanical** changes (file splits, pure relocations, renames of locals) are equivalent to `tsc --noEmit` + tests — skip impact and say so in the commit: `"skipped impact: mechanical split, tsc + N tests green"`.

**Semantic** changes (signatures, interfaces, exported behavior) require impact analysis. No exceptions.

## When debugging

1. `gitnexus_query({query: "<error/symptom>"})` → find related execution flows
2. `gitnexus_context({name: "<suspect>"})` → all callers, callees, process participation
3. Read `gitnexus://repo/dealership-companion/process/{name}` → full step-by-step trace
4. For regressions: `gitnexus_detect_changes({scope: "compare", base_ref: "main"})`

## When refactoring

- **Renames**: always use `gitnexus_rename({symbol_name, new_name, dry_run: true})` first. Review graph edits (safe) + text_search edits (manual review). Then dry_run: false.
- **Extracting/splitting**: `gitnexus_context` + `gitnexus_impact` before moving code.
- After: `gitnexus_detect_changes({scope: "all"})` to confirm expected diff.

## Never do

- NEVER rename symbols with find-and-replace — use `gitnexus_rename`.
- NEVER commit without `gitnexus_detect_changes`.
- NEVER run `gitnexus_impact` on a stale index (refresh first or downgrade to tsc+tests and say so).
- NEVER run `npx gitnexus analyze` without `--skip-agents-md` (enforced by PreToolUse hook — rewrites CLAUDE.md without it).
- Prefer `--embeddings` whenever possible (semantic query ranking). Currently blocked locally by `/usr/lib/node_modules/gitnexus/node_modules/@huggingface/transformers/.cache` root-owned — needs one-time `sudo chown -R $(whoami)` on that dir. Once embeddings > 0 in `.gitnexus/meta.json`, re-tighten the hook to also require `--embeddings` (prevents silent wipe).

## Self-check before finishing a task

1. Impact run for all semantic edits (or explicit "skipped impact: mechanical" note)
2. No HIGH/CRITICAL risk warnings ignored
3. `gitnexus_detect_changes` confirms expected scope
4. All d=1 (WILL BREAK) dependents updated

Deep-dive guidance: `.claude/skills/gitnexus/*` (exploring, impact-analysis, debugging, refactoring, guide, cli, pr-review).
