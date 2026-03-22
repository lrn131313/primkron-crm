-- Drop existing SELECT policy on user_roles
DROP POLICY IF EXISTS "Users see own roles" ON public.user_roles;

-- Create new policy that allows dealership members to see each other's roles
CREATE POLICY "Users see dealership member roles"
ON public.user_roles
FOR SELECT
USING (
  user_id = auth.uid() 
  OR is_saas_admin(auth.uid())
  OR EXISTS (
    SELECT 1 FROM profiles p1
    JOIN profiles p2 ON p1.dealership_id = p2.dealership_id
    WHERE p1.id = auth.uid() 
    AND p2.id = user_roles.user_id
  )
);