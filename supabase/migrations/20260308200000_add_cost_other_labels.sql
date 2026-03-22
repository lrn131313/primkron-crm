-- Add label columns for custom cost fields
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS cost_other_label text;
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS cost_other_2_label text;
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS cost_other_3_label text;
