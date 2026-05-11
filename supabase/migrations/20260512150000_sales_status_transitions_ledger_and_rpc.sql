-- Slice C — server-side FSM enforcement: ledger + RPC
--
-- Rationale:
--   Today, any caller with auth can issue `UPDATE sales SET status = ...` and
--   bypass any UX-level rules. We move FSM validation to the server via:
--     1. `sale_status_transitions` — append-only audit ledger that captures
--        before/after snapshots, actor, role, reason — feeds compliance,
--        reverse workflows, and "who broke prod" investigations.
--     2. `_validate_sale_status_transition(...)` — pure boolean function that
--        encodes the allowed FSM moves + role gates (see header comment for
--        the full matrix).
--     3. `change_sale_status(p_sale_id, p_target, p_reason, p_reason_detail,
--        p_expected_version)` — SECURITY DEFINER RPC. Single entry point for
--        every status change. Locks rows, validates, applies side effects,
--        writes the ledger entry.
--
--   Slice D (next) refactors the client to call this RPC.
--   Slice D-end adds a BEFORE UPDATE trigger that blocks direct status
--   changes unless the RPC set an in-flight session flag — closing the
--   bypass route completely.

BEGIN;

-- ============================================================================
-- 1) Ledger table
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.sale_status_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role public.app_role,
  reason text,
  reason_detail text,
  before_snapshot jsonb,
  after_snapshot jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sale_status_transitions_sale_id
  ON public.sale_status_transitions(sale_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sale_status_transitions_dealership_id
  ON public.sale_status_transitions(dealership_id, created_at DESC);

ALTER TABLE public.sale_status_transitions ENABLE ROW LEVEL SECURITY;

-- SELECT: same-dealership users
DROP POLICY IF EXISTS sale_status_transitions_select ON public.sale_status_transitions;
CREATE POLICY sale_status_transitions_select
  ON public.sale_status_transitions
  FOR SELECT
  TO authenticated
  USING (
    dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- INSERT: only via SECURITY DEFINER RPC (this RLS path stays closed for
-- authenticated; SECURITY DEFINER bypasses RLS so the RPC can write).
DROP POLICY IF EXISTS sale_status_transitions_insert ON public.sale_status_transitions;
CREATE POLICY sale_status_transitions_insert
  ON public.sale_status_transitions
  FOR INSERT
  TO authenticated
  WITH CHECK (false);

COMMENT ON TABLE public.sale_status_transitions IS
  'Append-only audit ledger for sales status changes. Written exclusively by change_sale_status RPC. Captures from/to status, actor user + role, reason, and full row snapshots for compliance + reverse workflows.';

-- ============================================================================
-- 2) FSM validation helper
-- ============================================================================

-- Matrix (✓ = allowed for that role; rows = from, cols = to):
--
--                  pre  cas  con  pre  liv  pie
-- prospect/.../neg  ✓    ✓    ✓    ✓    -    ✓(reason)
-- castigat          ✓    -    ✓    ✓    -    ✓(reason)
-- contract_semnat   -    ✓*   -    ✓    -    ✓(reason, owner if signed)
-- pregatire_livrare -    ✓*   ✓*   -    ✓†   ✓(reason, owner if signed)
-- livrat            -    -    -    ✓‡   -    -
-- pierdut           ✓    ✓*   ✓*   -    -    -
--
--   ✓*  = owner/saas_admin only if `has_signed_contract` is true
--   ✓†  = checklist gate enforced by fn_validate_delivery trigger
--   ✓‡  = clerical undo, owner/saas_admin only, requires reason
--   ✓(reason) = pierdut requires reason; post-contract pierdut owner-only

CREATE OR REPLACE FUNCTION public._validate_sale_status_transition(
  p_from text,
  p_to text,
  p_role public.app_role,
  p_has_signed_contract boolean,
  p_reason text
) RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pre_decision text[] := ARRAY['prospect','calificat','oferta','negociere'];
  v_can_revert_won BOOLEAN := p_role IN ('owner','saas_admin');
  v_can_undo_delivery BOOLEAN := p_role IN ('owner','saas_admin');
  v_can_cancel_post_contract BOOLEAN := p_role IN ('owner','saas_admin');
BEGIN
  -- Forward within pre-decision: free (any direction)
  IF p_from = ANY(v_pre_decision) AND p_to = ANY(v_pre_decision) THEN
    RETURN true;
  END IF;

  -- Pre-decision → castigat: free
  IF p_from = ANY(v_pre_decision) AND p_to = 'castigat' THEN
    RETURN true;
  END IF;

  -- Skip-ahead forward into contract_semnat / pregatire_livrare from any
  -- pre-decision or castigat stage
  IF p_to = 'contract_semnat'
     AND p_from IN ('prospect','calificat','oferta','negociere','castigat') THEN
    RETURN true;
  END IF;
  IF p_to = 'pregatire_livrare'
     AND p_from IN ('prospect','calificat','oferta','negociere','castigat','contract_semnat') THEN
    RETURN true;
  END IF;

  -- Forward to livrat: only from late stages. Checklist gate is enforced by
  -- fn_validate_delivery trigger (out of scope here).
  IF p_to = 'livrat' AND p_from IN ('contract_semnat','pregatire_livrare') THEN
    RETURN true;
  END IF;

  -- Reverse: castigat → pre-decision (any role)
  IF p_from = 'castigat' AND p_to = ANY(v_pre_decision) THEN
    RETURN true;
  END IF;

  -- Reverse: contract_semnat → castigat
  IF p_from = 'contract_semnat' AND p_to = 'castigat' THEN
    IF p_has_signed_contract THEN
      RETURN v_can_revert_won;
    END IF;
    RETURN true;
  END IF;

  -- Reverse: pregatire_livrare → contract_semnat or castigat
  IF p_from = 'pregatire_livrare' AND p_to IN ('contract_semnat','castigat') THEN
    IF p_has_signed_contract THEN
      RETURN v_can_revert_won;
    END IF;
    RETURN true;
  END IF;

  -- Any → pierdut: requires reason; post-contract pierdut requires owner/admin
  IF p_to = 'pierdut' THEN
    IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
      RETURN false;
    END IF;
    IF p_has_signed_contract THEN
      RETURN v_can_cancel_post_contract;
    END IF;
    RETURN true;
  END IF;

  -- Reopen pierdut → pre-decision (any role; agent re-engages own deal)
  IF p_from = 'pierdut' AND p_to = ANY(v_pre_decision) THEN
    RETURN true;
  END IF;

  -- Reopen pierdut → won-group (owner/admin only)
  IF p_from = 'pierdut' AND p_to IN ('castigat','contract_semnat','pregatire_livrare') THEN
    RETURN v_can_revert_won;
  END IF;

  -- Clerical undo from livrat → pregatire_livrare (owner/admin only, reason)
  IF p_from = 'livrat' AND p_to = 'pregatire_livrare' THEN
    IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
      RETURN false;
    END IF;
    RETURN v_can_undo_delivery;
  END IF;

  -- All other transitions are denied (notably: livrat → anything else,
  -- pregatire_livrare → pre-decision, etc.)
  RETURN false;
END;
$$;

COMMENT ON FUNCTION public._validate_sale_status_transition IS
  'FSM matrix validator for sales status transitions. Pure function (IMMUTABLE). Encodes the allowed-transitions table including role gates for reverse moves and post-contract cancellation. Consumed by change_sale_status RPC.';

-- ============================================================================
-- 3) change_sale_status RPC — single entry point
-- ============================================================================

