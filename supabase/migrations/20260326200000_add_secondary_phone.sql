-- Add secondary phone field for all customer types
ALTER TABLE customers ADD COLUMN IF NOT EXISTS secondary_phone text;
