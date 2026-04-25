-- ============================================================================
-- INV-39: Pipeline activity_log description normalization
-- ============================================================================
-- Aligns legacy "Deal …" / "Lead status …" wording to the canonical
-- "Oportunitate …" form (feminine entity, gender-matched participles).
-- New writes from usePipelineMutations.ts already use the new form; this
-- backfills history.
-- ============================================================================

-- 1. Stage / status changes:  "Lead status: <stage>"  →  "Oportunitate actualizată: <stage>"
UPDATE public.activity_log
SET description = regexp_replace(
  description,
  '^[Ll]ead status:\s*',
  'Oportunitate actualizată: '
)
WHERE entity_type IN ('sales_pipeline', 'deals')
  AND description ~* '^lead status:'
  AND description !~* '^oportunitate';

-- 2. Creates:  "Deal creat: <name>"  →  "Oportunitate creată: <name>"
UPDATE public.activity_log
SET description = regexp_replace(
  description,
  '^[Dd]eal creat:\s*',
  'Oportunitate creată: '
)
WHERE entity_type IN ('sales_pipeline', 'deals')
  AND description ~* '^deal creat:'
  AND description !~* '^oportunitate';

-- 3. Updates:  "Deal actualizat: <name>"  →  "Oportunitate actualizată: <name>"
UPDATE public.activity_log
SET description = regexp_replace(
  description,
  '^[Dd]eal actualizat:\s*',
  'Oportunitate actualizată: '
)
WHERE entity_type IN ('sales_pipeline', 'deals')
  AND description ~* '^deal actualizat:'
  AND description !~* '^oportunitate';

-- 4. Deletes:  "Deal șters: <name>"  →  "Oportunitate ștearsă: <name>"
UPDATE public.activity_log
SET description = regexp_replace(
  description,
  '^[Dd]eal [șs]ters:\s*',
  'Oportunitate ștearsă: '
)
WHERE entity_type IN ('sales_pipeline', 'deals')
  AND description ~* '^deal [șs]ters:'
  AND description !~* '^oportunitate';

-- 5. Verify (informational): list any rows that still don't match the canonical
-- prefix. Should be empty after the four passes above; if not, the bare-word
-- patterns can be widened to match additional historical drift.
DO $$
DECLARE
  drift_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO drift_count
  FROM public.activity_log
  WHERE entity_type IN ('sales_pipeline', 'deals')
    AND description !~* '^(oportunitate|notă|atașament|status_changed)'
    AND description IS NOT NULL
    AND description <> '';

  IF drift_count > 0 THEN
    RAISE NOTICE 'INV-39 backfill: % activity_log rows still have non-canonical descriptions (review manually)', drift_count;
  END IF;
END $$;
