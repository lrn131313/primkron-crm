-- supabase/migrations/20260614120000_contract_lei_conversion.sql
-- Per-contract lei conversion for the national form (cvc_national).
-- Car prices are EUR-canonical; lei = sale_price (EUR) × effective rate.
-- lei_rate_used is the rate snapshotted at "Marchează generat" (audit /
-- stability record — the lei text is already frozen into body_html via
-- freezeChips, so no immutability trigger is needed).
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS lei_rate_mode TEXT NOT NULL DEFAULT 'bnr',
  ADD COLUMN IF NOT EXISTS lei_manual_rate NUMERIC,
  ADD COLUMN IF NOT EXISTS lei_rate_used NUMERIC;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contracts_lei_rate_mode_check') THEN
    ALTER TABLE public.contracts
      ADD CONSTRAINT contracts_lei_rate_mode_check
      CHECK (lei_rate_mode IN ('bnr', 'bnr_plus1', 'manual'));
  END IF;
END $$;

COMMENT ON COLUMN public.contracts.lei_rate_mode  IS 'Lei conversion mode (national form): bnr | bnr_plus1 | manual';
COMMENT ON COLUMN public.contracts.lei_manual_rate IS 'Manual EUR→RON rate; used only when lei_rate_mode = manual';
COMMENT ON COLUMN public.contracts.lei_rate_used   IS 'Effective EUR→RON rate snapshotted at generate (audit/stability)';
