-- Extend sale pipeline with pre-decision stages + lost reason tracking
-- NOTE: This migration adds new enum values and columns. Write-only, not executed automatically.

-- Step 1: Add new enum values to sale_status
-- Pre-decision stages
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'prospect';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'calificat';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'oferta';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'negociere';

-- Post-decision stages (renamed flow)
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'castigat';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'pregatire_livrare';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'livrat';
ALTER TYPE sale_status ADD VALUE IF NOT EXISTS 'pierdut';

-- Step 2: Add lost_reason columns and deal_probability
ALTER TABLE sales ADD COLUMN IF NOT EXISTS lost_reason TEXT;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS lost_reason_detail TEXT;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS deal_probability INTEGER DEFAULT 0;

-- Step 3: CHECK constraint — lost_reason required when status = 'pierdut'
ALTER TABLE sales ADD CONSTRAINT chk_lost_reason_required
  CHECK (status <> 'pierdut' OR lost_reason IS NOT NULL);
