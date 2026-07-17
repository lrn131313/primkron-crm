# Documents Design Pass 2 (PVR, GDPR, CVC Național, Test Drive) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Autonomous overnight run (user away) — per [slice-autonomous feedback] proceed task→task without asking; pause only if a task fails verification 2×.

**Goal:** Bring the 4 remaining generated documents to the same typography/fidelity standard as the shipped `cvc_cadru` pass (2026-07-02, commit `945fc2bb`), then reseed + verify + Codex-review each.

**Architecture:** Each document is a ProseMirror-JSON template in `src/templates/defaults/*.ts` built from `builders.ts` atoms. The partner `.docx` drafts in `~/Desktop/PRIMKRON DOCUMENTS/` are ground truth for PVR/GDPR/CVCN formatting (OOXML runs: bold/underline/highlight/jc). Test Drive has NO draft → house-style alignment only. Changes land in the seeded global templates via `scripts/seed-default-templates.ts`; existing contracts keep frozen bodies.

**Tech Stack:** TipTap/ProseMirror JSON, TS, vitest, Supabase (seed via service role), python3 stdlib for OOXML extraction.

## Global Constraints

- UI text Romanian; diacritice corecte.
- Typecheck = `npm run typecheck` (NEVER bare `npx tsc --noEmit` — root tsconfig lies).
- Tests: `npx vitest run` all green (baseline 1535).
- Reseed cmd: `source .env.local && npx tsx scripts/seed-default-templates.ts` (reseeds ALL 7 templates; prod DB).
- **Reseed gotcha:** contracts freeze `body_json` at creation → always reseed BEFORE generating the fresh verification contract.
- Browser verify at `http://localhost:8080` (dev server already running), account GOLD TEST (browser already logged in). Console must be 0 errors.
- **House-style decision table (from shipped decisions — apply, do not relitigate):**
  - Font: Montserrat globally (already wired) — no per-doc font work.
  - Bold philosophy: KEEP CRM readable-bold (2026-06-16 decision #1). The ~10 cosmetic draft-vs-CRM bold mismatches (PVR-01..06, GDPR-03, OFERTA-03/04, CVCC-01) stay AS-IS unless the draft's OOXML shows a *chapter-heading* or *defined-term* pattern like cvc_cadru (headings bold+underline, defined terms bold) — those we DO replicate.
  - Prose paragraphs: justified via `jp()`.
  - Chapter/section subtitles: `boldUnderline`.
  - Key data chips (prices, dates, contract nr): `chip(..., {bold:true})` where draft bolds them.
  - Tables: BORDERED (2026-07-02 reversal) — global CSS, no per-doc work.
  - Signatories: `signatoryCols()` borderless 2-col table where a doc has a VÂNZĂTOR/CUMPĂRĂTOR pair.
- Shared-file safety: `builders.ts`/`specBlocks.ts` edits must keep already-shipped docs byte-identical — after ANY shared edit, run the byte-identity check (Task 0 Step 4) for `oferta` + `cvc_cadru` + `anexa_spec`.
- Commits: one per task on branch `feat/documents-design-pass-2` (author `-c user.email=stanoiloren20@gmail.com -c user.name=lrn131313`); push branch after each task; merge --no-ff → main + push ONCE at plan end (Task 6) so Vercel deploys once.
- GitNexus: template-body edits = content/mechanical (note "skipped impact: template content, tsc+vitest green" in commits). The CVCN-01 chip (types/resolver/hook touch) = SEMANTIC → run `mcp__gitnexus__impact` on the resolver/`useContracts` before editing; `mcp__gitnexus__detect_changes` before every commit.
- Codex verification per doc (user directive): `bash ~/.claude/scripts/codex-review.sh "src/templates/defaults/<file>.ts" "typography fidelity pass vs partner draft: validate ProseMirror JSON shape (marks arrays, attrs), no text drift vs previous content, chips intact"` — triage findings per [[feedback-review-all-false-positives]]; fix real ones, document rejects.

---

### Task 0: Tooling — OOXML extractor + `jp` hoist + identity harness

**Files:**
- Create: `/tmp/claude-1000/-home-lrn-Projects-CRM-dealership-companion/67123ab9-53fe-46b5-beb6-20e7933d7353/scratchpad/docx_fmt.py`
- Modify: `src/templates/defaults/builders.ts` (add `jp` export), `src/templates/defaults/cvcCadru.ts:84` (import `jp` instead of local)
- Create: scratchpad `render_body.mjs` identity harness

**Interfaces:**
- Produces: `python3 docx_fmt.py <draft.docx> > <slug>_fmt.json` → `[{i, style, jc, runs:[{t, b, u, hl, color}]}]` per paragraph.
- Produces: `node render_body.mjs <slug>` → prints md5 of `JSON.stringify(buildBody())` for a template (identity check).

- [ ] **Step 1: Write the extractor** (full code):

```python
#!/usr/bin/env python3
"""OOXML formatting extractor for partner drafts. Emits per-paragraph runs with
bold/underline/highlight/color + paragraph alignment. Stdlib only."""
import json, sys, zipfile
try:  # security-guidance hook: prefer defusedxml (XXE/billion-laughs)
    import defusedxml.ElementTree as ET  # type: ignore
except ImportError:
    # Trusted-input scope: parses ONLY our own partner drafts from ~/Desktop.
    import xml.etree.ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

def runs_of(p):
    out = []
    for r in p.findall(f"{W}r"):
        t = "".join(n.text or "" for n in r.findall(f"{W}t"))
        if not t:
            continue
        rpr = r.find(f"{W}rPr")
        b = u = False; hl = color = None; sz = None
        if rpr is not None:
            b = rpr.find(f"{W}b") is not None and (rpr.find(f"{W}b").get(f"{W}val") != "0")
            u_el = rpr.find(f"{W}u")
            u = u_el is not None and u_el.get(f"{W}val", "single") != "none"
            hl_el = rpr.find(f"{W}highlight")
            hl = hl_el.get(f"{W}val") if hl_el is not None else None
            c_el = rpr.find(f"{W}color")
            color = c_el.get(f"{W}val") if c_el is not None else None
            sz_el = rpr.find(f"{W}sz")
            sz = sz_el.get(f"{W}val") if sz_el is not None else None
        out.append({"t": t, "b": b, "u": u, "hl": hl, "color": color, "sz": sz})
    return out

def main(path):
    with zipfile.ZipFile(path) as z:
        xml = z.read("word/document.xml")
    root = ET.fromstring(xml)
    body = root.find(f"{W}body")
    paras = []
    for i, p in enumerate(body.iter(f"{W}p")):
        ppr = p.find(f"{W}pPr")
        jc = style = None
        if ppr is not None:
            jc_el = ppr.find(f"{W}jc"); jc = jc_el.get(f"{W}val") if jc_el is not None else None
            st = ppr.find(f"{W}pStyle"); style = st.get(f"{W}val") if st is not None else None
        rs = runs_of(p)
        if rs:
            paras.append({"i": i, "style": style, "jc": jc, "runs": rs})
    json.dump(paras, sys.stdout, ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main(sys.argv[1])
```

- [ ] **Step 2: Extract all 3 drafts** (quote paths — spaces):

```bash
S="/tmp/claude-1000/-home-lrn-Projects-CRM-dealership-companion/67123ab9-53fe-46b5-beb6-20e7933d7353/scratchpad"
python3 "$S/docx_fmt.py" "$HOME/Desktop/PRIMKRON DOCUMENTS/Draft - Anexa 3 - Proces Verbal Predare Primire auto rulat P.F.docx" > "$S/pvr_fmt.json"
python3 "$S/docx_fmt.py" "$HOME/Desktop/PRIMKRON DOCUMENTS/Draft - Anexa 2 - Acord Prelucrare Date - GDPR.docx" > "$S/gdpr_fmt.json"
python3 "$S/docx_fmt.py" "$HOME/Desktop/PRIMKRON DOCUMENTS/Draft - CVC Cadru National.docx" > "$S/cvcn_fmt.json"
wc -c "$S"/*_fmt.json   # each > 1KB expected
```

- [ ] **Step 3: Hoist `jp` to builders.** In `builders.ts` add below `center`:

```ts
/** Justified paragraph — prose default for contract bodies (cvc_cadru pattern). */
export const jp = (...content: JSONContent[]): JSONContent => align('justify', p(...content));
```

In `cvcCadru.ts` delete the local `const jp = ...` (line 84) and add `jp` to its `./builders` import.

- [ ] **Step 4: Identity harness + baseline.** Create scratchpad `render_body.mjs`:

```js
// usage: npx tsx render_body.mjs <slug>  (run from repo root)
import { createHash } from 'node:crypto';
import { DEFAULT_TEMPLATES } from '../../../Projects/CRM/dealership-companion/src/templates/defaults/index.ts';
const slug = process.argv[2];
const t = DEFAULT_TEMPLATES.find((x) => x.slug === slug);
if (!t) { console.error('unknown slug', slug); process.exit(1); }
console.log(slug, createHash('md5').update(JSON.stringify(t.body)).digest('hex'));
```

(Adjust to the actual export shape of `src/templates/defaults/index.ts` — read it first; if templates are functions, call them.) Record md5 for `oferta`, `cvc_cadru`, `anexa_spec` BEFORE any edit; re-run after Step 3 — all 3 MUST be unchanged (jp hoist is mechanical).

- [ ] **Step 5: Gates + commit**

```bash
npm run typecheck && npx vitest run src/templates
git checkout -b feat/documents-design-pass-2
git add -A && git -c user.email=stanoiloren20@gmail.com -c user.name=lrn131313 commit -m "refactor(templates): hoist jp() to builders (mechanical; byte-identical bodies)"
git push -u origin feat/documents-design-pass-2
```

---

### Task 1: PVR (`src/templates/defaults/pvr.ts`, 125 lines)

**Fidelity-audit context (2026-06-16, decided):** PVR-01..06 bold mismatches = KEEP CRM (readable-bold philosophy). PVR-07 `customer.party_identity` collapse = intentional. PVR-08 dotted „Documente predate" bulletList = faithful. So PVR work = *typography structure* only.

- [ ] **Step 1: Read** `pvr.ts` fully + `jq`-scan `pvr_fmt.json` for: (a) paragraphs with `jc:"both"` (justified) → apply `jp()` to matching prose paragraphs; (b) runs with `b:true` that are CHAPTER HEADINGS or DEFINED TERMS (cvc_cadru pattern) → `boldUnderline` for headings if the draft underlines them, plain `bold` otherwise; (c) yellow (`hl:"yellow"`) runs → confirm each is already a chip in `pvr.ts` (audit says yes, PVR had no missing chips); (d) title alignment (`jc:"center"`).
- [ ] **Step 2: Edit `pvr.ts`** applying ONLY what Step 1 evidences + house-style: prose → `jp()`, headings → per draft, signatory block → `signatoryCols()` if PVR ends in a Furnizor/Cumpărător two-column pair and isn't already using it (check; PVR-03/05/06 stay as decided). Keep every text string byte-identical (typography only — no wording changes).
- [ ] **Step 3: Gates:** `npm run typecheck && npx vitest run src/templates` (update `defaults.test.ts` ONLY if it asserts structure you legitimately changed — read the failing assertion first; never loosen a load-bearing test).
- [ ] **Step 4: Reseed** `source .env.local && npx tsx scripts/seed-default-templates.ts` → confirm output lists `pvr` updated; then SQL-check active row length via Supabase MCP `execute_sql`: `select slug, length(body_html) from document_templates where slug='pvr' and dealership_id is null;`
- [ ] **Step 5: Browser verify (brave-devtools):** on `localhost:8080` GOLD TEST → Documente → generate a FRESH `pvr` for an existing client/car → editor: justified prose visible (text-align justify computed), headings styled, chips render values, console 0 errors → open Preview: same. Screenshot both.
- [ ] **Step 6: Codex review** (command in Global Constraints, file `pvr.ts`) → triage → fix real findings → re-run gates if touched.
- [ ] **Step 7: Commit + push** `git add -A && git commit -m "feat(templates): pvr typography pass (draft-fidelity structure, justified prose)" && git push` (+detect_changes before).

---

### Task 2: GDPR (`src/templates/defaults/gdpr.ts`, 241 lines)

**Audit context:** GDPR-01 stale comment (fix it: comment says `contract.today`, code uses `contract.signed_date`). GDPR-02 trivial (draft merges Companie+Adresă in one ¶ — keep CRM two `p()`, documented). GDPR-03/04/05 declared deviations = KEEP. GDPR-06 operator data correctly chipped. Zero yellow fields.

- [ ] **Step 1: Read** `gdpr.ts` + scan `gdpr_fmt.json` same as PVR Step 1 (justify/bold-heading/underline patterns; GDPR is prose-heavy → expect many `jp()` conversions).
- [ ] **Step 2: Edit `gdpr.ts`**: prose → `jp()`; section labels stay h2 (GDPR-04 declared); fix the GDPR-01 stale doc-comment; signature block → check draft („Semnătură: ___" literal stays — Slice-5 decision).
- [ ] **Step 3–7:** identical gates → reseed (`slug='gdpr'`) → fresh-contract browser verify → Codex → commit `feat(templates): gdpr typography pass (justified prose, stale comment fix)` + push.

---

### Task 3: CVC Național (`src/templates/defaults/cvcNational.ts`, 199 lines) — includes the pending decisions

**Autonomous decisions (documented here, reversible):**
- **CVCN-01 (HIGH, missing date chip)** → IMPLEMENT chip `car.first_registration_date`, modeled EXACTLY on the shipped `car.battery` recipe: check `cars` schema first (`list_tables` / `execute_sql`) — if a suitable date column exists (e.g. `first_registration_date`), NO migration; else migration `2026…_cars_add_first_registration_date.sql` (`alter table cars add column first_registration_date date`) via `mcp__supabase__apply_migration`. Thread: `types.ts` Row/Insert/Update → car-form schema+emptyValues+carToFormValues → `BasicInfo`/`TechnicalSpecsTab` field („Data primei înmatriculări", date input, near An fabricație) → `CarSpecsCard` detail row → CHIP_CATALOG + resolver (`car.first_registration_date`, format `dd.MM.yyyy`) → `useContracts` car select + `Contract.car` type → `cvcNational.ts:139-141` replace static dots with the chip. Run `gitnexus_impact` on the resolver + useContracts BEFORE editing. Add resolver unit test mirroring battery's.
- **CVCN-02** → KEEP the `car.registration_number` chip (better UX than manual blank); log as intentional deviation in a code comment.
- **CVCN-03** → KEEP regular weight on the lower legal block (readable-bold philosophy #1); comment it.
- **CVCN-05 + footnotes** → KEEP omitted (regulated-form overlays; needs partner confirmation — leave a `// DEVIATION:` comment referencing the audit).

- [ ] **Step 1:** Schema check + `gitnexus_impact` (see above) → decide migration or not; if migration: write + `apply_migration` + verify column exists.
- [ ] **Step 2:** Thread the chip end-to-end (battery recipe order above). `npm run typecheck` after each layer.
- [ ] **Step 3:** Typography from `cvcn_fmt.json`: justified prose → `jp()`; official-form dotted lines stay; heading treatment per draft.
- [ ] **Step 4:** Gates: typecheck + `npx vitest run` (FULL — resolver + hooks touched).
- [ ] **Step 5:** Reseed → browser verify: fresh `cvc_national` contract on a car WITH the new date filled (edit the GOLD TEST car in UI first) → chip renders `dd.MM.yyyy`; also form field + CarSpecsCard row visible; console 0.
- [ ] **Step 6:** Codex review on `cvcNational.ts` + the resolver file with focus „new chip end-to-end: schema/types/resolver/select alignment, null-safety when date missing".
- [ ] **Step 7:** Commit `feat(documents): cvc_national date chip (CVCN-01) + typography pass` + push. (This is the semantic task — detect_changes + impact noted in message.)

---

### Task 4: Test Drive (`src/templates/defaults/testDrive.ts`, 99 lines) — house-style only (NO draft exists)

- [ ] **Step 1:** Read `testDrive.ts`; apply house-style: title centered bold; prose → `jp()`; key chips (date/oră/client/mașină) bold where they're the operative data; signature area → `signatoryCols()` if it has a two-party signature (Dealer/Client) and currently uses ad-hoc paragraphs; keep all wording.
- [ ] **Step 2:** Gates (typecheck + vitest src/templates) → reseed → fresh test-drive doc browser verify → Codex review → commit `feat(templates): test_drive house-style pass` + push.

---

### Task 5: Cross-doc regression sweep

- [ ] **Step 1:** Byte-identity re-check for `oferta`, `cvc_cadru`, `anexa_spec` via the Task 0 harness — if `builders.ts`/`specBlocks.ts` changed and hashes moved, STOP and inspect the diff (only acceptable if a deliberate shared fix; document).
- [ ] **Step 2:** Full `npx vitest run` (expect ≥1535 green) + `npm run typecheck` + biome on touched files (`npx biome check src/templates scripts 2>&1 | tail -5`).
- [ ] **Step 3:** Browser smoke: open one EXISTING old contract (frozen body) → renders unchanged, console 0 (defensive-parse guarantee).

### Task 6: Integrate

- [ ] **Step 1:** `gitnexus_detect_changes({scope:"compare", base_ref:"main"})` → confirm expected scope only.
- [ ] **Step 2:** Merge + push (single deploy): `git checkout main && git merge --no-ff feat/documents-design-pass-2 -m "merge: documents design pass 2 (pvr, gdpr, cvc_national, test_drive)" && git push origin main feat/documents-design-pass-2` (author flags on merge).
- [ ] **Step 3:** Confirm Vercel deploy Ready (`vercel ls` in CRM project or GitHub checks) + prod template rows updated (already reseeded).
- [ ] **Step 4:** Update memory `project_documents_design_pass_2026_06_26.md` (append shipped state + decisions CVCN-01/02/03/05) + mark task complete.
