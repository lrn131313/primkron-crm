-- Add structured financing columns to sales
ALTER TABLE sales ADD COLUMN IF NOT EXISTS monthly_rate numeric;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS financing_status text;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS financing_type text;
