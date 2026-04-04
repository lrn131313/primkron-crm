-- =============================================================================
-- Messages Redesign — Schema additions, trigger fixes, cleanup
--
-- Fixes:
-- 1. Missing trigger: new dealerships don't get General/Anunțuri channels
-- 2. Orphaned channels for deleted dealership 6ff84664
-- 3. Adds last_message_at/preview on channels for sidebar sort
-- 4. Adds idempotency_key on messages to prevent duplicates
-- =============================================================================

-- ─── 1. CRITICAL FIX: Auto-create channels for new dealerships ──────────────

CREATE OR REPLACE FUNCTION public.handle_new_dealership_channels()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM public.init_dealership_channels(NEW.id);
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_init_new_dealership_channels
    AFTER INSERT ON public.dealerships
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_dealership_channels();

-- ─── 2. Backfill: ensure ALL existing dealerships have channels ─────────────

DO $$
DECLARE
    v_dealership RECORD;
BEGIN
    FOR v_dealership IN
        SELECT id FROM public.dealerships WHERE deleted_at IS NULL
    LOOP
        PERFORM public.init_dealership_channels(v_dealership.id);
    END LOOP;
END;
$$;

-- ─── 3. Cleanup: remove orphaned channels + members + messages ──────────────

-- Delete channels whose dealership no longer exists
DELETE FROM public.team_channels
WHERE dealership_id NOT IN (SELECT id FROM public.dealerships);

-- ─── 4. Schema: last_message_at + last_message_preview on channels ──────────

ALTER TABLE public.team_channels
    ADD COLUMN IF NOT EXISTS last_message_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_message_preview TEXT;

-- Backfill last_message_at/preview from existing messages
UPDATE public.team_channels tc SET
    last_message_at = sub.created_at,
    last_message_preview = LEFT(sub.content, 100)
FROM (
    SELECT DISTINCT ON (channel_id)
        channel_id, created_at, content
    FROM public.team_messages
    WHERE deleted_at IS NULL
    ORDER BY channel_id, created_at DESC
) sub
WHERE tc.id = sub.channel_id;

-- Index for sidebar sort
CREATE INDEX IF NOT EXISTS idx_tc_last_message_at
    ON public.team_channels (dealership_id, last_message_at DESC NULLS LAST);

-- Trigger to keep last_message_at/preview updated on new messages
CREATE OR REPLACE FUNCTION public.update_channel_last_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.team_channels SET
        last_message_at = NEW.created_at,
        last_message_preview = LEFT(NEW.content, 100)
    WHERE id = NEW.channel_id;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_update_channel_last_message
    AFTER INSERT ON public.team_messages
    FOR EACH ROW
    EXECUTE FUNCTION public.update_channel_last_message();

-- ─── 5. Schema: idempotency_key on messages ─────────────────────────────────

ALTER TABLE public.team_messages
    ADD COLUMN IF NOT EXISTS idempotency_key UUID;

-- Unique constraint (partial — only non-null keys)
CREATE UNIQUE INDEX IF NOT EXISTS idx_tm_idempotency_key
    ON public.team_messages (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

-- ─── 6. Notify PostgREST to reload schema cache ────────────────────────────

NOTIFY pgrst, 'reload schema';
