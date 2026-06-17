-- Flexible document model (#2): let an uploaded file be tagged as one of the
-- CRM document types (oferta, cvc_cadru, anexa_spec, gdpr, pvr, cvc_national,
-- test_drive). NULL = „Alt tip" / generic upload (the dealer signed the doc on
-- paper and uploaded a scan, or it's an unrelated file). When a typed upload
-- exists for an entity, the app blocks generating a NEW in-app document of
-- that type for that entity. The block is a client-side workflow guard in
-- DocumentFormPage.handleSubmit — NOT a data-integrity invariant — so no
-- cross-table trigger here; the annex UNIQUE INDEX remains the integrity layer.
-- See docs/superpowers/specs/2026-06-16-flexible-document-model-design.md.
--
-- Plain nullable text, validated app-side against the document_types registry:
--   - no FK: document_types.slug is NOT unique (it carries a nullable
--     dealership_id for global vs per-dealer rows), so it can't be an FK target;
--   - no CHECK list: custom types are registry-driven and a hardcoded CHECK
--     would be brittle when a dealer adds a custom type.
ALTER TABLE public.car_documents      ADD COLUMN IF NOT EXISTS crm_document_type text;
ALTER TABLE public.customer_documents ADD COLUMN IF NOT EXISTS crm_document_type text;
ALTER TABLE public.sale_documents     ADD COLUMN IF NOT EXISTS crm_document_type text;

-- Partial indexes for the generation gate's lookups (typed uploads only — the
-- vast majority of uploads stay untagged/NULL). deleted_at is intentionally
-- NOT in the predicate: only car_documents has that column, and the runtime
-- gate query filters it there; keeping the index predicate uniform avoids a
-- column-existence mismatch across the three tables.
CREATE INDEX IF NOT EXISTS car_documents_crm_type_idx
  ON public.car_documents (car_id, crm_document_type)
  WHERE crm_document_type IS NOT NULL;
CREATE INDEX IF NOT EXISTS customer_documents_crm_type_idx
  ON public.customer_documents (customer_id, crm_document_type)
  WHERE crm_document_type IS NOT NULL;
CREATE INDEX IF NOT EXISTS sale_documents_crm_type_idx
  ON public.sale_documents (sale_id, crm_document_type)
  WHERE crm_document_type IS NOT NULL;
