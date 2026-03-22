-- Add missing/new fields to cars table
-- Fields: inspection, accident details, financing, market value, featured

-- Single ALTER to minimize lock contention
ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS inspection_passed boolean,
  ADD COLUMN IF NOT EXISTS inspection_date date,
  ADD COLUMN IF NOT EXISTS inspection_notes text,
  ADD COLUMN IF NOT EXISTS accident_details text,
  ADD COLUMN IF NOT EXISTS flood_damaged boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS frame_damage boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS financing_available boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS trade_in_value numeric(10,2),
  ADD COLUMN IF NOT EXISTS market_value_estimated numeric(10,2),
  ADD COLUMN IF NOT EXISTS featured boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS featured_until date;
