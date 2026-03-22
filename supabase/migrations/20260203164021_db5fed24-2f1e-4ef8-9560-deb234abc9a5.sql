-- Allow Owners to assign agent roles to users in their dealership
CREATE POLICY "Owners can assign agent roles"
ON user_roles FOR INSERT
WITH CHECK (
  role = 'agent' AND 
  is_dealership_owner(auth.uid())
);