-- Store checkbox state for "Aceeași cu reprezentantul legal" (PJ contact person sync)
ALTER TABLE customers ADD COLUMN IF NOT EXISTS contact_same_as_representative boolean DEFAULT false;
