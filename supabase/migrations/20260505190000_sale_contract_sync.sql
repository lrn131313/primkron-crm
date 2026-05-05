-- =====================================================================
-- D-U6 Slice 5 — Sale → Contract sync (Direction A).
--
-- When a sale field changes, surface affected contracts (status >=
-- generated, frozen chips bound to the changed field) BEFORE the save
-- commits. Agent confirms per-contract, server updates only the matching
-- chips' `frozenText` — no other content is touched.
--
-- Three pieces:
--   1. `_update_chip_frozen_text(body, field_changes)` — pure helper
--      that walks a Tiptap JSON tree and updates `frozenText` on every
--      `contractVariable` node whose `(sourceTable, sourceField)` is in
--      `field_changes`. Recursive PLpgSQL.
--   2. `get_contract_sync_impact(p_sale_id, p_field_changes)` — STABLE,
--      returns the list of contracts that have at least one chip
--      affected by the proposed changes, with chip-level diff so the UI
--      can render a clear preview.
--   3. `apply_contract_sync(p_sale_id, p_field_changes, p_contract_ids)` —
--      atomic write path. For each opted-in contract: walks body_json,
--      bumps version, writes activity_log entry. body_html is left as-is
--      (the editor regenerates it on next mount; PDF rendering is Slice
--      9 and will read body_json directly).
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1) Recursive helper: update chip frozenText where bindings match
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public._update_chip_frozen_text(
  p_body JSONB,
  p_field_changes JSONB
) RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
PARALLEL SAFE
AS $$
DECLARE
  v_key TEXT;
  v_new_text TEXT;
  v_new_content JSONB;
BEGIN
  IF p_body IS NULL THEN
    RETURN p_body;
  END IF;

  -- Match: this node is a `contractVariable`. Update frozenText if the
  -- (sourceTable, sourceField) pair is present in p_field_changes.
  IF p_body->>'type' = 'contractVariable' THEN
    v_key := COALESCE(p_body->'attrs'->>'sourceTable', '') || '.' ||
             COALESCE(p_body->'attrs'->>'sourceField', '');
    v_new_text := p_field_changes->>v_key;
    IF v_new_text IS NOT NULL THEN
      RETURN jsonb_set(p_body, '{attrs,frozenText}', to_jsonb(v_new_text));
    END IF;
    RETURN p_body;
  END IF;

  -- Recurse into `content` array if present.
  IF jsonb_typeof(p_body->'content') = 'array' THEN
    SELECT jsonb_agg(public._update_chip_frozen_text(elem, p_field_changes)
                       ORDER BY ord)
      INTO v_new_content
      FROM jsonb_array_elements(p_body->'content') WITH ORDINALITY AS t(elem, ord);

    -- jsonb_agg returns NULL on empty input — preserve empty arrays.
    IF v_new_content IS NULL THEN
      v_new_content := '[]'::jsonb;
    END IF;

    RETURN jsonb_set(p_body, '{content}', v_new_content);
  END IF;

  -- Leaf node (text / unknown) — passthrough.
  RETURN p_body;
END;
$$;


-- ---------------------------------------------------------------------
-- 2) Preview RPC — what would change?
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_contract_sync_impact(
  p_sale_id UUID,
  p_field_changes JSONB
) RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_sale RECORD;
  v_result JSONB := '[]'::jsonb;
