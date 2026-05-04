-- =============================================================================
-- D-U6 Slice 4a — `contracts` editor columns
--
-- Adds the storage backing for the new <DocumentEditor> (Tiptap):
--   * `body_json`     — Tiptap JSON document (source of truth for the editor).
--   * `body_html`     — rendered HTML (PDF generator + read-only previews).
--   * `version`       — optimistic-lock counter for concurrent saves; increments
--                       in a BEFORE UPDATE trigger.
--
-- Slice 5 will add `contract_field_bindings` + `contract_sync_events` for the
-- bidirectional sync flow. We're not provisioning that yet.
-- =============================================================================

ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS body_json JSONB,
  ADD COLUMN IF NOT EXISTS body_html TEXT,
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

-- Optimistic-lock trigger: every UPDATE increments the version counter.
CREATE OR REPLACE FUNCTION public.bump_contracts_version()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NEW.version = OLD.version THEN
    NEW.version := OLD.version + 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS contracts_bump_version ON public.contracts;
CREATE TRIGGER contracts_bump_version
  BEFORE UPDATE ON public.contracts
  FOR EACH ROW
  EXECUTE FUNCTION public.bump_contracts_version();

NOTIFY pgrst, 'reload schema';
