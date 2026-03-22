-- Add first_name and last_name columns to profiles
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS first_name text,
ADD COLUMN IF NOT EXISTS last_name text;

-- Migrate existing data: split full_name into first_name and last_name
UPDATE public.profiles
SET 
  first_name = TRIM(split_part(full_name, ' ', 1)),
  last_name = TRIM(
    CASE 
      WHEN position(' ' in full_name) > 0 
      THEN substring(full_name from position(' ' in full_name) + 1)
      ELSE ''
    END
  )
WHERE first_name IS NULL OR last_name IS NULL;

-- Create function to auto-generate full_name from first_name and last_name
CREATE OR REPLACE FUNCTION public.sync_full_name()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- If first_name or last_name are provided, update full_name
  IF NEW.first_name IS NOT NULL OR NEW.last_name IS NOT NULL THEN
    NEW.full_name = TRIM(COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, ''));
  END IF;
  RETURN NEW;
END;
$$;

-- Create trigger to sync full_name on insert/update
DROP TRIGGER IF EXISTS sync_profile_full_name ON public.profiles;
CREATE TRIGGER sync_profile_full_name
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.sync_full_name();