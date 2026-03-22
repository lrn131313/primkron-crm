-- Branches table (puncte de lucru)
CREATE TABLE IF NOT EXISTS public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id),
  name TEXT NOT NULL,
  code TEXT,
  address TEXT,
  city TEXT,
  county TEXT,
  phone TEXT,
  email TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_branches_dealership ON public.branches(dealership_id);

-- RLS
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "branches_select" ON public.branches
  FOR SELECT USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "branches_manage" ON public.branches
  FOR ALL USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

-- Add branch_id to profiles (agent's default branch)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS default_branch_id UUID REFERENCES public.branches(id);

-- Updated_at trigger
CREATE TRIGGER trg_branches_updated_at
  BEFORE UPDATE ON public.branches
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
