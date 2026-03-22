-- =====================================================
-- STORAGE POLICIES (for Supabase Storage Buckets)
-- =====================================================

-- CAR IMAGES BUCKET
CREATE POLICY "Users can view own dealership car images"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'car_images' 
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
);

CREATE POLICY "Users can upload car images"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'car_images'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
);

CREATE POLICY "Users can update car images"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'car_images'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
);

CREATE POLICY "Users can delete car images"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'car_images'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
);

-- DEALERSHIP ASSETS BUCKET (logos, signatures)
CREATE POLICY "Users can view own dealership assets"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'dealership_assets'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
);

CREATE POLICY "Owners can upload dealership assets"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'dealership_assets'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

CREATE POLICY "Owners can update dealership assets"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'dealership_assets'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

CREATE POLICY "Owners can delete dealership assets"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'dealership_assets'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

-- CONTRACTS BUCKET
CREATE POLICY "Users can view own dealership contracts storage"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'contracts'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
);

CREATE POLICY "Users can upload contracts storage"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'contracts'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
);

CREATE POLICY "Users can update contracts storage"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'contracts'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
);

CREATE POLICY "Owners can delete contracts storage"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'contracts'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

-- =====================================================
-- AUTOMATION TRIGGERS
-- =====================================================

-- Trigger: Auto-create dealership_settings when new dealership is created
CREATE OR REPLACE FUNCTION public.create_dealership_settings()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.dealership_settings (dealership_id, contract_template)
  VALUES (
    NEW.id,
    jsonb_build_object(
      'company_name', NEW.company_name,
      'cui', NEW.cui,
      'reg_commerce', NEW.reg_commerce,
      'address', NEW.address,
      'city', NEW.city,
      'county', NEW.county,
      'phone', NEW.phone,
      'email', NEW.email
    )
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_create_dealership_settings
AFTER INSERT ON public.dealerships
FOR EACH ROW
EXECUTE FUNCTION public.create_dealership_settings();

-- Trigger: Log activity when important actions happen
CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_user_name TEXT;
  v_action_type TEXT;
  v_description TEXT;
BEGIN
  -- Get user details
  SELECT dealership_id, full_name INTO v_dealership_id, v_user_name
  FROM public.profiles WHERE id = auth.uid();
  
  -- Determine action type based on operation
  IF TG_OP = 'INSERT' THEN
    v_action_type := TG_TABLE_NAME || '_created';
    v_description := 'Created new ' || TG_TABLE_NAME;
  ELSIF TG_OP = 'UPDATE' THEN
    v_action_type := TG_TABLE_NAME || '_updated';
    v_description := 'Updated ' || TG_TABLE_NAME;
  ELSIF TG_OP = 'DELETE' THEN
    v_action_type := TG_TABLE_NAME || '_deleted';
    v_description := 'Deleted ' || TG_TABLE_NAME;
  END IF;
  
  -- Insert activity log
  INSERT INTO public.activity_log (
    dealership_id,
    user_id,
    user_name,
    action_type,
    entity_type,
    entity_id,
    description,
    metadata
  ) VALUES (
    v_dealership_id,
    auth.uid(),
    v_user_name,
    v_action_type,
    TG_TABLE_NAME,
    COALESCE(NEW.id, OLD.id),
    v_description,
    jsonb_build_object('operation', TG_OP)
  );
  
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Apply activity logging to important tables
CREATE TRIGGER log_cars_activity
AFTER INSERT OR UPDATE OR DELETE ON public.cars
FOR EACH ROW EXECUTE FUNCTION public.log_activity();

CREATE TRIGGER log_customers_activity
AFTER INSERT OR UPDATE OR DELETE ON public.customers
FOR EACH ROW EXECUTE FUNCTION public.log_activity();

CREATE TRIGGER log_contracts_activity
AFTER INSERT OR UPDATE OR DELETE ON public.contracts
FOR EACH ROW EXECUTE FUNCTION public.log_activity();