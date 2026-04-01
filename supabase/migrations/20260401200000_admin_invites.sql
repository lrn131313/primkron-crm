-- ============================================================
-- Admin Invites: table, indexes, RLS, triggers
-- ============================================================

-- 1. Table
CREATE TABLE IF NOT EXISTS admin_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  invited_by UUID NOT NULL REFERENCES auth.users(id),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'expired', 'cancelled')),
  notes TEXT,
  user_id UUID REFERENCES auth.users(id),
  dealership_id UUID REFERENCES dealerships(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '7 days'
);

-- Only one pending invite per email (case-insensitive)
CREATE UNIQUE INDEX idx_admin_invites_one_pending
  ON admin_invites(LOWER(email)) WHERE status = 'pending';

CREATE INDEX idx_admin_invites_status ON admin_invites(status);

-- 2. RLS
ALTER TABLE admin_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "saas_admin_all" ON admin_invites
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
        AND user_roles.role = 'saas_admin'
    )
  );

-- 3. Trigger: mark invite accepted when profile is created
CREATE OR REPLACE FUNCTION mark_invite_accepted() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE admin_invites
  SET status = 'accepted',
      user_id = NEW.id,
      accepted_at = NOW()
  WHERE LOWER(email) = LOWER(NEW.email)
    AND status = 'pending';
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_mark_invite_accepted
  AFTER INSERT ON profiles
  FOR EACH ROW EXECUTE FUNCTION mark_invite_accepted();

-- 4. Trigger: link dealership when onboarding completes
CREATE OR REPLACE FUNCTION link_invite_dealership() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.is_complete = true AND (OLD.is_complete IS NULL OR OLD.is_complete = false) THEN
    UPDATE admin_invites
    SET dealership_id = NEW.dealership_id
    WHERE user_id IN (
      SELECT id FROM profiles WHERE dealership_id = NEW.dealership_id LIMIT 1
    )
    AND status = 'accepted'
    AND dealership_id IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_link_invite_dealership
  AFTER UPDATE ON onboarding_progress
  FOR EACH ROW EXECUTE FUNCTION link_invite_dealership();

-- 5. Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON admin_invites TO authenticated;
