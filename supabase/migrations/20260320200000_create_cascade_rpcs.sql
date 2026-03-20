-- apply_sold_car_cascade: forward cascade when contract is signed
CREATE OR REPLACE FUNCTION public.apply_sold_car_cascade(
    p_car_id UUID,
    p_customer_id UUID,
    p_dealership_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_deals_updated INTEGER := 0;
    v_result JSONB;
BEGIN
    -- Authorization: verify caller belongs to this dealership
    IF NOT EXISTS (
        SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
    ) THEN
        RAISE EXCEPTION 'Unauthorized: user does not belong to dealership';
    END IF;

    -- Lock the car row to prevent concurrent modifications
    PERFORM id FROM cars WHERE id = p_car_id FOR UPDATE;

    -- Step 1: Mark car as sold (skip if already sold — idempotent)
    UPDATE cars
    SET status = 'sold',
        sold_at = NOW(),
        sold_to = p_customer_id
    WHERE id = p_car_id
      AND dealership_id = p_dealership_id
      AND status != 'sold';

    -- Step 2: Mark matching pipeline deals as won
    UPDATE sales_pipeline
    SET stage = 'castigat',
        probability_percentage = 100,
        stage_changed_at = NOW(),
        closed_date = CURRENT_DATE
    WHERE customer_id = p_customer_id
      AND dealership_id = p_dealership_id
      AND car_id = p_car_id
      AND closed_date IS NULL;

    GET DIAGNOSTICS v_deals_updated = ROW_COUNT;

    -- Step 3: Upgrade customer to client
    UPDATE customers
    SET lead_status = 'client'
    WHERE id = p_customer_id
      AND dealership_id = p_dealership_id;

    v_result := jsonb_build_object(
        'car_updated', true,
        'deals_updated', v_deals_updated,
        'customer_updated', true
    );

    RETURN v_result;
END;
$$;

-- revert_sold_car_cascade: reverse cascade when car leaves sold status
CREATE OR REPLACE FUNCTION public.revert_sold_car_cascade(
    p_car_id UUID,
    p_dealership_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_customer_id UUID;
    v_deals_reverted INTEGER := 0;
    v_contracts_revoked INTEGER := 0;
    v_other_signed INTEGER := 0;
    v_customer_reverted BOOLEAN := false;
    v_result JSONB;
BEGIN
    -- Authorization: verify caller belongs to this dealership
    IF NOT EXISTS (
        SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
    ) THEN
        RAISE EXCEPTION 'Unauthorized: user does not belong to dealership';
    END IF;

    -- Lock the car row and get customer_id
    SELECT sold_to INTO v_customer_id
    FROM cars WHERE id = p_car_id FOR UPDATE;

    -- Step 0: Clear sold_at and sold_to on the car (caller sets status separately)
    UPDATE cars
    SET sold_at = NULL, sold_to = NULL
    WHERE id = p_car_id AND dealership_id = p_dealership_id;

    -- Step 1: Find and revoke any signed sales contracts linked to this car
    UPDATE contracts
    SET status = 'cancelled'
    WHERE car_id = p_car_id
      AND dealership_id = p_dealership_id
      AND status = 'signed'
      AND document_type IN ('cvcs', 'cvc_cadru');

    GET DIAGNOSTICS v_contracts_revoked = ROW_COUNT;

    -- Step 2: Revert pipeline deals for this car from castigat → negociere
    UPDATE sales_pipeline
    SET stage = 'negociere',
        probability_percentage = 50,
        stage_changed_at = NOW(),
        closed_date = NULL
    WHERE car_id = p_car_id
      AND dealership_id = p_dealership_id
      AND stage = 'castigat';

    GET DIAGNOSTICS v_deals_reverted = ROW_COUNT;

    -- Step 3: Revert customer to activ ONLY if they have no other signed sales contracts
    IF v_customer_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_other_signed
        FROM contracts
        WHERE customer_id = v_customer_id
          AND dealership_id = p_dealership_id
          AND status = 'signed'
          AND document_type IN ('cvcs', 'cvc_cadru')
          AND car_id != p_car_id;

        IF v_other_signed = 0 THEN
            UPDATE customers
            SET lead_status = 'activ'
            WHERE id = v_customer_id
              AND dealership_id = p_dealership_id
              AND lead_status = 'client';

            v_customer_reverted := true;
        END IF;
    END IF;

    v_result := jsonb_build_object(
        'contracts_revoked', v_contracts_revoked,
        'deals_reverted', v_deals_reverted,
        'customer_reverted', v_customer_reverted,
        'customer_id', v_customer_id
    );

    RETURN v_result;
END;
$$;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION public.apply_sold_car_cascade(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revert_sold_car_cascade(UUID, UUID) TO authenticated;
