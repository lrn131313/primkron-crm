-- =============================================================================
-- Drop onrc_companies to reduce DB size for Free plan
-- 3.9M rows (~400MB) — backup at ~/Documents/onrc_clean_backup_3.9M_rows.csv
-- Restore with: bash scripts/import-onrc.sh (when back on Pro)
-- =============================================================================

DROP TABLE IF EXISTS public.onrc_companies;
