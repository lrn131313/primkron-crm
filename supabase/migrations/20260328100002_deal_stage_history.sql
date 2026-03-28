-- ============================================================================
-- Deal Stage History — records every stage transition for pipeline analytics
-- ============================================================================

CREATE TABLE IF NOT EXISTS deal_stage_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,
  entered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  exited_at TIMESTAMPTZ,
  changed_by UUID REFERENCES profiles(id),
  note TEXT,
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_deal_stage_history_deal_id ON deal_stage_history(deal_id);
CREATE INDEX IF NOT EXISTS idx_deal_stage_history_dealership ON deal_stage_history(dealership_id, entered_at DESC);

-- ============================================================================
-- RLS
-- ============================================================================
ALTER TABLE deal_stage_history ENABLE ROW LEVEL SECURITY;

-- SELECT: users can see their dealership's history
CREATE POLICY "deal_stage_history_select" ON deal_stage_history
  FOR SELECT USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
  );

-- INSERT: users can insert for their dealership
CREATE POLICY "deal_stage_history_insert" ON deal_stage_history
  FOR INSERT WITH CHECK (
    dealership_id = public.get_user_dealership_id(auth.uid())
  );

-- ============================================================================
-- Trigger function: auto-record stage transitions
-- ============================================================================
CREATE OR REPLACE FUNCTION record_deal_stage_transition()
RETURNS TRIGGER AS $$
BEGIN
  -- Close previous stage entry (set exited_at)
  UPDATE deal_stage_history
  SET exited_at = now()
  WHERE deal_id = NEW.id
    AND exited_at IS NULL
    AND stage = OLD.status;

  -- Insert new stage entry
  INSERT INTO deal_stage_history (deal_id, stage, entered_at, changed_by, dealership_id)
  VALUES (NEW.id, NEW.status, now(), auth.uid(), NEW.dealership_id);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger: fire on status change
CREATE TRIGGER trg_deal_stage_transition
  AFTER UPDATE OF status ON sales
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION record_deal_stage_transition();
