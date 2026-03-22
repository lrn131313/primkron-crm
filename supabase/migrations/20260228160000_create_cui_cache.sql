-- Cache table for CUI lookup results (avoids repeated ANAF/ONRC calls)
CREATE TABLE IF NOT EXISTS cui_cache (
  cui TEXT PRIMARY KEY,
  result JSONB NOT NULL,
  cached_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for expiry queries
CREATE INDEX idx_cui_cache_cached_at ON cui_cache (cached_at);

-- Allow service_role full access (edge function uses service_role key)
ALTER TABLE cui_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access on cui_cache"
  ON cui_cache FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
