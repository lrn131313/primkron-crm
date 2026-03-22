-- Add SPV (e-Factura) token columns to dealership_settings
ALTER TABLE dealership_settings
  ADD COLUMN IF NOT EXISTS spv_token TEXT,
  ADD COLUMN IF NOT EXISTS spv_token_saved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS spv_token_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS spv_test_mode BOOLEAN NOT NULL DEFAULT true;

-- Add comment for documentation
COMMENT ON COLUMN dealership_settings.spv_token IS 'OAuth2 token obtained from ANAF SPV portal';
COMMENT ON COLUMN dealership_settings.spv_token_saved_at IS 'When the token was saved';
COMMENT ON COLUMN dealership_settings.spv_token_expires_at IS 'Token expiry date (90 days from save)';
COMMENT ON COLUMN dealership_settings.spv_test_mode IS 'If true, use ANAF test endpoint instead of production';
