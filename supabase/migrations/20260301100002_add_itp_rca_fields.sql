-- Add ITP and RCA expiry date columns to cars table
-- Used by AlertsItpRcaCard dashboard component

ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS itp_expiry_date DATE;
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS rca_expiry_date DATE;

-- Indexes for efficient querying of expiring documents (only for non-sold cars)
CREATE INDEX IF NOT EXISTS idx_cars_itp_expiry
  ON public.cars (dealership_id, itp_expiry_date)
  WHERE status != 'sold' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_cars_rca_expiry
  ON public.cars (dealership_id, rca_expiry_date)
  WHERE status != 'sold' AND deleted_at IS NULL;
