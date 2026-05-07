-- D-U7 Slice 1 — track the original (pre-signing) PDF path on contracts.
--
-- Until now the only persisted PDF was `signed_pdf_path`, populated by the
-- Documenso webhook on completion. The pre-signing PDF was rendered on
-- demand from `body_html` + dealership/customer data and never stored.
-- That meant once a contract was signed there was no way to compare the
-- original generated artifact with the signed combined PDF Documenso
-- returns (witness boxes, audit log appendix, etc. differ).
--
-- We now save the rendered PDF at submit-to-docuseal time into the same
-- private `contract-files` bucket under
--   {dealership_id}/contracts/original/{contract_id}.pdf
-- and store the path here. The "Versiuni document" UI surfaces all three
-- stages (ciornă / original / semnat) per contract.
--
-- Nullable: existing rows retain NULL; populated only on next submit.

ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS original_pdf_path TEXT;

COMMENT ON COLUMN public.contracts.original_pdf_path IS
  'Storage path of the rendered PDF before sending to Documenso. Bucket: contract-files. Pattern: {dealership_id}/contracts/original/{contract_id}.pdf. Set by /api/submit-to-docuseal; null for contracts that never reached "trimis" status.';
