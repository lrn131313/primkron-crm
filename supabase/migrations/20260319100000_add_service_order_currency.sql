-- Add currency and exchange_rate columns to service_orders.
-- Frontend already uses these fields but they were missing from the table.

ALTER TABLE public.service_orders
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'RON'
    CHECK (currency IN ('RON', 'EUR')),
  ADD COLUMN IF NOT EXISTS exchange_rate numeric(8,4);
