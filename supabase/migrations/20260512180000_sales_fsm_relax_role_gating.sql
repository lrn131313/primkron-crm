-- Slice E-fix #2 — relax FSM role gating per product decision (2026-05-12)
--
-- Original matrix required owner/saas_admin for: reverse from won-group with
-- signed contract, pierdut post-contract, livrat clerical undo. Product
-- feedback: agents operate on their OWN sales (RLS already restricts that)
-- and need to perform these actions without escalation. Owner sees all
-- sales but role-level gating is no longer used.
--
-- New rules (role-agnostic):
--   - Forward transitions: free per matrix flow (linear with skip-ahead)
--   - Reverse within pre-decision: free
--   - Reverse from won-group / pregatire_livrare: free (no contract gate)
--   - Pierdut: requires reason (pre or post-contract — same)
--   - Reopen pierdut → pre-decision: free
--   - Reopen pierdut → won-group: free
--   - Clerical undo livrat → pregatire_livrare: requires reason
--   - Livrat → anything else (besides pregatire_livrare): blocked
--     (forces user through clerical-undo first; storno workflow for real
--     returns will live in a future slice)
--
-- The `actor_role` column on the ledger is still recorded for audit, but
-- no longer participates in the validation decision.

BEGIN;

CREATE OR REPLACE FUNCTION public._validate_sale_status_transition(
  p_from text,
  p_to text,
  p_role public.app_role,  -- kept in signature for ABI compat; ignored
  p_has_signed_contract boolean,  -- kept in signature for ABI compat; logged only
  p_reason text
) RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pre_decision text[] := ARRAY['prospect','calificat','oferta','negociere'];
BEGIN
  -- Forward within pre-decision: free (any direction)
  IF p_from = ANY(v_pre_decision) AND p_to = ANY(v_pre_decision) THEN
    RETURN true;
  END IF;

  -- Pre-decision → castigat: free
  IF p_from = ANY(v_pre_decision) AND p_to = 'castigat' THEN
    RETURN true;
  END IF;

  -- Skip-ahead forward into contract_semnat / pregatire_livrare
  IF p_to = 'contract_semnat'
     AND p_from IN ('prospect','calificat','oferta','negociere','castigat') THEN
    RETURN true;
  END IF;
  IF p_to = 'pregatire_livrare'
     AND p_from IN ('prospect','calificat','oferta','negociere','castigat','contract_semnat') THEN
    RETURN true;
  END IF;

  -- Forward to livrat: only from late stages
  IF p_to = 'livrat' AND p_from IN ('contract_semnat','pregatire_livrare') THEN
    RETURN true;
  END IF;

  -- Reverse: castigat → pre-decision
  IF p_from = 'castigat' AND p_to = ANY(v_pre_decision) THEN
    RETURN true;
  END IF;

  -- Reverse: contract_semnat → castigat (no contract gate)
  IF p_from = 'contract_semnat' AND p_to = 'castigat' THEN
    RETURN true;
  END IF;

  -- Reverse: pregatire_livrare → contract_semnat / castigat (no contract gate)
  IF p_from = 'pregatire_livrare' AND p_to IN ('contract_semnat','castigat') THEN
    RETURN true;
  END IF;

  -- Any → pierdut: requires reason
  IF p_to = 'pierdut' THEN
    IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
      RETURN false;
    END IF;
    RETURN true;
  END IF;

  -- Reopen pierdut → pre-decision: free
  IF p_from = 'pierdut' AND p_to = ANY(v_pre_decision) THEN
    RETURN true;
  END IF;

  -- Reopen pierdut → won-group: free
  IF p_from = 'pierdut' AND p_to IN ('castigat','contract_semnat','pregatire_livrare') THEN
    RETURN true;
  END IF;

  -- Clerical undo from livrat → pregatire_livrare: requires reason
  IF p_from = 'livrat' AND p_to = 'pregatire_livrare' THEN
    IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
      RETURN false;
    END IF;
    RETURN true;
  END IF;

  -- All other transitions are denied (notably: livrat → anything else,
  -- pregatire_livrare/contract_semnat → pre-decision direct).
  RETURN false;
END;
$$;

COMMENT ON FUNCTION public._validate_sale_status_transition IS
  'FSM matrix validator for sales status transitions. Pure function (IMMUTABLE). Role-agnostic per product decision 2026-05-12: agents operate on their own sales (RLS restriction) and can perform any allowed transition. Reasons are required for pierdut and livrat→pregatire_livrare. Consumed by change_sale_status RPC.';

COMMIT;
