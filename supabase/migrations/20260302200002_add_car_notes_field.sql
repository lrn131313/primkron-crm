-- Add notes field to cars table for internal observations
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS notes TEXT;

-- Comment
COMMENT ON COLUMN public.cars.notes IS 'Internal notes/observations about the car';
