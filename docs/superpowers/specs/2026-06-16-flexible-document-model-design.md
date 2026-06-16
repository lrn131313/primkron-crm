# Flexible document model — typed uploads block generation (2026-06-16)

Status: **DESIGN — author decided autonomously** (user delegated „Iei deciziile singur" for the 8h run). Documented for user review on return. Built in vertical sub-slices, each verified + `/review-all`'d.

## Goal (user, verbatim intent)
When uploading a document to a **car / customer / sale**, let the user optionally tag it as one of the CRM document types **or** „Alt tip" (generic). If a typed upload exists for an entity (e.g. tagged `cvc_cadru`), the CRM must **block generating a new in-app document of that same type** for that entity — the dealer signed it on paper and uploaded a scan, so a fresh generated one would duplicate it. This is the freestyle/external-document option.

Synergy with the standalone-annex feature (#1, shipped `d147aa7c`): paper `cvc_cadru` uploaded → generating a new `cvc_cadru` is blocked → the dealer unchecks „Contract cadru" and generates the annex **standalone**. The two features compose cleanly.

## Current architecture (Explore 2026-06-16)
- Generated documents live in `contracts` (has `document_type`, `dealership_id`, `customer_id`, `car_id`, `parent_contract_id`). **No source/origin column.**
- Three **separate, parallel generic upload tables**, identical migration pattern (storage_path source-of-truth, private bucket, dealership-scoped RLS, soft-delete):
  - `car_documents` (car_id) → bucket `customer-files`, hook `useCarDocuments`, UI `CarDocumentsTab.tsx`
  - `customer_documents` (customer_id, optional deal_id) → bucket `customer-files`, hook `useCustomerDocuments`, UI `customers/DocumentsTab.tsx`
  - `sale_documents` (sale_id) → bucket `sale-files`, hook `useSaleDocuments`, UI `sales/detail/SaleDocumentsTab.tsx`
  - **None have a document-type column.**
- Type registry: `src/lib/documentTypeGroups.ts` + `document_types` table. 7 canonical types: `oferta, cvc_cadru, anexa_spec, gdpr, pvr, cvc_national, test_drive` (+ custom types possible in the registry).
- Existing dedup: partial UNIQUE INDEX `contracts_parent_annex_uniq (parent_contract_id, document_type) WHERE parent_contract_id IS NOT NULL AND status <> 'cancelled'` — annex-per-parent only. No standalone-type-per-entity dedup exists.
- Generation entry point: `DocumentFormPage.handleSubmit` — has `data.document_type`, `data.customer_id`, `data.car_id`.

## Decisions (consulted Perplexity 2026-06-16; overruled its over-engineering)

### D1 — Storage: nullable column per table (NOT a junction table)
Add `crm_document_type text NULL` to each of the 3 upload tables. `NULL` = „Alt tip"/generic (the existing `description` holds any free label). Non-null = tagged as that CRM type.
- **Why A over B (junction):** the 3 tables are already identical siblings; one nullable column each mirrors the schema's own convention. A junction table introduces a new abstraction matching nothing else, justified only by a hypothetical 4th entity (YAGNI). A is reversible (drop column) and additive (no data migration).
- **Constraint:** FK to `document_types` registry slug **if** that table has a clean global slug key (verified in slice 2a); else plain `text` validated app-side against the registry. No hardcoded CHECK list (brittle when custom types are added).

### D2 — Gate: client-side in `handleSubmit`, hard block (NOT a DB trigger)
Before creating a document of type T for customer C / car K, query the upload tables for a non-null `crm_document_type = T` scoped to C / K. If found → block with a clear toast and abort (no contract created).
- **Why client-side, not a DB trigger + advisory lock (Perplexity's suggestion):** this is a **workflow/UX guard**, not a data-integrity invariant. The only bypass is the dealer racing themselves (upload-tag + generate in the same second) or hand-crafting PostgREST calls against their own data — not a real threat. The miss-consequence is a deletable duplicate. A cross-table BEFORE-INSERT trigger on `contracts` reading 3 tables on **every** insert is disproportionate complexity + perf cost. The annex UNIQUE INDEX stays the integrity layer where a true invariant belongs.
- **Hard block** (toast.error + return), matching „nu vei mai putea genera". Escape hatch in the message: delete or re-tag the upload. Tagging is opt-in (default untagged), so a mis-tag requires deliberate action.
- **Gate scope phase 1:** the directly-submitted `document_type`, keyed on `customer_id` (customer_documents) + `car_id` (car_documents) — the two IDs the form always reasons about. `sale_documents` scope + gating the package's *extra* opt-in annexes + cvc_cadru-upload awareness inside `DocumentPackageDialog` = documented phase-2 follow-ups.

### D3 — Tagged upload does NOT create a `contracts` row
The tag is metadata on the upload table only. `contracts` stays „generated-in-app docs". This avoids fake contract rows, contract_number generation, and the state machine for non-generated docs. The gate READS the upload tables; it never writes `contracts`.

## Sub-slices (vertical; each: implement → typecheck/tests → commit; gate slice also `/review-all`)
- **2a — Schema + types.** Migration: `crm_document_type` on the 3 tables (+ FK if clean). `types.ts` Row/Insert/Update ×3. Verify: typecheck, migration live (Supabase MCP/Mgmt API), col exists.
- **2b — Upload UI + display.** Shared `<DocumentTypeTagSelect>` (7 types + „Alt tip" default). Wire into the 3 upload affordances + pass through the 3 hooks' insert. Badge on tagged uploads in the 3 doc tabs. Verify: typecheck, tests, browser.
- **2c — Generation gate.** Helper (e.g. `findUploadedTypedDoc({dealershipId, customerId, carId, documentType})`) reading customer_documents + car_documents. Block in `handleSubmit` (early, before package/auto-link/single branches). Verify: typecheck, unit test for the gate, browser. **`/review-all`** (DB read + gate logic).

## Touch list
- 3 migrations (or 1 combined) — `crm_document_type` column.
- `types.ts` — 3 tables Row/Insert/Update.
- New `src/components/documents/DocumentTypeTagSelect.tsx`.
- `useCarDocuments.ts`, `useCustomerDocuments.ts`, `useSaleDocuments.ts` — accept + insert the new field.
- `CarDocumentsTab.tsx`, `customers/DocumentsTab.tsx`, `sales/detail/SaleDocumentsTab.tsx` — selector + badge.
- New gate helper + wire into `DocumentFormPage.handleSubmit`.

## Open / deferred (phase 2)
- `sale_documents` in the gate (map sale → customer/car, or gate when generating from a sale context).
- Gate the package's extra opt-in annexes individually against uploads.
- Surface „contract cadru încărcat" awareness inside `DocumentPackageDialog`.
- „Vezi documentul" link in the block toast (needs a signed-URL fetch for the specific upload).