BEGIN
  -- Auth gate (INV-54)
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership profile';
  END IF;

  -- Pull sale + assert tenant
  SELECT id, customer_id, car_id, dealership_id INTO v_sale
    FROM public.sales
   WHERE id = p_sale_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vânzarea nu a fost găsită';
  END IF;

  -- For each contract that ties to this sale via customer + car, scan
  -- its body_json for `contractVariable` nodes whose binding is one of
  -- the changed fields. Status filter: only contracts that are past
  -- `draft` (frozen chips exist from `generated` onward).
  WITH affected AS (
    SELECT
      c.id AS contract_id,
      c.contract_number,
      c.status,
      c.document_type,
      jsonb_agg(jsonb_build_object(
        'source_table', chip->'attrs'->>'sourceTable',
        'source_field', chip->'attrs'->>'sourceField',
        'label',        chip->'attrs'->>'label',
        'old_text',     chip->'attrs'->>'frozenText',
        'new_text',     p_field_changes->>(
                          COALESCE(chip->'attrs'->>'sourceTable', '') || '.' ||
                          COALESCE(chip->'attrs'->>'sourceField', '')
                        )
      ) ORDER BY chip->'attrs'->>'label') AS chips
    FROM public.contracts c
    CROSS JOIN LATERAL jsonb_path_query(
      COALESCE(c.body_json, '{}'::jsonb),
      '$.** ? (@.type == "contractVariable")'
    ) AS chip
    WHERE c.dealership_id = v_dealership_id
      AND c.deleted_at IS NULL
      AND c.customer_id = v_sale.customer_id
      AND (v_sale.car_id IS NULL OR c.car_id = v_sale.car_id)
      AND c.status IN ('generated', 'trimis', 'signed')
      AND p_field_changes ? (
        COALESCE(chip->'attrs'->>'sourceTable', '') || '.' ||
        COALESCE(chip->'attrs'->>'sourceField', '')
      )
      -- Don't list chips whose frozenText already matches the new value
      -- (idempotency — re-saving the same value shouldn't surface as a
      -- "change").
      AND COALESCE(chip->'attrs'->>'frozenText', '') IS DISTINCT FROM
          p_field_changes->>(
            COALESCE(chip->'attrs'->>'sourceTable', '') || '.' ||
            COALESCE(chip->'attrs'->>'sourceField', '')
          )
    GROUP BY c.id, c.contract_number, c.status, c.document_type
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'contract_id',     contract_id,
           'contract_number', contract_number,
           'status',          status,
           'document_type',   document_type,
           'chips',           chips
         ) ORDER BY contract_number), '[]'::jsonb)
    INTO v_result
    FROM affected;

  RETURN jsonb_build_object(
    'sale_id', v_sale.id,
    'contracts', v_result
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_contract_sync_impact(UUID, JSONB) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_contract_sync_impact(UUID, JSONB) FROM PUBLIC, anon;


-- ---------------------------------------------------------------------
-- 3) Apply RPC — atomic write across selected contracts
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.apply_contract_sync(
  p_sale_id UUID,
  p_field_changes JSONB,
  p_contract_ids UUID[]
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_sale RECORD;
  v_contract RECORD;
  v_new_body JSONB;
  v_updated UUID[] := ARRAY[]::UUID[];
  v_skipped UUID[] := ARRAY[]::UUID[];
BEGIN
  -- Auth gate
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership profile';
  END IF;

  -- Tenant gate on the sale
  SELECT id, customer_id, car_id INTO v_sale
    FROM public.sales
   WHERE id = p_sale_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vânzarea nu a fost găsită';
  END IF;

  IF p_contract_ids IS NULL OR array_length(p_contract_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('updated', '[]'::jsonb, 'skipped', '[]'::jsonb);
  END IF;

  -- Loop selected contracts. Per-row tenant filter + body_json walk.
  FOR v_contract IN
    SELECT id, body_json, body_html, contract_number, customer_id, car_id, status
      FROM public.contracts
     WHERE id = ANY(p_contract_ids)
       AND dealership_id = v_dealership_id
       AND deleted_at IS NULL
       AND customer_id = v_sale.customer_id
       AND (v_sale.car_id IS NULL OR car_id = v_sale.car_id)
       AND status IN ('generated', 'trimis', 'signed')
       FOR UPDATE
  LOOP
    v_new_body := public._update_chip_frozen_text(
      COALESCE(v_contract.body_json, '{}'::jsonb),
      p_field_changes
    );

    -- Skip if walker didn't change anything (no matching chips)
    IF v_new_body = COALESCE(v_contract.body_json, '{}'::jsonb) THEN
      v_skipped := array_append(v_skipped, v_contract.id);
      CONTINUE;
    END IF;

    -- Persist. The bump_contracts_version trigger increments version.
    -- body_html is intentionally left stale here: the editor re-derives
    -- it on next open; Slice 9 PDF rendering will read body_json
    -- directly.
    UPDATE public.contracts
       SET body_json = v_new_body
     WHERE id = v_contract.id
       AND dealership_id = v_dealership_id;

    -- Activity log per contract — record what changed.
    INSERT INTO public.activity_log (
      dealership_id, user_id, action_type, entity_type, entity_id,
      customer_id, car_id, sale_id, description, metadata
    ) VALUES (
      v_dealership_id,
      auth.uid(),
      'contract_synced',
      'contracts',
      v_contract.id,
      v_contract.customer_id,
      v_contract.car_id,
      v_sale.id,
      format('Contract %s sincronizat cu vânzarea', v_contract.contract_number),
      jsonb_build_object(
        'sale_id', v_sale.id,
        'field_changes', p_field_changes
      )
    );

    v_updated := array_append(v_updated, v_contract.id);
  END LOOP;

  RETURN jsonb_build_object(
    'updated', to_jsonb(v_updated),
    'skipped', to_jsonb(v_skipped)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.apply_contract_sync(UUID, JSONB, UUID[]) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_contract_sync(UUID, JSONB, UUID[]) FROM PUBLIC, anon;

NOTIFY pgrst, 'reload schema';

COMMIT;
