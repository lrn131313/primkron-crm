-- =============================================================
-- Email Features: FTS, Auto-Reply, Bounce Suppression, Tracking
-- =============================================================

-- 1. Full-text search on emails
ALTER TABLE public.emails ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(subject, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(body_text, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(from_address, '')), 'C')
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_emails_search ON public.emails USING GIN (search_vector);

-- RPC for email search
CREATE OR REPLACE FUNCTION public.search_emails(p_query TEXT, p_account_id UUID DEFAULT NULL)
RETURNS SETOF public.emails
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT e.*
  FROM emails e
  WHERE e.dealership_id = get_user_dealership_id(auth.uid())
    AND e.search_vector @@ plainto_tsquery('simple', p_query)
    AND (p_account_id IS NULL OR e.account_id = p_account_id)
  ORDER BY ts_rank(e.search_vector, plainto_tsquery('simple', p_query)) DESC
  LIMIT 50;
END;
$$;

-- 2. Auto-Reply / Out-of-Office fields on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email_auto_reply_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS email_auto_reply_message TEXT,
  ADD COLUMN IF NOT EXISTS email_auto_reply_start TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS email_auto_reply_end TIMESTAMPTZ;

-- 3. Bounce suppression list
CREATE TABLE IF NOT EXISTS public.email_suppression_list (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  email_address TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'hard_bounce' CHECK (reason IN ('hard_bounce', 'complaint', 'manual')),
  bounced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(dealership_id, email_address)
);

ALTER TABLE public.email_suppression_list ENABLE ROW LEVEL SECURITY;

CREATE POLICY "esl_select" ON public.email_suppression_list FOR SELECT
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "esl_delete" ON public.email_suppression_list FOR DELETE
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

-- 4. Open/Click tracking toggles on dealership_settings
ALTER TABLE public.dealership_settings
  ADD COLUMN IF NOT EXISTS email_open_tracking BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS email_click_tracking BOOLEAN NOT NULL DEFAULT false;

-- 5. Send delay setting (for undo send)
ALTER TABLE public.dealership_settings
  ADD COLUMN IF NOT EXISTS send_delay_seconds INT NOT NULL DEFAULT 10;
