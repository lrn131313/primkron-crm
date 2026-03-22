-- Fix missing profiles for existing agents
-- This inserts profiles for users who have a role but no profile entry

INSERT INTO public.profiles (id, email, full_name, dealership_id, is_active)
SELECT 
  u.id,
  u.email,
  COALESCE(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
  (
    -- Get dealership_id from owner in the same dealership context
    SELECT p.dealership_id 
    FROM public.profiles p 
    JOIN public.user_roles ur2 ON p.id = ur2.user_id 
    WHERE ur2.role = 'owner' 
    LIMIT 1
  ),
  true
FROM auth.users u
JOIN public.user_roles ur ON u.id = ur.user_id
WHERE ur.role = 'agent'
AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id);