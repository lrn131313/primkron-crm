-- Add ANAF OAuth2 columns to dealership_settings
-- Supports both manual token and OAuth2 redirect flow

ALTER TABLE dealership_settings
  ADD COLUMN IF NOT EXISTS anaf_client_id TEXT,
  ADD COLUMN IF NOT EXISTS anaf_client_secret TEXT,
  ADD COLUMN IF NOT EXISTS anaf_refresh_token TEXT,
  ADD COLUMN IF NOT EXISTS anaf_token_type TEXT NOT NULL DEFAULT 'manual'
    CHECK (anaf_token_type IN ('manual', 'oauth2'));

COMMENT ON COLUMN dealership_settings.anaf_client_id IS 'ANAF OAuth2 client_id from SPV app registration';
COMMENT ON COLUMN dealership_settings.anaf_client_secret IS 'ANAF OAuth2 client_secret (encrypt in production)';
COMMENT ON COLUMN dealership_settings.anaf_refresh_token IS 'OAuth2 refresh_token for automatic token renewal';
COMMENT ON COLUMN dealership_settings.anaf_token_type IS 'manual = pasted token, oauth2 = redirect flow';