CREATE OR REPLACE FUNCTION public.change_sale_status(
  p_sale_id uuid,
  p_target_status text,
  p_reason text DEFAULT NULL,
  p_reason_detail text DEFAULT NULL,
  p_expected_version integer DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_role public.app_role;
  v_sale public.sales%ROWTYPE;
  v_dealership_id uuid;
  v_allowed boolean;
  v_has_signed_contract boolean;
  v_transition_id uuid;
  v_before_snapshot jsonb;
  v_after_snapshot jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Neautentificat' USING ERRCODE = '42501';
  END IF;

  -- Lock sale row
  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vânzarea nu a fost găsită' USING ERRCODE = 'P0002';
  END IF;

  v_dealership_id := v_sale.dealership_id;

  -- Authz: user in same dealership
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_user_id AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'Acces interzis: nu aparții acestui dealership'
      USING ERRCODE = '42501';
  END IF;

  -- Optimistic lock guard
  IF p_expected_version IS NOT NULL
     AND v_sale.version IS NOT NULL
     AND v_sale.version <> p_expected_version THEN
    RAISE EXCEPTION 'Conflict de versiune: așteptată v%, găsită v%',
      p_expected_version, v_sale.version
      USING ERRCODE = '40001';
  END IF;

  -- Same-status no-op
  IF v_sale.status = p_target_status THEN
    RETURN jsonb_build_object(
      'status', 'noop',
      'sale_id', p_sale_id,
      'current_status', v_sale.status
    );
  END IF;

  v_role := public.get_user_role(v_user_id);

  -- Helper flag: does this car have a signed CVCS contract?
  v_has_signed_contract := EXISTS (
    SELECT 1 FROM public.contracts
    WHERE car_id = v_sale.car_id
      AND dealership_id = v_dealership_id
      AND status = 'signed'
      AND document_type IN ('cvcs', 'cvc_cadru')
  );

  -- FSM validation
  v_allowed := public._validate_sale_status_transition(
    v_sale.status, p_target_status, v_role, v_has_signed_contract, p_reason
  );

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Tranziție invalidă: % → % (rol: %, contract semnat: %)',
      v_sale.status, p_target_status, v_role, v_has_signed_contract
      USING ERRCODE = 'P0001',
            HINT = 'Verifică matricea FSM sau cere unui owner/admin să facă schimbarea';
  END IF;

  -- Capture before snapshot
  v_before_snapshot := to_jsonb(v_sale);

  -- Mark RPC in-flight (Slice D-end blocking trigger reads this)
  PERFORM set_config('app.sale_status_rpc', 'true', true);

  -- Apply status change + side effects in one UPDATE
  UPDATE public.sales
  SET status = p_target_status,
      cancelled_at = CASE
        WHEN p_target_status = 'pierdut' THEN now()
        WHEN v_sale.status = 'pierdut' AND p_target_status <> 'pierdut' THEN NULL
        ELSE cancelled_at
      END,
      lost_reason = CASE
        WHEN p_target_status = 'pierdut' THEN p_reason
        WHEN v_sale.status = 'pierdut' AND p_target_status <> 'pierdut' THEN NULL
        ELSE lost_reason
      END,
      lost_reason_detail = CASE
        WHEN p_target_status = 'pierdut' THEN p_reason_detail
        WHEN v_sale.status = 'pierdut' AND p_target_status <> 'pierdut' THEN NULL
        ELSE lost_reason_detail
      END,
      is_financially_secured = CASE
        WHEN p_target_status = 'livrat' AND p_reason = 'unsecured_override' THEN true
        ELSE is_financially_secured
      END,
      actual_delivery_date = CASE
        WHEN p_target_status = 'livrat' AND actual_delivery_date IS NULL THEN now()::date
        WHEN v_sale.status = 'livrat' AND p_target_status <> 'livrat' THEN NULL
        ELSE actual_delivery_date
      END
  WHERE id = p_sale_id;

  -- Capture after snapshot
  SELECT to_jsonb(s) INTO v_after_snapshot
  FROM public.sales s WHERE s.id = p_sale_id;

  -- Audit ledger insert (SECURITY DEFINER bypasses RLS WITH CHECK false)
  INSERT INTO public.sale_status_transitions (
    sale_id, dealership_id, from_status, to_status,
    actor_user_id, actor_role, reason, reason_detail,
    before_snapshot, after_snapshot
  ) VALUES (
    p_sale_id, v_dealership_id, v_sale.status, p_target_status,
    v_user_id, v_role,
    NULLIF(trim(coalesce(p_reason, '')), ''),
    NULLIF(trim(coalesce(p_reason_detail, '')), ''),
    v_before_snapshot, v_after_snapshot
  ) RETURNING id INTO v_transition_id;

  RETURN jsonb_build_object(
    'status', 'success',
    'sale_id', p_sale_id,
    'from_status', v_sale.status,
    'to_status', p_target_status,
    'transition_id', v_transition_id,
    'has_signed_contract', v_has_signed_contract
  );
END;
$$;

COMMENT ON FUNCTION public.change_sale_status IS
  'Single server-side entry point for sales.status changes. Locks the sale row, validates the FSM transition (matrix + role + has_signed_contract gates), applies the status change + side-effect columns (cancelled_at, lost_reason, actual_delivery_date, is_financially_secured), and writes a row to sale_status_transitions ledger with before/after snapshots. Use p_reason="unsecured_override" to flag a livrat transition with outstanding balance.';

REVOKE ALL ON FUNCTION public.change_sale_status(uuid, text, text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.change_sale_status(uuid, text, text, text, integer) TO authenticated;

COMMIT;
