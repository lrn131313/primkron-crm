-- ============================================================================
-- AUTO-CREATE PDI TASK when a sale is created via pipeline won trigger
-- Modifies fn_pipeline_won_to_sale to also insert a PDI task
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_pipeline_won_to_sale()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale_id UUID;
BEGIN
  -- Tenant guard: verify dealership_id is valid before creating sale
  IF NOT EXISTS (SELECT 1 FROM dealerships WHERE id = NEW.dealership_id) THEN
    RAISE WARNING 'Pipeline deal % references invalid dealership %', NEW.id, NEW.dealership_id;
    RETURN NEW;
  END IF;

  INSERT INTO sales (
    dealership_id, pipeline_deal_id, car_id, customer_id, agent_id,
    sale_price, contract_signed_at
  ) VALUES (
    NEW.dealership_id, NEW.id, NEW.car_id, NEW.customer_id, NEW.assigned_to,
    COALESCE(NEW.expected_price, 0), now()
  )
  ON CONFLICT (pipeline_deal_id) DO NOTHING
  RETURNING id INTO v_sale_id;

  -- Auto-create PDI task only if a sale was actually inserted
  IF v_sale_id IS NOT NULL THEN
    INSERT INTO tasks (
      dealership_id,
      title,
      description,
      task_type,
      priority,
      status,
      assigned_to,
      created_by,
      related_sale_id,
      related_customer_id,
      related_car_id,
      due_date
    ) VALUES (
      NEW.dealership_id,
      'PDI - Pre-Delivery Inspection',
      'Efectuează inspecția pre-livrare pentru mașina vândută',
      'delivery',
      'high',
      'pending',
      NEW.assigned_to,
      NEW.assigned_to,
      v_sale_id,
      NEW.customer_id,
      NEW.car_id,
      now() + INTERVAL '3 days'
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;
