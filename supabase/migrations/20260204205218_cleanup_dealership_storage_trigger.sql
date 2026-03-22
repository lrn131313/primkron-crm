-- =====================================================
-- IMPORTANT: Storage Cleanup on Dealership Delete
-- =====================================================
-- This migration creates the Edge Function trigger setup.
--
-- MANUAL SETUP REQUIRED in Supabase Dashboard:
-- 1. Go to Database -> Webhooks
-- 2. Create new webhook:
--    - Name: cleanup-dealership-storage
--    - Table: dealerships
--    - Events: DELETE
--    - Type: Supabase Edge Function
--    - Function: cleanup-dealership-storage
--    - HTTP Headers: Add Authorization with service_role key
--
-- ALTERNATIVE: Use the pg_net extension trigger below
-- (requires setting up app.settings in PostgreSQL config)
-- =====================================================

-- Enable pg_net extension for HTTP requests from PostgreSQL
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Create function to call the cleanup Edge Function
-- This uses pg_net for async HTTP calls
CREATE OR REPLACE FUNCTION public.trigger_cleanup_dealership_storage()
RETURNS TRIGGER AS $$
DECLARE
  project_url TEXT;
  service_key TEXT;
  request_id BIGINT;
BEGIN
  -- Get settings from Supabase Vault or environment
  -- These must be set in Supabase Dashboard -> Settings -> Vault
  SELECT decrypted_secret INTO project_url
    FROM vault.decrypted_secrets
    WHERE name = 'supabase_url'
    LIMIT 1;

  SELECT decrypted_secret INTO service_key
    FROM vault.decrypted_secrets
    WHERE name = 'service_role_key'
    LIMIT 1;

  -- If secrets not found, try app settings
  IF project_url IS NULL THEN
    project_url := current_setting('app.settings.supabase_url', true);
  END IF;

  IF service_key IS NULL THEN
    service_key := current_setting('app.settings.service_role_key', true);
  END IF;

  -- Only proceed if we have the required configuration
  IF project_url IS NOT NULL AND service_key IS NOT NULL THEN
    -- Make async HTTP POST request to Edge Function
    SELECT net.http_post(
      url := project_url || '/functions/v1/cleanup-dealership-storage',
      body := jsonb_build_object(
        'type', 'DELETE',
        'table', 'dealerships',
        'record', NULL,
        'old_record', jsonb_build_object(
          'id', OLD.id::TEXT,
          'name', OLD.name
        )
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      )
    ) INTO request_id;

    RAISE LOG 'Cleanup storage request sent for dealership %, request_id: %', OLD.id, request_id;
  ELSE
    RAISE WARNING 'Cannot cleanup storage: missing supabase_url or service_role_key configuration';
  END IF;

  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to call function BEFORE delete (so we still have OLD record)
DROP TRIGGER IF EXISTS cleanup_dealership_storage_trigger ON public.dealerships;

CREATE TRIGGER cleanup_dealership_storage_trigger
  BEFORE DELETE ON public.dealerships
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_cleanup_dealership_storage();

-- Add comment explaining the trigger
COMMENT ON TRIGGER cleanup_dealership_storage_trigger ON public.dealerships IS
  'Calls Edge Function to clean up storage files when a dealership is deleted';

-- Grant necessary permissions
GRANT USAGE ON SCHEMA net TO postgres, service_role;
